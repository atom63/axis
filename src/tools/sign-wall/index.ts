import { renderPost } from '../../engine/post'
import { CAPTION_INPUT, captionLine, captionShown, captionTitle } from '../annotation'
import { getGlyphFont, loadGlyphFaces, loadGlyphFont } from '../glyph-fill/font'
import { photoPalettes } from '../image/palettes'
import { getToolImage, loadSampleImages, SAMPLE_IMAGES } from '../image/store'
import { placeSubject, type Placement, type Rect } from '../image-stretch/engine'
import { resolveSubject, type ResolvedSubject } from '../mask'
import { subjectFrame } from '../photo-slice/engine'
import { PALETTE_PARAMETER } from '../request'
import type { ToolDefinition, ToolInputValues, ToolLoop, ToolOutput, ToolRunRequest } from '../types'
import { sceneArea, smoothstep } from '../seedSwap'
import { planSigns, renderSigns, TYPES } from './boards'
import { signColours } from './colours'
import * as giant from './giant'
import { nodeDraws, splitArea, type SplitSettings, type SignCell } from './layout'
import { buildNameBook, parseWords, type SubLine } from './names'
import * as neon from './neon'
import { fmt, FORM, num, pick, SOURCE_LABELS, SOURCES, streetBook } from './scene'
import * as street from './street'

/* Shop signs named after what is in the photo, in one of four forms: a flat wall, a street, neon at night, one giant board. */

const LAYOUTS = ['split', 'front', 'fill'] as const
const SUBS: SubLine[] = ['none', 'hours', 'address', 'phone']

/** Window on the seed axis (between two seeds) where the next wall pushes the current one out. */
const PUSH: [number, number] = [0.12, 0.88]
type Side = 'left' | 'right' | 'top' | 'bottom'
const SIDES: Side[] = ['right', 'bottom', 'left', 'top']

/**
 * Splits the wall between the outgoing and the incoming wall during a seed transition: the
 * incoming wall enters from `side` and takes share `t` of the wall, squeezing the outgoing one.
 */
function pushAreas(wall: Rect, side: Side, t: number): { out: Rect; in: Rect } {
  if (side === 'left' || side === 'right') {
    const w = wall.w * t
    const incoming = side === 'left' ? { x: wall.x, y: wall.y, w, h: wall.h } : { x: wall.x + wall.w - w, y: wall.y, w, h: wall.h }
    const outgoing = side === 'left' ? { x: wall.x + w, y: wall.y, w: wall.w - w, h: wall.h } : { x: wall.x, y: wall.y, w: wall.w - w, h: wall.h }
    return { out: outgoing, in: incoming }
  }
  const h = wall.h * t
  const incoming = side === 'top' ? { x: wall.x, y: wall.y, w: wall.w, h } : { x: wall.x, y: wall.y + wall.h - h, w: wall.w, h }
  const outgoing = side === 'top' ? { x: wall.x, y: wall.y + h, w: wall.w, h: wall.h - h } : { x: wall.x, y: wall.y, w: wall.w, h: wall.h - h }
  return { out: outgoing, in: incoming }
}

/** Share of the canvas height the photo takes in the split layout. */
const SPLIT_PHOTO_SHARE = 0.42

/** The subject word: the first typed word, else the Chinese part of the sample label, else 杂货. */
function subjectWords(inputs: ToolInputValues) {
  const typed = parseWords(inputs.words ?? '')
  if (typed.length > 0) return { subject: typed[0], extra: typed.slice(1) }
  const image = getToolImage(inputs.subject)
  const label = image ? (image.key.startsWith('sample:') ? image.label.split(' ')[0] : image.label.replace(/\.[a-z0-9]+$/i, '')) : ''
  const cjk = Array.from(label)
    .filter((char) => /[㐀-鿿]/.test(char))
    .join('')
  return { subject: cjk || '杂货', extra: [] }
}

function coverageIn(subject: ResolvedSubject, placement: Placement) {
  const k = placement.s * subject.scale
  return (rect: Rect) => subject.coverage((rect.x - placement.x) / k, (rect.y - placement.y) / k, (rect.x + rect.w - placement.x) / k, (rect.y + rect.h - placement.y) / k)
}

function renderWall(request: ToolRunRequest): ToolOutput {
  const { canvas, palette, parameters, inputs, seed } = request
  const subject = resolveSubject(inputs, 'subject')
  const font = getGlyphFont('noto')
  let layout = pick(parameters['sign.layout'], LAYOUTS, 'split')
  if (!subject) layout = 'split'
  const count = Math.round(num(parameters['sign.count'], 16))
  const skew = num(parameters['sign.skew'], 0.6)
  const sub = pick(parameters['sign.sub'], SUBS, 'phone')
  const source = pick(parameters['sign.colour'], SOURCES, 'photo')
  const type = pick(parameters['sign.type'], TYPES, 'mix')
  const colours = signColours(source, palette, subject)
  const words = subjectWords(inputs)
  const book = font ? buildNameBook(font, words.subject, words.extra) : { subject: words.subject, byLength: new Map<number, string[]>() }
  const minSide = canvas.width * 0.035

  const W = canvas.width
  const H = canvas.height
  let wall: Rect = { x: 0, y: 0, w: W, h: H }
  let placement: Placement | undefined
  let split: Omit<SplitSettings, 'structureSeed' | 'seed' | 'seedBlend'> = { count, skew, minSide }
  let visible: (cell: SignCell) => boolean = () => true

  // With a lockup on the page (canvas.body), the wall is a band: from the body's near edge out to the three
  // page edges away from the lockup. Everything else stays paper.
  const room = canvas.body
  const under = room ? room.y + room.h / 2 > H / 2 : true
  const band: Rect | undefined = room ? (under ? { x: 0, y: room.y, w: W, h: H - room.y } : { x: 0, y: 0, w: W, h: room.y + room.h }) : undefined
  // The subject fitted in a box with its ink on the box's edge nearest the lockup.
  const hung = (box: Rect) => {
    const fit = placeSubject(subject!, box, 0)
    const k = subject!.scale * fit.s
    const { bbox } = subject!.mask
    return { ...fit, y: under ? box.y - bbox.y * k : box.y + box.h - (bbox.y + bbox.h) * k }
  }
  const inkOf = (at: Placement) => {
    const k = subject!.scale * at.s
    const { bbox } = subject!.mask
    return { t: at.y + bbox.y * k, b: at.y + (bbox.y + bbox.h) * k }
  }

  if (band && room) {
    const gap = canvas.bodyGap ?? 0
    if (layout === 'split') {
      wall = band
      if (subject) {
        // Lockup, photo, wall: the photo a step from the lockup, the wall a step from the photo's ink.
        const high = Math.round(band.h * SPLIT_PHOTO_SHARE) - gap
        placement = hung({ x: room.x, y: under ? room.y : room.y + room.h - high, w: room.w, h: high })
        const ink = inkOf(placement)
        wall = under ? { x: 0, y: Math.round(ink.b + gap), w: W, h: H - Math.round(ink.b + gap) } : { x: 0, y: 0, w: W, h: Math.round(ink.t - gap) }
      }
    } else if (layout === 'front') {
      wall = band
      placement = placeSubject(subject!, room, 0.1)
      split = { ...split, coverage: coverageIn(subject!, placement), visible: (c) => c < 0.55, weight: (c) => (c > 0.92 ? 0.12 : c > 0.04 ? 2.2 : 1) }
      visible = (cell) => cell.coverage < 0.55
    } else {
      placement = hung(room)
      wall = subjectFrame(subject!, placement).bbox
      split = { ...split, minSide: minSide * 0.7, coverage: coverageIn(subject!, placement), visible: (c) => c > 0.3, weight: (c) => (c < 0.03 ? 0.05 : c < 0.9 ? 1.5 : 1) }
      visible = (cell) => cell.coverage > 0.3
    }
  } else if (layout === 'split') {
    const top = subject ? Math.round(H * SPLIT_PHOTO_SHARE) : 0
    wall = { x: 0, y: top, w: W, h: H - top }
    if (subject) {
      const photoBox = { x: canvas.content.x, y: canvas.content.y * 0.7, w: canvas.content.w, h: top - canvas.content.y * 1.3 }
      placement = placeSubject(subject, photoBox, 0.04)
    }
  } else if (layout === 'front') {
    // The object stands in front of a wall of signs; cuts gather along its outline.
    placement = placeSubject(subject!, canvas.content, 0.1)
    split = { ...split, coverage: coverageIn(subject!, placement), visible: (c) => c < 0.55, weight: (c) => (c > 0.92 ? 0.12 : c > 0.04 ? 2.2 : 1) }
    visible = (cell) => cell.coverage < 0.55
  } else {
    // The silhouette is made of signs: cut the subject's box and clip the wall to the outline.
    placement = placeSubject(subject!, canvas.content, 0.02)
    wall = subjectFrame(subject!, placement).bbox
    split = { ...split, minSide: minSide * 0.7, coverage: coverageIn(subject!, placement), visible: (c) => c > 0.3, weight: (c) => (c < 0.03 ? 0.05 : c < 0.9 ? 1.5 : 1) }
    visible = (cell) => cell.coverage > 0.3
  }

  // Every board is drawn, even the ones hidden behind the object or outside the silhouette:
  // during a seed transition the boards slide, and a skipped board would open a hole.
  // One wall per structure seed: its tree, names and colours are fixed; its boards slide with the
  // seed axis. Between two seeds the next wall pushes in from one side and the current one is
  // squeezed out, letters and all, so the hand-over is continuous motion with no cut and no fade.
  const buildWall = (structureSeed: number, prefix: string, area: Rect) => {
    const cells = splitArea(wall, { ...split, structureSeed, seed, seedBlend: request.seedBlend }, area)
    // Plan boards in node order, so neighbour colour checks do not depend on the order of cuts.
    const plans = planSigns([...cells].sort((a, b) => a.node - b.node), book, request, structureSeed, colours, sub, type)
    return { cells, plans, signs: renderSigns(plans, prefix) }
  }
  const blend = request.seedBlend
  const push = blend ? smoothstep(PUSH[0], PUSH[1], blend.amount) : 0
  const walls: ReturnType<typeof buildWall>[] = []
  if (!blend || push <= 0) walls.push(buildWall(seed, 'sa', wall))
  else if (push >= 1) walls.push(buildWall(blend.to, 'sb', wall))
  else {
    // The side the next wall enters from belongs to the seed pair, so a glide turns as it goes.
    const side = SIDES[Math.floor(nodeDraws(blend.to, undefined, 0, 3, 1)[0] * SIDES.length)]
    const areas = pushAreas(wall, side, push)
    walls.push(buildWall(seed, 'sa', areas.out), buildWall(blend.to, 'sb', areas.in))
  }
  const { cells, plans, signs } = push >= 0.5 ? walls[walls.length - 1] : walls[0]
  const visibleSigns = plans.filter((plan) => visible(plan.cell)).length

  let defs = walls.map((item) => item.signs.defs).join('')
  let body = walls.map((item) => `${item.signs.grounds}${item.signs.body}`).join('')
  if (subject && placement) {
    const transform = `translate(${fmt(placement.x)} ${fmt(placement.y)}) scale(${fmt(placement.s, 5)})`
    const { image } = subject
    defs += `<image id="sw-img" width="${image.width}" height="${image.height}" preserveAspectRatio="none" href="${subject.href}" /><clipPath id="sw-subject" clipPathUnits="userSpaceOnUse"><path clip-rule="evenodd" d="${subject.path}" /></clipPath>`
    if (layout === 'split') {
      body += `<g transform="${transform}"><g clip-path="url(#sw-subject)"><use href="#sw-img" /></g></g>`
    } else if (layout === 'front') {
      // A sticker edge in the paper colour separates the photo from the busy wall behind it.
      const edge = (W * 0.011) / placement.s
      body += `<g transform="${transform}"><path d="${subject.path}" fill-rule="evenodd" fill="${palette.background}" stroke="${palette.background}" stroke-width="${fmt(edge * 2, 3)}" stroke-linejoin="round" /><g clip-path="url(#sw-subject)"><use href="#sw-img" /></g></g>`
    } else {
      defs += `<clipPath id="sw-fill" clipPathUnits="userSpaceOnUse"><path clip-rule="evenodd" transform="${transform}" d="${subject.path}" /></clipPath>`
      body = `<g clip-path="url(#sw-fill)">${body}</g>`
    }
  }

  // The caption line, set by the layout layer under the art: only the fill layout leaves the page's margins free.
  let caption: string | undefined
  const title = captionTitle(inputs, '店招')
  if (layout === 'fill' && title) caption = captionLine({ title, meta: `${visibleSigns} 块招牌 · ${book.subject}`, seed })

  const post = renderPost(request.post, `grain-sign-wall-${seed}`, seed)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sign wall">
<defs>${defs}${post.defs}</defs>
<rect width="100%" height="100%" fill="${palette.background}" />
${body}
${post.overlay}
</svg>`

  return {
    svg,
    width: W,
    height: H,
    caption,
    inBand: band ? true : undefined,
    stats: {
      signs: visibleSigns,
      boards: plans.length,
      cells: cells.length,
      glyphCount: signs.glyphCount,
      maxStretch: Number(signs.maxStretch.toFixed(2)),
      colours: new Set(plans.map((plan) => plan.ground)).size,
      songSigns: plans.filter((plan) => plan.song && visible(plan.cell)).length,
      names: [...book.byLength.values()].reduce((sum, list) => sum + list.length, 0),
      missingImage: subject ? 0 : 1,
      svgBytes: svg.length,
    },
  }
}

const LOOP: ToolLoop = { parameterId: 'sign.skew', to: 0.1 }
const FORMS = { street, neon, giant }

function render(request: ToolRunRequest): ToolOutput {
  const drawn = FORMS[request.parameters[FORM] as keyof typeof FORMS]
  const font = getGlyphFont('noto')
  if (!drawn || !font) return renderWall(request)
  const { canvas, inputs, palette, seed } = request
  const { area, room } = sceneArea(canvas)
  const { defs, body, ...out } = drawn.draw({ request, subject: resolveSubject(inputs, 'subject'), book: streetBook(font, inputs, subjectWords(inputs).subject), area, room })
  const post = renderPost(request.post, `grain-sign-wall-${seed}`, seed)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}" role="img" aria-label="Sign wall">
<defs>${defs}${post.defs}</defs>
<rect width="100%" height="100%" fill="${palette.background}" />
${body}
${post.overlay}
</svg>`
  return { ...out, svg, stats: { ...out.stats, svgBytes: svg.length } }
}

export const signWallTool: ToolDefinition = {
  id: 'sign-wall',
  name: '店招墙 Sign Wall',
  description: '按图片里的东西编一批店招，店名撑满每块招牌：挂成一面墙，排成一条街，亮成夜里的霓虹，或者围着一块巨型招牌。',
  engineVersion: 'sign-wall@2',
  canvas: { width: 1600, height: 2000, marginRatio: 0.07 },
  captionFor: ({ inputs, parameters }) => captionShown(inputs) && !(String(parameters[FORM]) in FORMS) && parameters['sign.layout'] === 'fill' && resolveSubject(inputs, 'subject') !== undefined,
  ratios: ['4:5', '3:4', '1:1', '16:9', '9:16'],
  async prepare(loadAsset) {
    await Promise.all([loadSampleImages(loadAsset), loadGlyphFont(loadAsset)])
  },
  prepareFor: (parameters, loadAsset) => (!(String(parameters[FORM]) in FORMS) && pick(parameters['sign.type'], TYPES, 'mix') === 'sans' ? undefined : loadGlyphFaces(['song', 'italic'], loadAsset)),
  inputs: [
    { id: 'subject', kind: 'image', label: '主体图片 Subject', defaultValue: SAMPLE_IMAGES[0].key },
    { id: 'words', kind: 'text', label: '店名词，主体写在最前 Words', defaultValue: '', minLength: 0, maxLength: 24 },
    CAPTION_INPUT,
  ],
  parameters: [
    {
      id: FORM,
      hint: '招牌怎么挂。',
      kind: 'select',
      label: '挂法 Form',
      options: ['wall', ...Object.keys(FORMS)],
      optionLabels: { wall: '一面墙 Wall', street: '走进一条街 Street', neon: '夜里霓虹 Neon', giant: '一块巨型招牌 Giant' },
      defaultValue: 'wall',
    },
    {
      id: 'sign.layout',
      form: 'wall',
      hint: '主体和招牌墙的关系：上下分开、站在墙前，或用招牌拼出剪影。',
      kind: 'select',
      label: '版式 Layout',
      options: [...LAYOUTS],
      optionLabels: { split: '上图下招牌 Split', front: '招牌墙前 In front', fill: '拼成剪影 Silhouette' },
      defaultValue: 'split',
    },
    {
      id: 'sign.type',
      form: 'wall',
      hint: '招牌字体：黑宋混排更像真实街景。',
      kind: 'select',
      label: '字体 Type',
      options: [...TYPES],
      optionLabels: { mix: '黑宋混排 Mixed', sans: '黑体 Sans', song: '宋体 Song' },
      defaultValue: 'mix',
    },
    { id: 'sign.count', form: 'wall', hint: '招牌块数。多 = 更挤更热闹。', kind: 'range', label: '招牌数 Signs', min: 4, max: 60, step: 1, defaultValue: 16 },
    { id: 'sign.skew', form: 'wall', hint: '招牌大小差多少。0 是均匀网格，1 是大招牌压小招牌。', kind: 'range', label: '大小悬殊 Skew', min: 0, max: 1, step: 0.05, defaultValue: 0.6 },
    {
      id: 'sign.sub',
      form: 'wall',
      hint: '招牌上的小字行：营业时间、门牌或打码电话。',
      kind: 'select',
      label: '小字 Sub line',
      options: SUBS,
      optionLabels: { none: '无 None', hours: '营业时间 Hours', address: '门牌 Address', phone: '电话（打码）Phone' },
      defaultValue: 'phone',
    },
    {
      id: 'sign.colour',
      form: 'wall',
      hint: '招牌底色从哪来：照片里取色、街头油漆色，或跟着配色。',
      kind: 'select',
      label: '颜色 Colours',
      options: SOURCES,
      optionLabels: SOURCE_LABELS,
      defaultValue: 'photo',
    },
    ...street.PARAMETERS,
    ...neon.PARAMETERS,
    ...giant.PARAMETERS,
    {
      id: PALETTE_PARAMETER,
      hint: '整体底色和字色。',
      kind: 'select',
      label: '配色 Palette',
      options: photoPalettes.map((preset) => preset.id),
      optionLabels: Object.fromEntries(photoPalettes.map((preset) => [preset.id, preset.label])),
      defaultValue: photoPalettes[0].id,
    },
  ],
  palettes: photoPalettes,
  presets: [
    {
      id: 'lamp-split',
      label: '台灯 · 上图下招牌',
      inputs: { subject: 'sample:table-lamp' },
      parameters: { 'sign.layout': 'split', 'sign.count': 16, 'sign.skew': 0.6, 'sign.sub': 'phone', 'sign.colour': 'photo', 'palette.preset': 'studio-white' },
    },
    {
      id: 'chair-front',
      label: '椅子 · 招牌墙前',
      inputs: { subject: 'sample:chair' },
      parameters: { 'sign.layout': 'front', 'sign.count': 30, 'sign.skew': 0.55, 'sign.sub': 'address', 'sign.colour': 'street', 'palette.preset': 'paper-moss' },
    },
    {
      id: 'lantern-fill',
      label: '灯笼 · 拼成剪影',
      inputs: { subject: 'sample:lantern' },
      parameters: { 'sign.layout': 'fill', 'sign.count': 26, 'sign.skew': 0.5, 'sign.sub': 'hours', 'sign.colour': 'photo', 'palette.preset': 'night-brass' },
    },
    {
      id: 'pendant-street',
      label: '吊灯 · 街头油漆',
      inputs: { subject: 'sample:pendant' },
      parameters: { 'sign.layout': 'split', 'sign.count': 20, 'sign.skew': 0.75, 'sign.sub': 'hours', 'sign.colour': 'street', 'palette.preset': 'studio-white' },
    },
    ...[0, 1].flatMap((i) => Object.values(FORMS).map(({ PRESETS }) => PRESETS[i])),
  ],
  loopDefault: LOOP,
  forms: { parameter: FORM, loops: { wall: LOOP, street: street.LOOP, neon: neon.LOOP, giant: giant.LOOP } },
  run: render,
  summarize: (stats) => [
    { label: 'signs', value: String(stats.signs ?? 0) },
    { label: 'max stretch', value: `${(stats.maxStretch ?? 1).toFixed(1)}×` },
    { label: 'colours', value: String(stats.colours ?? 0) },
    { label: 'svg', value: `${Math.round((stats.svgBytes ?? 0) / 1024)} KB` },
  ],
}

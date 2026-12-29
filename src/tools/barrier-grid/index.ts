import { multiply, writePath, type Matrix, type Segment } from '../../shape/path'
import { photoPalettes } from '../image/palettes'
import { loadSampleImages, loadSampleInputs } from '../image/store'
import { resolveSubject, type ResolvedSubject } from '../mask'
import { maskToPath } from '../mask/contour'
import { FACES, FACE_LABELS, faceOf, letterOf, loadTypeFace, moved } from '../pieces/bend'
import { cast, contrast, fmt, pictureSvg, roundedRect, type Box } from '../pieces/draw'
import { PALETTE_PARAMETER } from '../request'
import { hexToRgb, mix } from '../sign-wall/colours'
import type { ToolDefinition, ToolInputValues, ToolLoop, ToolOutput, ToolParameterValues, ToolRunRequest } from '../types'
import { FIGURES, type Loop } from './figures'

/*
 * Barrier-grid animation: a few pictures cut into strips and laid side by side, under a clear card with a grid printed on
 * it that covers all of them but one. The card slides by a strip and the next picture shows.
 */

const FORM = 'grid.form'
const FIGURE = 'grid.figure'
const MOTION = 'grid.motion'
const FACE = 'grid.face'
const FRAMES = 'grid.frames'
const AMOUNT = 'grid.amount'
const SLIDE = 'grid.slide'
const COUNT = 'grid.count'
const COVER = 'grid.cover'
const MOVING = ['figure', 'photo']

/** At most this many words take turns: with more, the slits are too narrow a part of the grid to read through. */
export const MOST = 4
/** Of the time a picture has, how much the card stands still on it. */
const REST = { words: 0.72, moving: 0.3 }

/** Shapes with where they go on the page; `light` ones take the second colour, and of `nested` ones each is cut out of the one round it. */
interface Part { d: string; at: Matrix; light?: true; nested?: true }
/** One picture. */
type Frame = Part[]

const STILL: Matrix = [1, 0, 0, 1, 0, 0]
/** All the loops run the same way round, so where two lie over each other neither cuts a hole in the other. */
const sameWay = (loop: Loop) => (loop.reduce((sum, { x, y }, i) => sum + x * loop[(i + 1) % loop.length].y - y * loop[(i + 1) % loop.length].x, 0) < 0 ? loop.toReversed() : loop)
const written = (loops: Loop[]) => loops.map(sameWay).map((loop) => `M${loop.map(({ x, y }) => `${fmt(x)} ${fmt(y)}`).join('L')}Z`).join('')

/** Where the card stands, in strips: out over the pictures and back, with a rest on each. A whole round is 1. */
export function cardAt(slide: number, frames: number, rest: number): number {
  const legs = 2 * (frames - 1)
  const along = (((slide % 1) + 1) % 1) * legs
  const leg = Math.floor(along)
  const run = Math.max(0, (along - leg - rest) / (1 - rest))
  const by = leg + run * run * (3 - 2 * run)
  return by <= frames - 1 ? by : legs - by
}

/** The words that take turns. A few Han characters written together do so one by one, and one word alone goes and comes back. */
export function wordsOf(inputs: ToolInputValues): string[] {
  const words = (inputs.words ?? '').trim().split(/\s+/).filter(Boolean).slice(0, MOST)
  const [only, ...more] = words
  if (!only || more.length) return words
  const each = [...only]
  return each.length > 1 && each.length <= MOST && /^\p{Script=Han}+$/u.test(only) ? each : [only, '']
}

const GAP = 0.06
const lettersOf = (word: string, face: ReturnType<typeof faceOf>) => [...word].flatMap((char) => letterOf(char, face) ?? [])
/** How wide a word is for its height. */
const wideOf = (letters: ReturnType<typeof lettersOf>) => letters.reduce((sum, letter) => sum + letter.wide, GAP * Math.max(0, letters.length - 1))

/** A word set from side to side of the box, drawn taller where it is long, but never so tall that it is only lines. */
function wordFrame(letters: ReturnType<typeof lettersOf>, box: Box): Frame {
  if (!letters.length) return []
  const wide = wideOf(letters)
  const tall = Math.min(box.h, (box.w / wide) * 2.6)
  const across = Math.min(box.w / wide, tall * 1.25)
  let x = box.x + (box.w - across * wide) / 2
  const y = box.y + (box.h - tall) / 2
  const d = letters.flatMap(({ outline, wide: own }): Segment[] => {
    const left = x
    x += (own + GAP) * across
    return moved(outline, (point) => ({ x: left + point.x * own * across, y: y + point.y * tall }))
  })
  return [{ d: writePath(d), at: STILL }]
}

const turned = (degrees: number, x: number, y: number): Matrix => {
  const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
  return [cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y]
}
const scaled = (x: number, y: number, px: number, py: number): Matrix => [x, 0, 0, y, px * (1 - x), py * (1 - y)]

/** How a photo moves: where it is at `t`, 0 to 1, in a box 1 wide and `tall` high with its corner at 0. */
const MOTIONS: Record<string, (t: number, amount: number, tall: number) => Matrix> = {
  // Hung from its top, as a lamp or a sign.
  swing: (t, amount, tall) => turned((0.5 - t) * 56 * amount, 0.5, -0.1 * tall),
  turn: (t, amount, tall) => turned((t - 0.5) * 100 * amount, 0.5, tall / 2),
  jump: (t, amount, tall) => {
    const press = 0.3 * Math.min(1.5, amount) * Math.max(0, 1 - t * 2.5)
    return multiply([1, 0, 0, 1, 0, -0.4 * amount * tall * t], scaled(1 + press * 0.7, 1 - press, 0.5, tall))
  },
  near: (t, amount, tall) => {
    const size = 1 - t * Math.min(0.85, 0.6 * amount)
    return scaled(size, size, 0.5, tall / 2)
  },
}

const parts = new WeakMap<ResolvedSubject, string>()

/** The dark half of a subject as a path in the photo's px: what makes a lamp more than the outline of one. */
function darkHalf(subject: ResolvedSubject): string {
  const known = parts.get(subject)
  if (known !== undefined) return known
  const { mask, image: { analysis }, scale } = subject
  const { width, height, alpha } = mask
  const tone = Float32Array.from(alpha, (_, i) => 0.3 * analysis.data[i * 4] + 0.59 * analysis.data[i * 4 + 1] + 0.11 * analysis.data[i * 4 + 2])
  // Soft enough that no speck is left, which a strip would show as a dash.
  const soft = (from: Float32Array, along: number, step: number, lines: number, jump: number) => {
    const to = new Float32Array(from.length)
    for (let line = 0; line < lines; line += 1) {
      for (let i = 0; i < along; i += 1) {
        let [sum, weight] = [0, 0]
        for (let k = Math.max(0, i - 4); k <= Math.min(along - 1, i + 4); k += 1) {
          const at = line * jump + k * step
          sum += from[at] * (alpha[at] + 1e-4)
          weight += alpha[at] + 1e-4
        }
        to[line * jump + i * step] = sum / weight
      }
    }
    return to
  }
  const even = soft(soft(tone, width, 1, height, width), height, width, width, 1)
  const inside = even.filter((_, i) => alpha[i] >= 0.5).sort()
  const middle = inside[inside.length >> 1] ?? 0
  const field = even.map((value, i) => Math.min(alpha[i], Math.max(0, Math.min(1, 0.5 + (middle - value) / 24))))
  const { d } = maskToPath({ ...mask, alpha: field }, scale, { minArea: width * height * 0.0004 })
  parts.set(subject, d)
  return d
}

/** Puts the frames into the box, all at one size, so that what moves is the figure and not the picture. */
function fitted(frames: Frame[], corners: { x: number; y: number }[], box: Box): Frame[] {
  let [left, top, right, foot] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const { x, y } of corners) [left, top, right, foot] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(foot, y)]
  const size = Math.min(box.w / (right - left), box.h / (foot - top))
  const into: Matrix = [size, 0, 0, size, box.x + box.w / 2 - (size * (left + right)) / 2, box.y + box.h / 2 - (size * (top + foot)) / 2]
  return frames.map((frame) => frame.map((part) => ({ ...part, at: multiply(into, part.at) })))
}

function figureFrames(parameters: ToolParameterValues, count: number, amount: number, box: Box): Frame[] {
  const figure = FIGURES[String(parameters[FIGURE])] ?? FIGURES.birds
  const poses = Array.from({ length: count }, (_, i) => figure(i / (count - 1), amount))
  return fitted(
    poses.map(({ loops, nested }) => [{ d: written(loops), at: STILL }, ...(nested ? [{ d: written(nested), at: STILL, nested: true as const }] : [])]),
    poses.flatMap(({ loops, nested }) => [...loops, ...(nested ?? [])].flat()),
    box,
  )
}

function photoFrames(subject: ResolvedSubject, parameters: ToolParameterValues, count: number, amount: number, box: Box): Frame[] {
  const { mask: { bbox }, scale } = subject
  const [w, tall] = [bbox.w * scale, bbox.h / bbox.w]
  const unit: Matrix = [1 / w, 0, 0, 1 / w, (-bbox.x * scale) / w, (-bbox.y * scale) / w]
  const motion = MOTIONS[String(parameters[MOTION])] ?? MOTIONS.swing
  const places = Array.from({ length: count }, (_, i) => motion(i / (count - 1), amount, tall))
  const dark = darkHalf(subject)
  return fitted(
    places.map((place) => [{ d: subject.path, at: multiply(place, unit), light: true, nested: true }, { d: dark, at: multiply(place, unit), nested: true }]),
    places.flatMap(([a, b, c, d, e, f]) => [[0, 0], [1, 0], [1, tall], [0, tall]].map(([x, y]) => ({ x: a * x + c * y + e, y: b * x + d * y + f }))),
    box,
  )
}

function render(request: ToolRunRequest): ToolOutput {
  const { canvas: { width, height, content: page }, parameters, inputs, palette } = request
  const short = Math.min(width, height)
  const form = String(parameters[FORM])
  const words = form === 'words' || !(MOVING.includes(form)) ? wordsOf(inputs) : []
  const subject = form === 'photo' ? resolveSubject(inputs, 'subject') : undefined
  const count = MOVING.includes(form) ? Math.min(5, Math.max(2, Math.round(Number(parameters[FRAMES] ?? 3)))) : Math.max(2, words.length)
  const amount = Number(parameters[AMOUNT] ?? 1)
  const face = faceOf(parameters[FACE])
  // On a wide page the card is as wide as its picture asks for, in the middle.
  const asked = words.length ? Math.max(0.8, ...words.map((word) => wideOf(lettersOf(word, face)))) * 1.25 : 1.3
  const w = Math.min(page.w, page.h * asked)
  const content: Box = { ...page, x: page.x + (page.w - w) / 2, w }

  // The card is whole stripes and the same clear margin on all four sides; everything on it is in whole px, or the strips would blur.
  const clear = Math.round(short * 0.03)
  const strip = Math.max(2, Math.round(content.w / (Math.round(Number(parameters[COUNT] ?? 40)) * count)))
  const period = strip * count
  const stripes = (room: number) => Math.max(3, Math.floor((room - 2 * clear + strip) / period))
  const wide = (bars: number) => bars * period - strip + 2 * clear
  const travel = strip * (count - 1)
  const bars = stripes((content.w - travel) * Number(parameters[COVER] ?? 0.8))
  // Whole, the card is in the middle of the page over its slide; a shorter one leaves the left of the picture bare.
  const spare = (content.w - travel - wide(stripes(content.w - travel))) / 2
  const card: Box = { x: Math.round(content.x + content.w - spare - travel - wide(bars)), y: Math.round(content.y), w: wide(bars), h: Math.round(content.h) }
  const first = card.x + clear

  // Words end inside the grid, and on a shorter card begin beside it.
  const from = Math.min(first + clear, content.x + clear)
  const box: Box = { x: from, y: card.y + clear * 2, w: card.x + card.w - clear * 2 - from, h: card.h - clear * 4 }
  // What moves is large: it goes past the card, and a little past the page where it is wide.
  const bleed = (width - page.w) / 2 + width * 0.04
  const large: Box = { x: content.x - bleed, y: card.y + clear, w: content.w + bleed * 2, h: card.h - clear * 2 }
  const frames = form === 'figure' ? figureFrames(parameters, count, amount, large)
    : form === 'photo' ? (subject ? photoFrames(subject, parameters, count, amount, large) : [])
      : words.map((word) => wordFrame(lettersOf(word, face), box))

  // The grid is nearly white on a coloured ground, or nearly black where the ink is the light one, so the ink always stands out from it.
  const pale = contrast(palette.ink, '#000000') < contrast(palette.background, '#000000')
  const bright = mix(palette.background, pale ? '#ffffff' : '#000000', 0.86)
  // On white or black there is nothing further to go to: there the grid is a tint of the ink.
  const paint = hexToRgb(bright).some((value, i) => Math.abs(value - hexToRgb(palette.background)[i]) > 45) ? bright : mix(palette.background, palette.ink, 0.17)
  const second = [palette.accent, palette.secondary].find((color) => color && contrast(color, paint) > 1.9 && contrast(color, palette.background) > 1.25 && contrast(color, palette.ink) > 1.5) ?? mix(palette.ink, palette.background, 0.42)

  const defs: string[] = []
  const shapes = new Map<string, string>()
  const shapeOf = (d: string) => {
    if (!shapes.has(d)) {
      shapes.set(d, `shape${shapes.size}`)
      defs.push(`<path id="${shapes.get(d)}" d="${d}" />`)
    }
    return shapes.get(d)
  }
  const woven = frames.map((frame, k) => {
    // The first picture's strips stand under the slits of the card at rest, each next one's a strip further.
    const from = (((first - strip + k * strip) % period) + period) % period - period
    let slits = ''
    for (let x = from; x < width; x += period) slits += `M${x} 0h${strip}v${height}h${-strip}z`
    defs.push(`<clipPath id="slits${k}"><path d="${slits}" /></clipPath>`)
    const body = frame.map(({ d, at, light, nested }) => `<use href="#${shapeOf(d)}" transform="matrix(${at.map((value) => Number(value.toFixed(5))).join(' ')})" fill="${light ? second : palette.ink}"${nested ? ' fill-rule="evenodd"' : ''} />`).join('')
    return `<g clip-path="url(#slits${k})">${body}</g>`
  })

  const at = cardAt(Number(parameters[SLIDE] ?? 0), count, MOVING.includes(form) ? REST.moving : REST.words)
  const grid = Array.from({ length: bars }, (_, i) => `M${first + i * period} ${card.y + clear}h${period - strip}v${card.h - 2 * clear}h${strip - period}z`).join('')
  const corner = Math.round(short * 0.012)
  const line = Math.max(1, short * 0.0014)
  const edge = roundedRect(card, corner)
  defs.push(
    cast('cast', 0, { by: short * 0.006, soft: short * 0.005, dark: 0.34 }),
    // A clear card has its shadow beside it, not under it.
    `<clipPath id="beside"><path clip-rule="evenodd" d="M${-width} ${-height}H${width * 2}V${height * 2}H${-width}Z${edge}" /></clipPath>`,
    `<linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0.08" stop-color="#fff" stop-opacity="0" /><stop offset="0.2" stop-color="#fff" stop-opacity="0.13" /><stop offset="0.27" stop-color="#fff" stop-opacity="0.13" /><stop offset="0.3" stop-color="#fff" stop-opacity="0" /></linearGradient>`,
  )
  const over = `<g transform="translate(${fmt(at * strip)} 0)">
<g clip-path="url(#beside)"><path d="${edge}" filter="url(#cast)" /></g>
<path d="${edge}" fill="#fff" fill-opacity="0.08" />
<path d="${grid}" fill="${paint}" />
<path d="${edge}" fill="url(#sheen)" />
<path d="${edge}" fill="none" stroke="#000" stroke-opacity="0.22" stroke-width="${fmt(line * 2.4)}" />
<path d="${edge}" fill="none" stroke="#fff" stroke-opacity="0.7" stroke-width="${fmt(line)}" />
</g>`
  const svg = pictureSvg(request, 'Barrier Grid', defs.join(''), `${woven.join('\n')}\n${over}`)
  return { svg, width, height, stats: { frames: frames.length, bars, missingImage: form === 'photo' && !subject ? 1 : 0, svgBytes: svg.length } }
}

/** Once round is out over every picture and back, so 1 is the same picture as 0. */
const LOOP: ToolLoop = { parameterId: SLIDE, to: 1, ease: 'linear', keys: [[0, 0], [1, 1]] }

export const barrierGridTool: ToolDefinition = {
  id: 'barrier-grid',
  name: '光栅动画 Barrier Grid',
  description: '几个画面切成细条，交错印在一起，上面盖一张印着条纹的透明卡片。卡片滑一格，画面就换一个。',
  engineVersion: 'barrier-grid@1',
  canvas: { width: 1600, height: 2000, marginRatio: 0.07 },
  ratios: ['4:5', '3:4', '1:1', '9:16', '16:9'],
  prepare: (loadAsset) => loadSampleImages(loadAsset),
  prepareFor: (parameters, loadAsset, inputs = {}) => {
    const pending = [loadTypeFace(faceOf(parameters[FACE]), loadAsset, inputs.words ?? ''), loadSampleInputs(inputs, loadAsset)].filter((one) => one !== undefined)
    return pending.length ? Promise.all(pending).then(() => undefined) : undefined
  },
  inputs: [
    { id: 'words', form: 'words', kind: 'text', label: '字，空格隔开，轮流出现 Words', defaultValue: '开 关', minLength: 1, maxLength: 32 },
    { id: 'subject', form: 'photo', kind: 'image', label: '照片 Photo', defaultValue: 'sample:tin-robot' },
  ],
  forms: { parameter: FORM, loops: { words: LOOP, figure: LOOP, photo: LOOP } },
  parameters: [
    { id: FORM, kind: 'select', label: '玩法 Form', options: ['words', ...MOVING], optionLabels: { words: '换字 Words', figure: '动作 Figure', photo: '照片动起来 Photo' }, defaultValue: 'words' },
    { id: FIGURE, form: 'figure', kind: 'select', label: '动作 Figure', options: Object.keys(FIGURES), optionLabels: { birds: '飞鸟 Birds', eye: '眨眼 Eye', walker: '走路 Walker' }, defaultValue: 'birds' },
    { id: MOTION, form: 'photo', kind: 'select', label: '怎么动 Motion', options: Object.keys(MOTIONS), optionLabels: { swing: '摇 Swing', turn: '转 Turn', jump: '跳 Jump', near: '远近 Near and far' }, defaultValue: 'jump' },
    { id: SLIDE, kind: 'range', label: '滑动 Slide', hint: '卡片滑过去再滑回来，一趟是 1。1 和 0 是同一张，能无缝循环。', min: 0, max: 1, step: 0.01, defaultValue: 0 },
    { id: AMOUNT, form: MOVING, kind: 'range', label: '幅度 Amount', hint: '头尾两个画面差多远。小了看不出在动。', min: 0.4, max: 1.5, step: 0.05, defaultValue: 1 },
    { id: FRAMES, form: MOVING, kind: 'range', label: '画面数 Pictures', hint: '画面越多动得越顺，也越淡。两三个最清楚。', min: 2, max: 5, step: 1, defaultValue: 3 },
    { id: COUNT, kind: 'range', label: '条数 Stripes', hint: '整张画面上有多少条缝。越多越细。', min: 20, max: 90, step: 1, defaultValue: 58 },
    { id: COVER, kind: 'range', label: '卡片大小 Card', hint: '1 盖住整个画面。小一点，左边会露出没盖住的底图。', min: 0.4, max: 1, step: 0.05, defaultValue: 0.85 },
    { id: FACE, form: 'words', kind: 'select', label: '字体 Face', options: Object.keys(FACES), optionLabels: FACE_LABELS, defaultValue: 'heavy' },
    { id: PALETTE_PARAMETER, kind: 'select', label: '配色 Palette', options: photoPalettes.map((preset) => preset.id), optionLabels: Object.fromEntries(photoPalettes.map((preset) => [preset.id, preset.label])), defaultValue: 'ref-orange-black' },
  ],
  palettes: photoPalettes,
  // One of each form first: the library shows three before the rest.
  presets: [
    { id: 'open', label: '开 关', inputs: { words: '开 关' }, parameters: { [PALETTE_PARAMETER]: 'ref-orange-black' } },
    { id: 'birds', label: '飞鸟', inputs: {}, parameters: { [FORM]: 'figure', [FIGURE]: 'birds', [PALETTE_PARAMETER]: 'ref-lemon-black' } },
    { id: 'robot', label: '跳 · 铁皮机器人', inputs: { subject: 'sample:tin-robot' }, parameters: { [FORM]: 'photo', [MOTION]: 'jump', [PALETTE_PARAMETER]: 'ref-pink-black' } },
    { id: 'yes', label: 'YES NO', inputs: { words: 'YES NO' }, parameters: { [FACE]: 'narrow', [PALETTE_PARAMETER]: 'ref-royal-white' } },
    { id: 'eye', label: '眨眼', inputs: {}, parameters: { [FORM]: 'figure', [FIGURE]: 'eye', [FRAMES]: 3, [PALETTE_PARAMETER]: 'ref-green-black' } },
    { id: 'soda', label: '转 · 汽水罐', inputs: { subject: 'sample:soda-can' }, parameters: { [FORM]: 'photo', [MOTION]: 'turn', [PALETTE_PARAMETER]: 'ref-cream-blue' } },
    { id: 'countdown', label: '3 2 1', inputs: { words: '3 2 1' }, parameters: { [COVER]: 1, [PALETTE_PARAMETER]: 'ref-lemon-black' } },
    { id: 'walker', label: '走路', inputs: {}, parameters: { [FORM]: 'figure', [FIGURE]: 'walker', [PALETTE_PARAMETER]: 'ref-magenta-black' } },
    { id: 'tote', label: '摇 · 帆布袋', inputs: { subject: 'sample:tote-bag' }, parameters: { [FORM]: 'photo', [MOTION]: 'swing', [PALETTE_PARAMETER]: 'ref-grey-red' } },
    { id: 'pepper', label: '远近 · 红椒', inputs: { subject: 'sample:red-pepper' }, parameters: { [FORM]: 'photo', [MOTION]: 'near', [PALETTE_PARAMETER]: 'ref-green-black' } },
  ],
  seedless: true,
  loopDefault: LOOP,
  run: render,
  summarize: (stats) => [{ label: 'frames', value: String(stats.frames ?? 0) }],
}

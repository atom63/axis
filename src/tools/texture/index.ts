import { gradientPalettes } from '../gradient/colors'
import type { Shape } from '../gradient/shapes'
import { getGlyphFont, loadGlyphFont } from '../glyph-fill/font'
import { photoPalettes } from '../image/palettes'
import { loadSampleImages, loadSampleInputs } from '../image/store'
import { channels } from '../photo-print'
import { light } from '../photo-print/engine'
import { rgbaHref } from '../photo-print/png'
import { PALETTE_PARAMETER } from '../request'
import type { ToolDefinition, ToolLoop, ToolOutput, ToolRunRequest } from '../types'
import { drawKind, FINE, kept, KINDS, REACH, type Kind } from './kinds'
import { partOf, readPicture, type Picture } from './picture'

const FORM = 'texture.form'
const KIND = 'texture.kind'
const SOURCE = 'texture.source'
const WEIGHT = 'texture.weight'
const SIZE = 'texture.size'
const COLOR = 'texture.color'
const COUNT = 'texture.count'
const SLIDE = 'texture.slide'

/** Neighbours unlike each other: a filled one beside an open one. */
const ORDER: Kind[] = ['dots', 'line', 'cut', 'type', 'grain', 'wire', 'pixel', 'contour', 'flat', 'dither']
const GRADIENTS: Record<Shape, string> = { arc: '渐变 · 弧 Arc', bands: '渐变 · 色带 Bands', silk: '渐变 · 丝束 Silk', tube: '渐变 · 圆管 Tube', fold: '渐变 · 折光 Fold', metal: '渐变 · 金属 Metal' }

/** From which fine pixel to which the picture reaches in each row of units, two numbers a row: beyond them there is none of it. */
const spansOf = (picture: Picture) => kept(picture, 'spans', 0, () => {
  const { w, h, there } = picture
  const own = Array.from({ length: h }, (_, y) => {
    const row = there.subarray(y * w, (y + 1) * w)
    const first = row.findIndex((share) => share > 0)
    return first < 0 ? [w, 0] : [first, row.findLastIndex((share) => share > 0) + 1]
  })
  // A fine pixel is read between its unit and the next one on each side.
  const near = (y: number) => [own[Math.max(0, y - 1)], own[y], own[Math.min(h - 1, y + 1)]]
  return Int32Array.from({ length: h * 2 }, (_, i) => {
    const rows = near(i >> 1)
    return i & 1 ? Math.min(w, Math.max(...rows.map(([, last]) => last)) + 1) * FINE : Math.max(0, Math.min(...rows.map(([first]) => first)) - 1) * FINE
  })
})

function render(request: ToolRunRequest): ToolOutput {
  const { canvas: { width, height }, palette, parameters, inputs, seed, draft } = request
  const detail = Math.min(1, Math.min(width, height) / 800) * (draft ? 0.5 : 1)
  const unit = Math.min(width, height) / 1200 / detail
  const [w, h] = [Math.round(width / unit), Math.round(height / unit)]
  const [ink, ground] = [channels(palette.ink), channels(palette.background)]
  const onDark = light(ink) > light(ground)
  const picture = readPicture(request, String(parameters[SOURCE] ?? 'photo'), w, h, detail, onDark)
  const frame = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Texture">
<rect width="100%" height="100%" fill="${palette.background}" />
${body}
</svg>`
  if (!picture) {
    const empty = frame('')
    return { svg: empty, width, height, stats: { textures: 0, missingImage: 1, svgBytes: empty.length } }
  }
  const form = String(parameters[FORM] ?? 'one')
  const coloured = (parameters[COLOR] ?? 'own') === 'own'
  const setting = { weight: Number(parameters[WEIGHT] ?? 0.5), size: Number(parameters[SIZE] ?? 1), seed, chars: [...new Set([...(inputs.chars ?? '')].filter((c) => c.trim()))], font: getGlyphFont('noto'), coloured }
  const W = w * FINE
  const pixels = new Uint32Array(W * h * FINE)
  /** One texture on the page's fine pixels from x0 to x1 and y0 to y1. */
  const draw = (kind: Kind, x0: number, y0: number, x1: number, y1: number) => {
    const reach = Math.ceil(REACH * detail * Math.max(1, setting.size))
    const [left, top] = [Math.max(0, Math.floor(x0 / FINE) - reach), Math.max(0, Math.floor(y0 / FINE) - reach)]
    const part = partOf(picture, left, top, Math.min(w, Math.ceil(x1 / FINE) + reach) - left, Math.min(h, Math.ceil(y1 / FINE) + reach) - top)
    const { ink: inkAt, rgb, depth, from, within } = drawKind(kind, { ...setting, picture: part })
    const colors = rgb ?? (coloured ? part.rgb : undefined)
    const spans = within && spansOf(part)
    /** The ink's colour a unit; the strength comes from the fine pixel. */
    const paint = new Uint32Array(part.w * part.h)
    for (let at = 0; at < paint.length; at += 1) {
      const deep = depth && !coloured ? depth[at] : 1
      for (let c = 0; c < 3; c += 1) paint[at] |= ((255 * (colors ? colors[at * 3 + c] : ground[c] + (ink[c] - ground[c]) * deep)) & 255) << (8 * c)
    }
    for (let y = y0; y < y1; y += 1) {
      const py = y - top * FINE
      const row = (py >> 1) * part.w
      const start = spans ? Math.max(x0, left * FINE + spans[(py >> 1) * 2]) : x0
      const end = spans ? Math.min(x1, left * FINE + spans[(py >> 1) * 2 + 1]) : x1
      for (let x = start; x < end; x += 1) {
        const px = x - left * FINE
        const a = inkAt(px, py)
        if (a <= 0) continue
        pixels[y * W + x] = (Math.round(a * 15) * 17 * 0x1000000) | paint[from ? from(px, py) : row + (px >> 1)]
      }
    }
  }
  const H = h * FINE
  let textures = 1
  if (form === 'one') draw(KINDS.find((kind) => kind === parameters[KIND]) ?? 'dots', 0, 0, W, H)
  else {
    const count = Math.round(Number(parameters[COUNT] ?? 5))
    const slide = Number(parameters[SLIDE] ?? 0)
    const across = form === 'columns'
    const long = across ? W : H
    textures = count
    // A band more than there are: the one that slides out at one side comes in at the other.
    for (let band = 0; band <= count; band += 1) {
      const at = (k: number) => Math.min(long, Math.max(0, Math.round(((k - ((slide * count) % 1)) / count) * long)))
      const [from, to] = [at(band), at(band + 1)]
      if (to <= from) continue
      const kind = ORDER[(band + Math.floor(slide * count)) % count]
      if (across) draw(kind, from, 0, to, H)
      else draw(kind, 0, from, W, to)
    }
  }
  const svg = frame(`<image width="${width}" height="${height}" preserveAspectRatio="none" href="${rgbaHref({ width: W, height: H, data: new Uint8Array(pixels.buffer) })}" />`)
  return { svg, width, height, stats: { textures, missingImage: 0, svgBytes: svg.length } }
}

const NAMES: Record<Kind, string> = { flat: '平涂 Flat', cut: '剪纸 Cut Paper', line: '线稿 Pen', wire: '线框 Wireframe', contour: '等高线 Contour', dots: '网点 Dots', grain: '颗粒 Grain', dither: '抖动 Dither', pixel: '像素 Pixel', type: '字符 Characters' }
const BANDS = ['columns', 'rows']
/** 1 is the same picture as 0. */
const SLIDING: ToolLoop = { parameterId: SLIDE, to: 1, ease: 'linear', keys: [[0, 0], [1, 1]] }

const palettes = [...photoPalettes, ...gradientPalettes]

export const textureTool: ToolDefinition = {
  id: 'texture',
  name: '质感 Texture',
  description: '同一张图或渐变，换十种质感：平涂、剪纸、线稿、线框、等高线、网点、颗粒、抖动、像素、字符。也能一张图切几段，每段一种。',
  engineVersion: 'texture@1',
  canvas: { width: 1600, height: 2000, marginRatio: 0.07 },
  ratios: ['4:5', '3:4', '1:1', '16:9', '9:16'],
  drafts: true,
  async prepare(loadAsset) {
    await Promise.all([loadGlyphFont(loadAsset), loadSampleImages(loadAsset)])
  },
  prepareFor: (_parameters, loadAsset, inputs) => loadSampleInputs(inputs ?? {}, loadAsset),
  inputs: [
    { id: 'subject', kind: 'image', label: '照片 Photo', defaultValue: 'sample:horse' },
    { id: 'chars', kind: 'text', label: '字符 Characters', defaultValue: '一二三王国囊矗', minLength: 1, maxLength: 24 },
  ],
  forms: { parameter: FORM, loops: { one: { parameterId: WEIGHT, to: 0.9 }, columns: SLIDING, rows: SLIDING } },
  set: KIND,
  parameters: [
    { id: FORM, kind: 'select', label: '排法 Form', options: ['one', ...BANDS], optionLabels: { one: '一种 One', columns: '竖切 Columns', rows: '横切 Rows' }, defaultValue: 'one' },
    { id: KIND, form: 'one', kind: 'select', label: '质感 Texture', options: [...KINDS], optionLabels: NAMES, defaultValue: 'dots' },
    { id: SOURCE, hint: '自动会把主体抠出来，风景照用整张。渐变不用照片。', kind: 'select', label: '画面 Picture', options: ['photo', 'subject', 'whole', ...Object.keys(GRADIENTS)], optionLabels: { photo: '自动 Automatic', subject: '主体 Subject', whole: '整张照片 Whole Photo', ...GRADIENTS }, defaultValue: 'photo' },
    { id: COUNT, form: BANDS, kind: 'range', label: '段数 Bands', min: 2, max: 10, step: 1, defaultValue: 5 },
    { id: SLIDE, form: BANDS, hint: '质感沿画面滑过去，图不动。1 和 0 是同一张，能无缝循环。', kind: 'range', label: '滑动 Slide', min: 0, max: 1, step: 0.01, defaultValue: 0 },
    { id: WEIGHT, hint: '0 最淡，1 最满。', kind: 'range', label: '轻重 Weight', min: 0, max: 1, step: 0.05, defaultValue: 0.5 },
    { id: SIZE, hint: '点、格子、字的大小，线之间的距离。', kind: 'range', label: '粗细 Size', min: 0.5, max: 3, step: 0.1, defaultValue: 1 },
    { id: COLOR, hint: '原色用照片或渐变自己的颜色，单色用配色里的墨。', kind: 'select', label: '颜色 Colour', options: ['own', 'ink'], optionLabels: { own: '原色 Own Colours', ink: '单色 One Ink' }, defaultValue: 'own' },
    { id: PALETTE_PARAMETER, kind: 'select', label: '配色 Palette', options: palettes.map(({ id }) => id), optionLabels: Object.fromEntries(palettes.map(({ id, label }) => [id, label])), defaultValue: 'studio-white' },
  ],
  palettes,
  loopDefault: { parameterId: WEIGHT, to: 0.9 },
  presets: [
    { id: 'horse', label: '横切七段 · 马', inputs: { subject: 'sample:horse' }, parameters: { [FORM]: 'rows', [COUNT]: 7, [COLOR]: 'ink', [PALETTE_PARAMETER]: 'ref-pink-black' } },
    { id: 'pepper', label: '线稿 · 红椒', inputs: { subject: 'sample:red-pepper' }, parameters: { [KIND]: 'line' } },
    { id: 'helmet', label: '线框 · 头盔', inputs: { subject: 'sample:helmet' }, parameters: { [KIND]: 'wire', [COLOR]: 'ink', [PALETTE_PARAMETER]: 'ref-cream-blue' } },
    { id: 'plant', label: '平涂 · 龟背竹', inputs: { subject: 'sample:monstera' }, parameters: { [KIND]: 'flat' } },
    { id: 'tube', label: '剪纸 · 圆管渐变', inputs: {}, parameters: { [KIND]: 'cut', [SOURCE]: 'tube', [PALETTE_PARAMETER]: 'grad-aquarium' } },
    { id: 'tulip', label: '网点 · 郁金香', inputs: { subject: 'sample:tulip' }, parameters: { [KIND]: 'dots' } },
    { id: 'sneaker', label: '竖切五段 · 球鞋', inputs: { subject: 'sample:sneaker' }, parameters: { [FORM]: 'columns', [COUNT]: 5, [PALETTE_PARAMETER]: 'ref-black-yellow-orange' } },
    { id: 'wave', label: '等高线 · 海浪', inputs: { subject: 'sample:wave' }, parameters: { [KIND]: 'contour', [COLOR]: 'ink', [PALETTE_PARAMETER]: 'ref-cream-blue' } },
    { id: 'silk', label: '颗粒 · 丝束渐变', inputs: {}, parameters: { [KIND]: 'grain', [SOURCE]: 'silk', [PALETTE_PARAMETER]: 'grad-moss' } },
    { id: 'robot', label: '像素 · 铁皮机器人', inputs: { subject: 'sample:tin-robot' }, parameters: { [KIND]: 'pixel' } },
    { id: 'croissant', label: '抖动 · 可颂', inputs: { subject: 'sample:croissant' }, parameters: { [KIND]: 'dither', [COLOR]: 'ink', [PALETTE_PARAMETER]: 'ref-orange-black' } },
    { id: 'pineapple', label: '字符 · 菠萝', inputs: { subject: 'sample:pineapple' }, parameters: { [KIND]: 'type' } },
  ],
  run: render,
}

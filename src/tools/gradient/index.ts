import { photoPalettes } from '../image/palettes'
import { encodeJpeg } from '../image/jpeg'
import { bytesToBase64 } from '../image/raster'
import { PALETTE_PARAMETER } from '../request'
import { toolRng } from '../seed'
import type { ToolDefinition, ToolOutput, ToolRunRequest } from '../types'
import { byteOf, colorsOf, gradientPalettes } from './colors'
import { GRAIN, grainTile } from './field'
import { SHAPES, type Shape } from './shapes'

/*
 * A gradient over the whole page. Its shape comes first (an arc, bands, silk, a tube, folded light, liquid metal), then
 * its colours, then its grain.
 */

const SHAPE = 'gradient.shape'
const SIZE = 'gradient.size'
const BEND = 'gradient.bend'
const TURN = 'gradient.turn'
const GRAINS = 'gradient.grain'
const FLOW = 'gradient.flow'

function render(request: ToolRunRequest): ToolOutput {
  const { canvas: { width, height }, parameters, palette, draft } = request
  const number = (id: string, fallback: number) => Number(parameters[id] ?? fallback)
  const shape = (Object.keys(SHAPES) as Shape[]).find((own) => own === parameters[SHAPE]) ?? 'arc'
  // 1200 px on the short side, fewer for a small picture, half of them for a draft.
  const short = Math.min(width, height)
  const unit = Math.max(2, Math.round(Math.min(1200, short * 1.5) * (draft ? 0.5 : 1)))
  const [w, h] = [Math.round((width / short) * unit), Math.round((height / short) * unit)]
  const turn = (number(TURN, 0) * Math.PI) / 180
  const place = { cos: Math.cos(turn), sin: Math.sin(turn), size: number(SIZE, 1) }
  const grain = number(GRAINS, 0.5) * 2
  const flow = number(FLOW, 0)
  const paint = SHAPES[shape]({
    w, h, unit, place, grain, colors: colorsOf(palette), bend: number(BEND, 0.5), flow: flow - Math.floor(flow),
    rng: toolRng(request.seed, request.seedBlend, (seed) => seed * 4409 + 31),
  })

  const tile = grainTile()
  const data = new Uint8ClampedArray(w * h * 4)
  const color = new Float32Array(3)
  for (let py = 0; py < h; py += 1) {
    const y = (py - h / 2) / unit
    const row = (py & (GRAIN - 1)) * GRAIN
    for (let px = 0; px < w; px += 1) {
      const x = (px - w / 2) / unit
      const g = tile[row + (px & (GRAIN - 1))]
      paint(color, (x * place.cos + y * place.sin) / place.size, (y * place.cos - x * place.sin) / place.size, px, py, g)
      const at = (py * w + px) * 4
      // A little of the grain lies evenly over everything, so flat ground is of the same print.
      const even = g * grain * 3
      for (let c = 0; c < 3; c += 1) {
        data[at + c] = byteOf(color[c]) + even
      }
      data[at + 3] = 255
    }
  }
  const href = `data:image/jpeg;base64,${bytesToBase64(encodeJpeg({ width: w, height: h, data }, 90))}`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Gradient">
<rect width="100%" height="100%" fill="${palette.background}" />
<image width="${width}" height="${height}" preserveAspectRatio="none" href="${href}" />
</svg>`
  return { svg, width, height, ink: { x: 0, y: 0, w: width, h: height }, stats: { colorCount: colorsOf(palette).stops.length + 1, svgBytes: svg.length } }
}

const palettes = [...gradientPalettes, ...photoPalettes]

export const gradientTool: ToolDefinition = {
  id: 'gradient',
  name: '渐变 Gradient',
  description: '满版的渐变底：弧、色带、丝束、圆管、折光和液态金属六种形状，颗粒多落在颜色交界的地方。',
  engineVersion: 'gradient@1',
  canvas: { width: 1600, height: 2000 },
  drafts: true,
  inputs: [],
  parameters: [
    { id: SHAPE, kind: 'select', label: '形状 Shape', options: Object.keys(SHAPES), optionLabels: { arc: '弧 Arc', bands: '色带 Bands', silk: '丝束 Silk', tube: '圆管 Tube', fold: '折光 Folded Light', metal: '液态金属 Liquid Metal' }, defaultValue: 'arc' },
    { id: SIZE, kind: 'range', label: '大小 Size', min: 0.5, max: 2, step: 0.05, defaultValue: 1 },
    { id: BEND, kind: 'range', label: '弯曲 Bend', hint: '越大越弯、越卷，0 接近平直。', min: 0, max: 1, step: 0.05, defaultValue: 0.5 },
    { id: TURN, kind: 'range', label: '方向 Direction', min: -180, max: 180, step: 1, defaultValue: 0 },
    { id: GRAINS, kind: 'range', label: '颗粒 Grain', hint: '颗粒落在颜色交界的地方，平的地方几乎没有。', min: 0, max: 1, step: 0.05, defaultValue: 0.5 },
    { id: FLOW, kind: 'range', label: '流动 Flow', hint: '1 和 0 是同一张画面，所以动画从 0 走到 1 就能无缝循环。', min: 0, max: 1, step: 0.01, defaultValue: 0 },
    { id: PALETTE_PARAMETER, kind: 'select', label: '配色 Palette', options: palettes.map((preset) => preset.id), optionLabels: Object.fromEntries(palettes.map((preset) => [preset.id, preset.label])), defaultValue: 'grad-persimmon' },
  ],
  palettes,
  presets: [
    { id: 'arc', label: '弧 · 柿子', inputs: {}, parameters: { [SHAPE]: 'arc', [PALETTE_PARAMETER]: 'grad-persimmon' } },
    { id: 'bands', label: '色带 · 山楂', inputs: {}, parameters: { [SHAPE]: 'bands', [PALETTE_PARAMETER]: 'grad-hawthorn' } },
    { id: 'silk', label: '丝束 · 苔火', inputs: {}, parameters: { [SHAPE]: 'silk', [PALETTE_PARAMETER]: 'grad-moss' } },
    { id: 'tube', label: '圆管 · 粉笔', inputs: {}, parameters: { [SHAPE]: 'tube', [PALETTE_PARAMETER]: 'grad-chalk' } },
    { id: 'fold', label: '折光 · 水族馆', inputs: {}, parameters: { [SHAPE]: 'fold', [PALETTE_PARAMETER]: 'grad-aquarium' } },
    { id: 'metal', label: '液态金属 · 铜', inputs: {}, parameters: { [SHAPE]: 'metal', [PALETTE_PARAMETER]: 'grad-copper' } },
    { id: 'arc-evening', label: '弧 · 傍晚', inputs: {}, parameters: { [SHAPE]: 'arc', [PALETTE_PARAMETER]: 'grad-evening' } },
    { id: 'bands-moss', label: '色带 · 苔火', inputs: {}, parameters: { [SHAPE]: 'bands', [PALETTE_PARAMETER]: 'grad-moss' } },
    { id: 'silk-pencil', label: '丝束 · 红蓝铅笔', inputs: {}, parameters: { [SHAPE]: 'silk', [PALETTE_PARAMETER]: 'grad-pencil' } },
    { id: 'tube-sweetpea', label: '圆管 · 豌豆花', inputs: {}, parameters: { [SHAPE]: 'tube', [PALETTE_PARAMETER]: 'grad-sweetpea' } },
    { id: 'fold-pencil', label: '折光 · 红蓝铅笔', inputs: {}, parameters: { [SHAPE]: 'fold', [PALETTE_PARAMETER]: 'grad-pencil' } },
    { id: 'metal-wisteria', label: '液态金属 · 紫藤', inputs: {}, parameters: { [SHAPE]: 'metal', [PALETTE_PARAMETER]: 'grad-wisteria' } },
  ],
  ratios: ['4:5', '3:4', '1:1', '9:16', '16:9'],
  loopDefault: { parameterId: FLOW, to: 1, ease: 'linear', keys: [[0, 0], [1, 1]] },
  run: render,
  summarize: (stats) => [{ label: 'colours', value: String(stats.colorCount ?? 0) }],
}

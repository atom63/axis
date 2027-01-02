import { photoPalettes } from '../image/palettes'
import { rgbaHref } from '../photo-print/png'
import { PALETTE_PARAMETER } from '../request'
import type { ToolDefinition, ToolOutput, ToolRunRequest } from '../types'
import { fmt, pictureSvg } from './draw'
import { paintPixels } from './paint'
import { PAINT_KIND, PAINT_KINDS, paintKind, PAINTS, PLACES } from './places'

/** How many pixels a mark has to a px of a page 1600 wide. */
const FINE = 1.25

const COLOUR = 'paint.colour'
const WEIGHT = 'paint.weight'
const LOOSE = 'paint.loose'
const DRIPS = 'paint.drips'
const COLOURS = ['accent', 'ink', 'secondary', 'background'] as const

const LABELS = Object.fromEntries(PAINT_KINDS.map((kind) => [kind, PAINTS[kind].label]))

function render(request: ToolRunRequest): ToolOutput {
  const { canvas: { width, height, content }, parameters, palette, seed } = request
  const kind = paintKind(parameters)
  const { w, h } = PAINTS[kind]
  const s = Math.min(content.w / w, content.h / h)
  const ink = { x: content.x + (content.w - w * s) / 2, y: content.y + (content.h - h * s) / 2, w: w * s, h: h * s }
  const colour = COLOURS.find((item) => item === parameters[COLOUR]) ?? 'accent'
  const number = (id: string) => Number(parameters[id] ?? 1)
  const image = paintPixels(kind, seed, { weight: number(WEIGHT), loose: number(LOOSE), drips: number(DRIPS) }, palette[colour] ?? palette.ink, FINE)
  const svg = pictureSvg(request, 'Paint', '', `<image x="${fmt(ink.x)}" y="${fmt(ink.y)}" width="${fmt(ink.w)}" height="${fmt(ink.h)}" href="${rgbaHref(image)}" />`)
  return { svg, width, height, ink, stats: { pixels: image.width * image.height, svgBytes: svg.length } }
}

export const paintTool: ToolDefinition = {
  id: 'paint-mark',
  name: '喷漆泼墨 Paint Marks',
  description: '喷漆喷出来的圈、线、叉和箭头，和甩上去的墨。直接放在画面上，换种子就是另一笔。',
  engineVersion: 'paint-mark@1',
  canvas: { width: 1600, height: 1600, marginRatio: 0.08 },
  inkOnly: true,
  inputs: [],
  parameters: [
    { id: PAINT_KIND, kind: 'select', label: '痕迹 Mark', options: PAINT_KINDS, optionLabels: LABELS, defaultValue: 'ring' },
    { id: COLOUR, kind: 'select', label: '颜色 Colour', options: [...COLOURS], optionLabels: { accent: '强调色 Accent', ink: '墨色 Ink', secondary: '第二色 Secondary', background: '底色 Ground' }, defaultValue: 'accent' },
    { id: WEIGHT, kind: 'range', label: '粗细 Weight', hint: '喷漆是线有多粗，泼墨是墨团有多大。', min: 0.5, max: 1.6, step: 0.05, defaultValue: 1 },
    { id: LOOSE, kind: 'range', label: '飞溅 Spatter', min: 0, max: 2, step: 0.05, defaultValue: 1 },
    { id: DRIPS, kind: 'range', label: '流淌 Drips', hint: '从 0 拉上去，漆会往下淌，也能打关键帧。', min: 0, max: 2, step: 0.05, defaultValue: 1 },
    {
      id: PALETTE_PARAMETER,
      kind: 'select',
      label: '配色 Palette',
      options: photoPalettes.map((preset) => preset.id),
      optionLabels: Object.fromEntries(photoPalettes.map((preset) => [preset.id, preset.label])),
      defaultValue: 'ref-cream-blue',
    },
  ],
  palettes: photoPalettes,
  presets: PAINT_KINDS.map((kind) => ({ id: kind, label: LABELS[kind], inputs: {}, parameters: { [PAINT_KIND]: kind, ...(['blot', 'splash', 'streak'].includes(kind) ? { [COLOUR]: 'ink' } : {}) } })),
  piece: PLACES['paint-mark'],
  run: render,
  summarize: (stats) => [{ label: 'svg', value: `${Math.round((stats.svgBytes ?? 0) / 1024)} KB` }],
}

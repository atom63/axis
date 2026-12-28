import { photoPalettes } from '../image/palettes'
import { PALETTE_PARAMETER } from '../request'
import type { ToolDefinition, ToolOutput, ToolRunRequest } from '../types'
import { fmt, pictureSvg } from './draw'
import { pictureFolder } from './pictures'
import { DRAWING_KIND, DRAWING_KINDS, drawingKind, DRAWINGS, PLACES } from './places'

const LABELS = Object.fromEntries(DRAWING_KINDS.map((kind) => [kind, DRAWINGS[kind].label]))

const pictures = pictureFolder('drawings')

function render(request: ToolRunRequest): ToolOutput {
  const { width, height, content } = request.canvas
  const kind = drawingKind(request.parameters)
  const { w, h } = DRAWINGS[kind]
  const s = Math.min(content.w / w, content.h / h)
  const ink = { x: content.x + (content.w - w * s) / 2, y: content.y + (content.h - h * s) / 2, w: w * s, h: h * s }
  const svg = pictureSvg(request, 'Drawing', '', `<image x="${fmt(ink.x)}" y="${fmt(ink.y)}" width="${fmt(ink.w)}" height="${fmt(ink.h)}" href="${pictures.href(kind)}" />`)
  return { svg, width, height, ink, stats: { svgBytes: svg.length } }
}

export const drawingTool: ToolDefinition = {
  id: 'drawing',
  name: '手绘插图 Drawing',
  description: '撕纸、油画棒、水墨、彩笔和颜料的小插图，都是抠好的，直接放在画面上。',
  engineVersion: 'drawing@1',
  canvas: { width: 1600, height: 1600, marginRatio: 0.08 },
  inkOnly: true,
  prepareFor: (parameters, loadAsset) => pictures.load(drawingKind(parameters), loadAsset),
  inputs: [],
  parameters: [
    { id: DRAWING_KIND, kind: 'select', label: '插图 Picture', options: DRAWING_KINDS, optionLabels: LABELS, defaultValue: 'diver' },
    {
      id: PALETTE_PARAMETER,
      kind: 'select',
      label: '配色 Palette',
      hint: '只有底色跟着变，插图是它自己的颜色。',
      options: photoPalettes.map((preset) => preset.id),
      optionLabels: Object.fromEntries(photoPalettes.map((preset) => [preset.id, preset.label])),
      defaultValue: 'ref-cream-blue',
    },
  ],
  palettes: photoPalettes,
  presets: DRAWING_KINDS.map((kind) => ({ id: kind, label: LABELS[kind], inputs: {}, parameters: { [DRAWING_KIND]: kind } })),
  piece: PLACES.drawing,
  seedless: true,
  run: render,
  summarize: (stats) => [{ label: 'svg', value: `${Math.round((stats.svgBytes ?? 0) / 1024)} KB` }],
}

import { photoPalettes } from '../image/palettes'
import { PALETTE_PARAMETER } from '../request'
import type { ToolDefinition, ToolOutput, ToolRunRequest } from '../types'
import { fmt, pictureSvg, shadow } from './draw'
import { pictureFolder } from './pictures'
import { OBJECT_KIND, OBJECT_KINDS, objectKind, OBJECTS, PLACES } from './places'

const SHADOW = 'object.shadow'

const LABELS = Object.fromEntries(OBJECT_KINDS.map((kind) => [kind, OBJECTS[kind].label]))

const pictures = pictureFolder('objects')

function render(request: ToolRunRequest): ToolOutput {
  const { canvas, parameters, place } = request
  const { width, height, content } = canvas
  const kind = objectKind(parameters)
  const { w, h, long, lift } = OBJECTS[kind]
  const s = Math.min(content.w / w, content.h / h)
  const ink = { x: content.x + (content.w - w * s) / 2, y: content.y + (content.h - h * s) / 2, w: w * s, h: h * s }
  // Shadow lengths are set for the size it has on a page, and grow with it.
  const by = (lift * Math.max(w, h)) / long
  const dark = Math.min(1, Math.max(0, Number(parameters[SHADOW] ?? 0.6)))
  const turn = place?.turn ?? 0
  const defs = dark ? shadow('near', turn, { by: by * 1.2, soft: by, dark: 0.6 * dark }) + shadow('lift', turn, { by: by * 4, soft: by * 5, dark: 0.45 * dark }) : ''
  const picture = `<image width="${w}" height="${h}" href="${pictures.href(kind)}"${dark ? ' filter="url(#near)"' : ''} />`
  const svg = pictureSvg(request, 'Object', defs, `<g transform="translate(${fmt(ink.x)} ${fmt(ink.y)}) scale(${Number(s.toFixed(5))})"><g${dark ? ' filter="url(#lift)"' : ''}>${picture}</g></g>`)
  return { svg, width, height, ink, stats: { svgBytes: svg.length } }
}

export const objectTool: ToolDefinition = {
  id: 'object',
  name: '小物件 Object',
  description: '夹子、图钉、撕下的纸、吊牌、邮票和小票，都是抠好的照片，直接放在画面上。',
  engineVersion: 'object@1',
  canvas: { width: 1600, height: 1600, marginRatio: 0.08 },
  inkOnly: true,
  prepareFor: (parameters, loadAsset) => pictures.load(objectKind(parameters), loadAsset),
  inputs: [],
  parameters: [
    { id: OBJECT_KIND, kind: 'select', label: '种类 Kind', options: OBJECT_KINDS, optionLabels: LABELS, defaultValue: 'torn-paper' },
    { id: SHADOW, kind: 'range', label: '投影 Shadow', min: 0, max: 1, step: 0.05, defaultValue: 0.6 },
    {
      id: PALETTE_PARAMETER,
      kind: 'select',
      label: '配色 Palette',
      hint: '只有底色跟着变，小物件是它自己的颜色。',
      options: photoPalettes.map((preset) => preset.id),
      optionLabels: Object.fromEntries(photoPalettes.map((preset) => [preset.id, preset.label])),
      defaultValue: 'ref-cream-blue',
    },
  ],
  palettes: photoPalettes,
  presets: OBJECT_KINDS.map((kind) => ({ id: kind, label: LABELS[kind], inputs: {}, parameters: { [OBJECT_KIND]: kind } })),
  piece: PLACES.object,
  seedless: true,
  run: render,
  summarize: (stats) => [{ label: 'svg', value: `${Math.round((stats.svgBytes ?? 0) / 1024)} KB` }],
}

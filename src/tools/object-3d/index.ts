import { photoPalettes } from '../image/palettes'
import { fmt, pictureSvg } from '../pieces/draw'
import { PLACES } from '../pieces/places'
import { rgbaHref } from '../photo-print/png'
import { PALETTE_PARAMETER } from '../request'
import { toolRng } from '../seed'
import type { ToolDefinition, ToolLoop, ToolOutput, ToolRunRequest } from '../types'
import { drawn, LOOKS, type Look } from './draw'
import { SOLID_DENSE, SOLID_KIND, SOLID_LOOK, SOLID_TILT, SOLID_TURN, solidKind, SOLIDS, type SolidKind } from './kinds'
import { melted, type Solid } from './solid'
import { thorns } from './thorns'

/*
 * Things in space, built from a seed and a few numbers and seen from any side. The first family is liquid metal:
 * rings, knots, balls and frames that grow thorns.
 */

const WEIGHT = 'solid.weight'
const LONG = 'solid.long'

/** Points of the grid along the longer side: more for the thin ones, which take little room. */
const CELLS: Record<SolidKind, number> = { ring: 230, knot: 220, burr: 200, flare: 300, corner: 230, crest: 240, frame: 290, vine: 300 }
/** Px of the picture to one of the page, so that it is sharp a little larger than it is set, and the most along its longer side. */
const FINE = 1.15
const MOST = 1600
/** What a draft has of the grid and of the px. */
const DRAFT = { grid: 0.6, px: 0.45 }

/** The solids built last: turning one, or giving it another metal, does not build it again. */
const kept = new Map<string, Solid>()
function built(kind: SolidKind, { seed, seedBlend, draft }: ToolRunRequest, numbers: { dense: number; weight: number; long: number }): Solid {
  const key = JSON.stringify([kind, seed, seedBlend, draft === true, numbers])
  const solid = kept.get(key) ?? melted(thorns(kind, { ...numbers, rng: toolRng(seed, seedBlend, (value) => value * 7433 + 29), steps: 36 }), Math.round(CELLS[kind] * (draft ? DRAFT.grid : 1)))
  kept.delete(key)
  kept.set(key, solid)
  if (kept.size > 3) kept.delete(kept.keys().next().value!)
  return solid
}

function render(request: ToolRunRequest): ToolOutput {
  const { canvas: { width, height, content }, palette, parameters, place } = request
  const number = (id: string, fallback: number, least: number, most: number) => Math.min(most, Math.max(least, Number(parameters[id] ?? fallback)))
  const kind = solidKind(parameters)
  const { w, h } = SOLIDS[kind]
  // It keeps its shape in whatever it is given.
  const given = place?.w && place.h ? { w: place.w, h: place.h } : { w, h }
  const set = Math.min(given.w / w, given.h / h)
  const fits = set * Math.min(content.w / given.w, content.h / given.h)
  const box = { x: content.x + (content.w - w * fits) / 2, y: content.y + (content.h - h * fits) / 2, w: w * fits, h: h * fits }
  const solid = built(kind, request, { dense: number(SOLID_DENSE, 0.5, 0, 1), weight: number(WEIGHT, 1, 0.5, 2), long: number(LONG, 1, 0.4, 1.6) })
  const look = String(parameters[SOLID_LOOK])
  const px = Math.min(MOST / Math.max(w, h), (place?.w ? set : fits) * FINE) * (request.draft ? DRAFT.px : 1)
  const picture = drawn(solid, {
    turn: number(SOLID_TURN, 0, 0, 1) % 1,
    tilt: number(SOLID_TILT, 0, -90, 90),
    look: Object.hasOwn(LOOKS, look) ? (look as Look) : 'chrome',
    tint: palette.accent,
    width: Math.max(8, Math.round(w * px)),
    height: Math.max(8, Math.round(h * px)),
    fine: 2,
  })
  const svg = pictureSvg(request, '3D object', '', `<image x="${fmt(box.x)}" y="${fmt(box.y)}" width="${fmt(box.w)}" height="${fmt(box.h)}" preserveAspectRatio="none" href="${rgbaHref(picture)}" />`)
  return { svg, width, height, ink: box, stats: { svgBytes: svg.length } }
}

const KINDS = Object.keys(SOLIDS) as SolidKind[]
const KIND_LABELS = Object.fromEntries(KINDS.map((kind) => [kind, SOLIDS[kind].label]))
const LOOK_IDS = Object.keys(LOOKS) as Look[]

/** Once round: 1 is the same picture as 0. */
const LOOP: ToolLoop = { parameterId: SOLID_TURN, to: 1, ease: 'linear', keys: [[0, 0], [1, 1]] }

export const object3dTool: ToolDefinition = {
  id: 'object-3d',
  name: '3D 物件 3D Object',
  description: '液态金属的荆棘环、结、刺球和边框，八种真正的立体形。换种子就长成另一个，能转到任何角度，也能整圈转动。',
  engineVersion: 'object-3d@1',
  canvas: { width: 1600, height: 1600, marginRatio: 0.08 },
  inkOnly: true,
  drafts: true,
  sketches: true,
  inputs: [],
  forms: { parameter: SOLID_KIND, loops: Object.fromEntries(KINDS.map((kind) => [kind, LOOP])) },
  parameters: [
    { id: SOLID_KIND, kind: 'select', label: '形体 Shape', options: KINDS, optionLabels: KIND_LABELS, defaultValue: 'ring' },
    { id: SOLID_LOOK, kind: 'select', label: '质感 Material', hint: '金属和照着它的光。强调色跟着配色走。', options: LOOK_IDS, optionLabels: Object.fromEntries(LOOK_IDS.map((id) => [id, LOOKS[id].label])), defaultValue: 'chrome' },
    { id: SOLID_TURN, kind: 'range', label: '旋转 Turn', hint: '绕竖轴转一整圈。1 和 0 是同一张，能无缝循环。', min: 0, max: 1, step: 0.01, defaultValue: 0 },
    { id: SOLID_TILT, kind: 'range', label: '俯仰 Tilt', hint: '往右，上边朝你倒过来。', min: -90, max: 90, step: 1, defaultValue: 12 },
    { id: SOLID_DENSE, kind: 'range', label: '疏密 Density', hint: '往右，刺更多。', min: 0, max: 1, step: 0.05, defaultValue: 0.5 },
    { id: WEIGHT, kind: 'range', label: '粗细 Weight', min: 0.5, max: 2, step: 0.05, defaultValue: 1 },
    { id: LONG, kind: 'range', label: '刺长 Thorns', min: 0.4, max: 1.6, step: 0.05, defaultValue: 1 },
    { id: PALETTE_PARAMETER, kind: 'select', label: '配色 Palette', options: photoPalettes.map((preset) => preset.id), optionLabels: Object.fromEntries(photoPalettes.map((preset) => [preset.id, preset.label])), defaultValue: 'ref-cream-blue' },
  ],
  palettes: photoPalettes,
  presets: KINDS.map((kind) => ({ id: kind, label: KIND_LABELS[kind], inputs: {}, parameters: { [SOLID_KIND]: kind, ...SOLIDS[kind].look } })),
  piece: PLACES['object-3d'],
  loopDefault: LOOP,
  run: render,
  summarize: (stats) => [{ label: 'svg', value: `${Math.round((stats.svgBytes ?? 0) / 1024)} KB` }],
}

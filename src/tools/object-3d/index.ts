import { photoPalettes } from '../image/palettes'
import { fmt, pictureSvg } from '../pieces/draw'
import { PLACES } from '../pieces/places'
import { rgbaHref } from '../photo-print/png'
import { PALETTE_PARAMETER } from '../request'
import { toolRng } from '../seed'
import type { ToolDefinition, ToolLoop, ToolOutput, ToolRunRequest } from '../types'
import { drawn, LOOKS, type Look } from './draw'
import { COLOURS, FINISHES, LIGHTS, type ColourId, type FinishId, type LightId } from './finishes'
import { isThing, SOLID_DENSE, SOLID_KIND, SOLID_LEAN, SOLID_LOOK, SOLID_TILT, SOLID_TURN, solidKind, SOLIDS, wears, type SolidKind, type ThingKind, type ThornKind } from './kinds'
import { painted } from './paint'
import { melted, type Solid } from './solid'
import { thing } from './things'
import { thorns } from './thorns'

/*
 * Things in space, seen from any side. Two families: liquid metal, rings, knots, balls and frames that grow thorns from a
 * seed and a few numbers; and simple things, a padlock or a cherry, of up to four parts in materials of their own.
 */

const WEIGHT = 'solid.weight'
const LONG = 'solid.long'
const FINISH = 'solid.finish'
const COLOUR = 'solid.colour'
const LIGHT = 'solid.light'
/** What a thing wears when nobody has picked something else. */
const OWN = 'own'

/** Points of the grid along the longer side: more for the thin ones, which take little room. */
const CELLS: Record<ThornKind, number> = { ring: 230, knot: 220, burr: 200, flare: 300, corner: 230, crest: 240, frame: 290, vine: 300 }
const THING_CELLS = 176
/** Px of the picture to one of the page, so that it is sharp a little larger than it is set, and the most along its longer side. */
const FINE = 1.15
const MOST = 1600
/** What a draft has of the grid and of the px. */
const DRAFT = { grid: 0.6, px: 0.45 }

/** The solids built last: turning one, or giving it another material, does not build it again. */
const kept = new Map<string, Solid[]>()
function built(key: unknown[], build: () => Solid[]): Solid[] {
  const name = JSON.stringify(key)
  const solids = kept.get(name) ?? build()
  kept.delete(name)
  kept.set(name, solids)
  if (kept.size > 3) kept.delete(kept.keys().next().value!)
  return solids
}

type Stand = { turn: number; tilt: number; width: number; height: number; fine: number }
type Read = (id: string, fallback: number, least: number, most: number) => number

function metal(kind: ThornKind, { seed, seedBlend, draft, palette, parameters }: ToolRunRequest, number: Read, stand: Stand) {
  const numbers = { dense: number(SOLID_DENSE, 0.5, 0, 1), weight: number(WEIGHT, 1, 0.5, 2), long: number(LONG, 1, 0.4, 1.6) }
  const [solid] = built([kind, seed, seedBlend, draft === true, numbers], () => [
    melted(thorns(kind, { ...numbers, rng: toolRng(seed, seedBlend, (value) => value * 7433 + 29), steps: 36 }), Math.round(CELLS[kind] * (draft ? DRAFT.grid : 1))),
  ])
  const look = String(parameters[SOLID_LOOK])
  return drawn(solid, { ...stand, look: Object.hasOwn(LOOKS, look) ? (look as Look) : 'chrome', tint: palette.accent })
}

function simple(kind: ThingKind, { draft, palette, parameters }: ToolRunRequest, number: Read, stand: Stand) {
  const solids = built([kind, draft === true], () => thing(kind, Math.round(THING_CELLS * (draft ? DRAFT.grid : 1))))
  const own = wears(kind)
  const [finish, colour, light] = [FINISH, COLOUR, LIGHT].map((id) => String(parameters[id]))
  const { accent, secondary, ink, background } = palette
  // A pattern is the third colour on the first, and many a palette has one colour for both ink and accent.
  const other = [ink, secondary, background].find((each) => each && each !== accent) ?? background
  return painted(solids, {
    ...stand,
    lean: number(SOLID_LEAN, 0, -90, 90),
    stuff: FINISHES[Object.hasOwn(FINISHES, finish) ? (finish as FinishId) : own.finish].parts,
    five: colour === 'palette' ? [accent, secondary ?? other, other, background, secondary ?? ink] : Object.hasOwn(COLOURS, colour) ? COLOURS[colour as ColourId].five : own.five,
    light: LIGHTS[Object.hasOwn(LIGHTS, light) ? (light as LightId) : own.light],
  })
}

function render(request: ToolRunRequest): ToolOutput {
  const { canvas: { width, height, content }, parameters, place } = request
  const number: Read = (id, fallback, least, most) => Math.min(most, Math.max(least, Number(parameters[id] ?? fallback)))
  const kind = solidKind(parameters)
  const { w, h } = SOLIDS[kind]
  // It keeps its shape in whatever it is given.
  const given = place?.w && place.h ? { w: place.w, h: place.h } : { w, h }
  const set = Math.min(given.w / w, given.h / h)
  const fits = set * Math.min(content.w / given.w, content.h / given.h)
  const box = { x: content.x + (content.w - w * fits) / 2, y: content.y + (content.h - h * fits) / 2, w: w * fits, h: h * fits }
  const px = Math.min(MOST / Math.max(w, h), (place?.w ? set : fits) * FINE) * (request.draft ? DRAFT.px : 1)
  const stand: Stand = {
    turn: number(SOLID_TURN, 0, 0, 1) % 1,
    tilt: number(SOLID_TILT, 0, -90, 90),
    width: Math.max(8, Math.round(w * px)),
    height: Math.max(8, Math.round(h * px)),
    fine: 2,
  }
  const picture = isThing(kind) ? simple(kind, request, number, stand) : metal(kind, request, number, stand)
  const svg = pictureSvg(request, '3D object', '', `<image x="${fmt(box.x)}" y="${fmt(box.y)}" width="${fmt(box.w)}" height="${fmt(box.h)}" preserveAspectRatio="none" href="${rgbaHref(picture)}" />`)
  return { svg, width, height, ink: box, stats: { svgBytes: svg.length } }
}

const KINDS = Object.keys(SOLIDS) as SolidKind[]
const METALS = KINDS.filter((kind) => !isThing(kind))
const THINGS = KINDS.filter(isThing)
/** The three that show before the list is opened speak for both families. */
const TILES = [...new Set<SolidKind>(['ring', 'bubble', 'cherry', ...KINDS])]
const KIND_LABELS = Object.fromEntries(KINDS.map((kind) => [kind, SOLIDS[kind].label]))
const LOOK_IDS = Object.keys(LOOKS) as Look[]
/** The names of a list, after what comes before it. */
const named = (first: Record<string, string>, list: Record<string, { label: string }>) => {
  const optionLabels = { ...first, ...Object.fromEntries(Object.entries(list).map(([id, { label }]) => [id, label])) }
  return { options: Object.keys(optionLabels), optionLabels }
}
const AS_OWN = { [OWN]: '原配 As it comes' }

/** Once round: 1 is the same picture as 0. */
const LOOP: ToolLoop = { parameterId: SOLID_TURN, to: 1, ease: 'linear', keys: [[0, 0], [1, 1]] }

export const object3dTool: ToolDefinition = {
  id: 'object-3d',
  name: '3D 物件 3D Object',
  description: '八种液态金属，换种子就长成另一个；十二个小物件，光标、挂锁、樱桃，能换材质、颜色和灯光。都能转到任何角度，也能整圈转动。',
  engineVersion: 'object-3d@1',
  canvas: { width: 1600, height: 1600, marginRatio: 0.08 },
  inkOnly: true,
  drafts: true,
  sketches: true,
  inputs: [],
  forms: { parameter: SOLID_KIND, loops: Object.fromEntries(KINDS.map((kind) => [kind, LOOP])) },
  parameters: [
    { id: SOLID_KIND, kind: 'select', label: '形体 Shape', options: KINDS, optionLabels: KIND_LABELS, defaultValue: 'ring' },
    { id: SOLID_LOOK, form: METALS, kind: 'select', label: '质感 Material', hint: '金属和照着它的光。强调色跟着配色走。', options: LOOK_IDS, optionLabels: Object.fromEntries(LOOK_IDS.map((id) => [id, LOOKS[id].label])), defaultValue: 'chrome' },
    { id: FINISH, form: THINGS, kind: 'select', label: '材质 Material', hint: '原配是每个物件自己的样子。', ...named(AS_OWN, FINISHES), defaultValue: OWN },
    { id: COLOUR, form: THINGS, kind: 'select', label: '颜色 Colours', hint: '跟着配色时，用下面选的那套。', ...named({ ...AS_OWN, palette: '跟着配色 Palette' }, COLOURS), defaultValue: OWN },
    { id: LIGHT, form: THINGS, kind: 'select', label: '灯光 Light', ...named(AS_OWN, LIGHTS), defaultValue: OWN },
    { id: SOLID_TURN, kind: 'range', label: '旋转 Turn', hint: '绕竖轴转一整圈。1 和 0 是同一张，能无缝循环。', min: 0, max: 1, step: 0.01, defaultValue: 0 },
    { id: SOLID_TILT, kind: 'range', label: '俯仰 Tilt', hint: '往右，上边朝你倒过来。', min: -90, max: 90, step: 1, defaultValue: 12 },
    { id: SOLID_LEAN, form: THINGS, kind: 'range', label: '侧倾 Lean', hint: '在画面里往左或往右歪。', min: -90, max: 90, step: 1, defaultValue: 0 },
    { id: SOLID_DENSE, form: METALS, kind: 'range', label: '疏密 Density', hint: '往右，刺更多。', min: 0, max: 1, step: 0.05, defaultValue: 0.5 },
    { id: WEIGHT, form: METALS, kind: 'range', label: '粗细 Weight', min: 0.5, max: 2, step: 0.05, defaultValue: 1 },
    { id: LONG, form: METALS, kind: 'range', label: '刺长 Thorns', min: 0.4, max: 1.6, step: 0.05, defaultValue: 1 },
    { id: PALETTE_PARAMETER, kind: 'select', label: '配色 Palette', options: photoPalettes.map((preset) => preset.id), optionLabels: Object.fromEntries(photoPalettes.map((preset) => [preset.id, preset.label])), defaultValue: 'ref-cream-blue' },
  ],
  palettes: photoPalettes,
  presets: TILES.map((kind) => ({ id: kind, label: KIND_LABELS[kind], inputs: {}, parameters: { [SOLID_KIND]: kind, ...SOLIDS[kind].look } })),
  piece: PLACES['object-3d'],
  loopDefault: LOOP,
  run: render,
  summarize: (stats) => [{ label: 'svg', value: `${Math.round((stats.svgBytes ?? 0) / 1024)} KB` }],
}

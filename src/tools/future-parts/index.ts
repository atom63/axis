import { photoPalettes } from '../image/palettes'
import { fmt, pictureSvg } from '../pieces/draw'
import { PLACES } from '../pieces/places'
import { PALETTE_PARAMETER } from '../request'
import { toolRng } from '../seed'
import type { ToolDefinition, ToolLoop, ToolOutput, ToolRunRequest } from '../types'
import { px, type Sheet } from './draw'
import { desktop, form, girder, plate, pod } from './frames'
import { FUTURE_KIND, futureKind, FUTURE_PARTS, type FuturePart } from './kinds'
import { cast, metalTones, METALS, type Metal } from './metal'
import { burst, circuit, finger, matrix, orbit, phases, platter, ruler, scope, speed } from './meters'
import { ball, chain, flow, globe, horizon, ripple, terrain, tunnel, twist } from './space'

/*
 * The small parts of a page that looks forward from the past: liquid metal, rooms of lines, instruments and frames.
 * Each is drawn from a few numbers in one ink, so it can be made denser, heavier or quite another one, and it moves.
 */

const LOOK = 'future.look'
const DENSE = 'future.dense'
const LINE = 'future.line'
const RUN = 'future.run'
const COLOR = 'future.colour'

const DRAWN: Record<Exclude<FuturePart, Metal>, (sheet: Sheet) => string> = { tunnel, horizon, terrain, ball, ripple, globe, twist, chain, flow, orbit, phases, scope, ruler, circuit, finger, matrix, platter, burst, speed, plate, pod, form, desktop, girder }

/** Strips that are drawn lying, and turned where they are given more height than width. */
const TURNED = new Set<FuturePart>(['ruler', 'matrix', 'speed', 'girder'])

/** Made of bands and dots, which are as thick as there are few of them: no line to set. */
const SOLID = new Set<FuturePart>(['ball', 'ripple', 'flow', 'finger', 'burst', 'speed'])

const isMetal = (kind: FuturePart): kind is Metal => kind in METALS

function render(request: ToolRunRequest): ToolOutput {
  const { canvas, palette, parameters, place, seed, seedBlend } = request
  const { width, height, content } = canvas
  const number = (id: string, fallback: number, least: number, most: number) => Math.min(most, Math.max(least, Number(parameters[id] ?? fallback)))
  const kind = futureKind(parameters)
  const { w: ownW, h: ownH, cut } = FUTURE_PARTS[kind]
  // A frame or a strip fills what it is given; anything else keeps its shape in it.
  const given = place?.w && place.h ? { w: place.w, h: place.h } : { w: ownW, h: ownH }
  const fits = Math.min(given.w / ownW, given.h / ownH)
  const size = cut ? given : { w: ownW * fits, h: ownH * fits }
  const s = Math.min(content.w / given.w, content.h / given.h)
  const box = { x: content.x + (content.w - size.w * s) / 2, y: content.y + (content.h - size.h * s) / 2, w: size.w * s, h: size.h * s }
  const ink = parameters[COLOR] === 'accent' ? palette.accent : parameters[COLOR] === 'secondary' ? palette.secondary ?? palette.ink : palette.ink
  const dense = number(DENSE, 0.5, 0, 1)
  const line = number(LINE, 4, 1, 14)
  const run = number(RUN, 0, 0, 1) % 1
  const rng = toolRng(seed, seedBlend, (value) => value * 6007 + 83)

  let defs = ''
  let body: string
  if (isMetal(kind)) {
    const shiny = parameters[LOOK] !== 'flat'
    // Under the shine the thing stands still and the light goes round it; flat, it moves itself.
    const own = { rng, dense, weight: 0.55 + line * 0.1125, run: shiny ? 0 : run }
    const { d, shine } = cast(kind, JSON.stringify([kind, seed, seedBlend, dense, line, own.run]), own)
    const k = size.h / 1000
    if (shiny) {
      defs = `<clipPath id="poured"><path d="${d}" clip-rule="evenodd" /></clipPath>`
      body = `<g transform="scale(${Number(k.toFixed(5))})"><g clip-path="url(#poured)"><image width="${px(METALS[kind].wide * 1000)}" height="1000" preserveAspectRatio="none" href="${shine(metalTones(ink), run, seed)}" /></g></g>`
    } else body = `<path d="${d}" fill="${ink}" fill-rule="evenodd" transform="scale(${Number(k.toFixed(5))})" />`
  } else {
    // On a small part a thick line would leave no room for anything else.
    const sheet = { ...size, line: Math.min(line, Math.min(size.w, size.h) / 12), dense, run, ink, rng }
    body = TURNED.has(kind) && size.h > size.w ? `<g transform="translate(${px(size.w)} 0) rotate(90)">${DRAWN[kind]({ ...sheet, w: size.h, h: size.w })}</g>` : DRAWN[kind](sheet)
  }
  const svg = pictureSvg(request, 'Future part', defs, `<g transform="translate(${fmt(box.x)} ${fmt(box.y)}) scale(${Number(s.toFixed(5))})">${body}</g>`)
  return { svg, width, height, ink: box, stats: { svgBytes: svg.length } }
}

const KINDS = Object.keys(FUTURE_PARTS) as FuturePart[]
const LABELS = Object.fromEntries(KINDS.map((kind) => [kind, FUTURE_PARTS[kind].label]))
const PRESETS = Object.fromEntries(KINDS.map((kind) => [kind, FUTURE_PARTS[kind].look]))

/** Every part closes its loop: 1 is the same picture as 0. */
const LOOP: ToolLoop = { parameterId: RUN, to: 1, ease: 'linear', keys: [[0, 0], [1, 1]] }

export const futurePartsTool: ToolDefinition = {
  id: 'future-parts',
  name: '复古未来元素 Future Parts',
  description: '液态金属荆棘、线框空间、假仪表和信息框，三十种画好的小元素。都能换疏密，大多还能换粗细和样子，也都能动。',
  engineVersion: 'future-parts@1',
  canvas: { width: 1600, height: 1600, marginRatio: 0.08 },
  inkOnly: true,
  inputs: [],
  forms: { parameter: FUTURE_KIND, loops: Object.fromEntries(KINDS.map((kind) => [kind, LOOP])) },
  parameters: [
    { id: FUTURE_KIND, kind: 'select', label: '元素 Part', options: KINDS, optionLabels: LABELS, defaultValue: KINDS[0] },
    { id: LOOK, form: Object.keys(METALS), kind: 'select', label: '质地 Surface', options: ['metal', 'flat'], optionLabels: { metal: '液态金属 Liquid metal', flat: '平涂 Flat' }, defaultValue: 'metal' },
    { id: DENSE, kind: 'range', label: '疏密 Density', hint: '往右，线、格子和枝杈更多。', min: 0, max: 1, step: 0.05, defaultValue: 0.5 },
    { id: LINE, form: KINDS.filter((kind) => !SOLID.has(kind)), kind: 'range', label: '粗细 Weight', hint: '线有多粗，画面像素，放大元素线也不变粗。金属是枝杈的粗细，跟着元素一起放大。', min: 1, max: 14, step: 0.5, defaultValue: 4 },
    { id: RUN, kind: 'range', label: '动 Motion', hint: '转、流动或闪一轮。1 和 0 是同一张，能无缝循环。', min: 0, max: 1, step: 0.01, defaultValue: 0 },
    { id: COLOR, kind: 'select', label: '颜色 Colour', options: ['ink', 'accent', 'secondary'], optionLabels: { ink: '字色 Ink', accent: '强调色 Accent', secondary: '第二色 Second' }, defaultValue: 'ink' },
    { id: PALETTE_PARAMETER, kind: 'select', label: '配色 Palette', options: photoPalettes.map((preset) => preset.id), optionLabels: Object.fromEntries(photoPalettes.map((preset) => [preset.id, preset.label])), defaultValue: 'ref-black-white' },
  ],
  palettes: photoPalettes,
  presets: KINDS.map((kind) => ({ id: kind, label: LABELS[kind], inputs: {}, parameters: { [FUTURE_KIND]: kind, ...PRESETS[kind] } })),
  piece: PLACES['future-parts'],
  loopDefault: LOOP,
  run: render,
  summarize: (stats) => [{ label: 'svg', value: `${Math.round((stats.svgBytes ?? 0) / 1024)} KB` }],
}

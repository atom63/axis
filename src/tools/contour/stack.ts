import type { ParameterDefinition } from '../../engine/parameterSchema'
import { cutDefs, fmt, num, page, photoStats, subjectBox } from '../image-stretch/art'
import type { ResolvedSubject } from '../mask'
import { createOccupancy, stampRect } from '../occupancy'
import { mix } from '../sign-wall/colours'
import type { ToolLoop, ToolOutput, ToolPreset, ToolRunRequest } from '../types'
import { landform, terrainNoise } from './field'
import { soften } from '../soften'
import { above, clamp, FORM } from './form'

/* A model cut from board: sheet on sheet, seen from the side, with the photo itself on the ones the subject is made of. */

const form = 'stack'

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'stack.rise', form, kind: 'range', label: '高度 Height', hint: '每一层有多厚。0 是平的一张。', min: 0, max: 1, step: 0.01, defaultValue: 0.6 },
  { id: 'stack.layers', form, kind: 'range', label: '层数 Layers', hint: '从地面到山顶一共几层。', min: 6, max: 32, step: 1, defaultValue: 18 },
  { id: 'stack.tilt', form, kind: 'range', label: '躺下 Tilt', hint: '模型往后躺多少，躺得越多越像从旁边看。', min: 0, max: 1, step: 0.05, defaultValue: 0.45 },
  { id: 'stack.spread', form, kind: 'range', label: '山脚 Spread', hint: '主体外面的山坡铺多远。', min: 0.05, max: 1, step: 0.05, defaultValue: 0.5 },
  { id: 'stack.relief', form, kind: 'range', label: '起伏 Relief', hint: '山坡有多不规则。', min: 0, max: 1, step: 0.05, defaultValue: 0.35 },
]

export const LOOP: ToolLoop = { parameterId: 'stack.rise', to: 0 }

export const PRESETS: ToolPreset[] = [
  { id: 'stack-lamp', label: '叠板 · 台灯', inputs: { subject: 'sample:table-lamp' }, parameters: { [FORM]: form, 'palette.preset': 'signal-blue' } },
  { id: 'stack-pepper', label: '叠板 · 红椒', inputs: { subject: 'sample:red-pepper' }, parameters: { [FORM]: form, 'palette.preset': 'ref-green-yellow' } },
]

const RIM = 0.42

export function draw(request: ToolRunRequest, subject: ResolvedSubject): ToolOutput {
  const { canvas, parameters, palette, seed } = request
  const { width: W, height: H } = canvas
  const short = Math.min(W, H)
  const box = subjectBox(subject)
  const layers = Math.round(clamp(num(parameters['stack.layers'], 18), 4, 40))
  const lean = clamp(num(parameters['stack.tilt'], 0.45), 0, 1)
  const flat = 1 - lean * 0.45
  const highest = short * 0.36
  const rise = (clamp(num(parameters['stack.rise'], 0.6), 0, 1) * highest) / layers
  const relief = clamp(num(parameters['stack.relief'], 0.35), 0, 1)
  const cell = short / 230
  // The plan the sheets are cut from runs past the page on every side, however high the model is and however far it lies back.
  const side = cell * 6
  const plan = { w: W + side * 2, h: (H + highest + side * 4) / flat }
  const scale = Math.min((W * 0.74) / box.w, (H * 0.74) / flat / box.h)
  const [x, y] = [plan.w / 2 - (box.x + box.w / 2) * scale, plan.h / 2 - (box.y + box.h / 2) * scale]
  const cols = Math.ceil(plan.w / cell)
  const rows = Math.ceil(plan.h / cell)
  const k = subject.scale * scale
  const inside = new Float32Array(cols * rows)
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const mx = (c * cell - x) / k
      const my = (r * cell - y) / k
      inside[r * cols + c] = subject.coverage(mx, my, mx + cell / k, my + cell / k)
    }
  }
  const reach = (short / cell) * (0.1 + clamp(num(parameters['stack.spread'], 0.5), 0.05, 1) * 0.5)
  const land = landform(inside, cols, rows, reach, RIM)
  const noise = terrainNoise(cols, rows, cell, seed, request.seedBlend)
  // The slope is rough and the subject is not: its own edge is always a step.
  for (let i = 0; i < land.length; i += 1) if (inside[i] < 0.5) land[i] = Math.min(RIM * 0.97, land[i] + noise[i] * relief * 0.3)
  const field = soften(land, cols, rows, 1)

  const defs: string[] = [`<filter id="st-lift" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="${fmt(short * 0.004)}" dy="${fmt(short * 0.007)}" stdDeviation="${fmt(short * 0.007)}" flood-color="#000" flood-opacity="0.4" /></filter>`]
  const drawn: string[] = []
  const lift = (level: number) => (H - plan.h * flat) / 2 + (rise * layers) / 2 - level * rise
  const low = mix(palette.background, palette.ink, 0.12)
  let sheets = 0
  for (let i = 1; i <= layers; i += 1) {
    const at = i / (layers + 1)
    const d = above(field, cols, rows, at, cell)
    if (!d) continue
    sheets += 1
    const own = at > RIM
    const share = Math.min(1, at / RIM)
    const top = share < 0.5 ? mix(low, palette.secondary ?? palette.ink, share * 2) : mix(palette.secondary ?? palette.ink, palette.accent, share * 2 - 1)
    const wallColour = own ? mix(palette.accent, '#000000', 0.35) : mix(top, '#000000', 0.34)
    defs.push(`<path id="st-${i}" fill-rule="evenodd" clip-rule="evenodd" d="${d}" />`)
    const put = (down: number) => `matrix(1 0 0 ${fmt(flat, 4)} ${fmt(-side)} ${fmt(lift(i) + down)})`
    const steps = Math.max(1, Math.ceil(rise / 3))
    const wall = rise > 0.5 ? Array.from({ length: steps }, (_, step) => `<use href="#st-${i}" transform="${put((rise * (steps - step)) / steps)}" />`).join('') : ''
    drawn.push(`<g fill="${wallColour}" filter="url(#st-lift)">${wall}<use href="#st-${i}" transform="${put(0)}" /></g>`)
    if (own) {
      defs.push(`<clipPath id="st-c${i}"><use href="#st-${i}" /></clipPath>`)
      drawn.push(`<g transform="${put(0)}"><g clip-path="url(#st-c${i})"><g transform="translate(${fmt(x)} ${fmt(y)}) scale(${fmt(scale, 5)})"><use href="#is-src" /></g></g></g>`)
    } else drawn.push(`<use href="#st-${i}" transform="${put(0)}" fill="${top}" />`)
  }
  const svg = page(request, cutDefs(subject) + defs.join(''), drawn.join('\n'), 'Contour: board model')
  const occupancy = createOccupancy(W, H)
  stampRect(occupancy, 0, 0, W, H)
  return { svg, width: W, height: H, occupancy, stats: { levels: layers, loops: sheets, labels: 0, ...photoStats(subject, svg) } }
}

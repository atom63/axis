import type { ParameterDefinition } from '../../engine/parameterSchema'
import { cutDefs, fmt, num, page, photoStats, subjectBox } from '../image-stretch/art'
import type { ResolvedSubject } from '../mask'
import { createOccupancy, stampRect } from '../occupancy'
import { toolRng } from '../seed'
import type { ToolLoop, ToolOutput, ToolPreset, ToolRunRequest } from '../types'
import { clamp, FORM } from './form'
import { groundsOf } from './grounds'

/* Sheets of coloured paper with the same picture on each, torn across and laid over one another out of step. */

const form = 'torn'

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'torn.shift', form, kind: 'range', label: '错开 Shift', hint: '每一条往旁边错开多远。0 是对齐的一张。', min: 0, max: 1, step: 0.01, defaultValue: 0.5 },
  { id: 'torn.count', form, kind: 'range', label: '几条 Strips', hint: '撕成几条。', min: 2, max: 9, step: 1, defaultValue: 4 },
  { id: 'torn.size', form, kind: 'range', label: '主体大小 Size', hint: '主体占画面多大，超过 1 就出血。', min: 0.5, max: 1.8, step: 0.05, defaultValue: 1 },
  { id: 'torn.zoom', form, kind: 'range', label: '大小不一 Zoom', hint: '每条里的主体放大得不一样多。', min: 0, max: 1, step: 0.05, defaultValue: 0.35 },
  { id: 'torn.slope', form, kind: 'range', label: '撕的角度 Slope', hint: '撕口斜多少。', min: -1, max: 1, step: 0.05, defaultValue: 0.3 },
  { id: 'torn.edge', form, kind: 'range', label: '白边 Edge', hint: '撕口露出的白色纸芯有多宽。', min: 0, max: 1, step: 0.05, defaultValue: 0.5 },
]

export const LOOP: ToolLoop = { parameterId: 'torn.shift', to: 0 }

export const PRESETS: ToolPreset[] = [
  { id: 'torn-boombox', label: '撕开 · 收录机', inputs: { subject: 'sample:boombox' }, parameters: { [FORM]: form, 'palette.preset': 'ref-orange-black' } },
  { id: 'torn-dancer', label: '撕开 · 舞者', inputs: { subject: 'sample:dancer' }, parameters: { [FORM]: form, 'torn.count': 5, 'palette.preset': 'ref-violet-white' } },
]

/** A line torn across `length` px: slow bends with a fine tear on them, `reach` px at most from straight. */
export function tear(next: () => number, length: number, reach: number, steps: number) {
  const octaves = [
    { every: steps / 3, weight: 0.5 },
    { every: steps / 9, weight: 0.26 },
    { every: steps / 34, weight: 0.14 },
    { every: 1, weight: 0.1 },
  ].map(({ every, weight }) => ({ every, weight, values: Array.from({ length: Math.ceil(steps / every) + 2 }, () => next() * 2 - 1) }))
  return Array.from({ length: steps + 1 }, (_, step) => {
    const off = octaves.reduce((sum, { every, weight, values }) => {
      const at = Math.floor(step / every)
      const t = step / every - at
      const eased = t * t * (3 - 2 * t)
      return sum + weight * (values[at] + (values[at + 1] - values[at]) * eased)
    }, 0)
    return [(step / steps) * length, off * reach] as const
  })
}

export function draw(request: ToolRunRequest, subject: ResolvedSubject): ToolOutput {
  const { canvas, parameters } = request
  const { width: W, height: H } = canvas
  const short = Math.min(W, H)
  const box = subjectBox(subject)
  const count = Math.round(clamp(num(parameters['torn.count'], 4), 2, 9))
  const shift = clamp(num(parameters['torn.shift'], 0.5), 0, 1)
  const zoom = clamp(num(parameters['torn.zoom'], 0.35), 0, 1)
  const slope = clamp(num(parameters['torn.slope'], 0.3), -1, 1) * 0.16
  const edge = clamp(num(parameters['torn.edge'], 0.5), 0, 1) * short * 0.02
  const rng = toolRng(request.seed, request.seedBlend, (seed) => seed * 6007 + 71)
  // Between fitting the page and covering it, so something wide has a part on most strips of a tall page.
  const scale = Math.sqrt((W / box.w) * (H / box.h)) * num(parameters['torn.size'], 1)
  const grounds = groundsOf(request.palette, subject)
  const steps = 180
  const thick = H / count
  const lines = Array.from({ length: count - 1 }, (_, i) => {
    const base = thick * (i + 1) + rng.float(-0.18, 0.18) * thick
    const lean = slope * rng.float(0.5, 1.3) * W
    const line = tear(rng.next, W, Math.min(thick * 0.16, short * 0.05), steps)
    const fibre = tear(rng.next, W, 1, steps)
    return line.map(([x, y], step) => {
      const at = base + y + lean * (x / W - 0.5)
      return { x, y: at, out: at + edge * (0.95 + fibre[step][1] * 1.3) }
    })
  })
  const plans = Array.from({ length: count }, (_, i) => ({ side: (i % 2 ? 1 : -1) * rng.float(0.45, 1), grow: rng.next() }))
  const [ox, oy] = [box.x + box.w / 2, box.y + box.h / 2]
  const defs: string[] = [`<filter id="tn-lift" x="-5%" y="-20%" width="110%" height="150%"><feDropShadow dx="0" dy="${fmt(short * 0.006)}" stdDeviation="${fmt(short * 0.008)}" flood-color="#000" flood-opacity="0.42" /></filter>`]
  const drawn: string[] = []
  for (let i = count - 1; i >= 0; i -= 1) {
    const { side, grow } = plans[i]
    const own = scale * (1 + zoom * (i % 2 ? 0.25 + grow * 0.75 : -grow * 0.12) * Math.min(1, shift * 4))
    const x = W / 2 + side * shift * W * 0.36
    // Drawn larger, it keeps the part of the picture that this strip shows.
    const middle = (i + 0.5) * thick
    const y = middle - (oy + (middle - H / 2) / scale) * own
    const picture = `<rect width="${W}" height="${H}" fill="${grounds[i % grounds.length]}" /><g transform="translate(${fmt(x - ox * own)} ${fmt(y)}) scale(${fmt(own, 5)})"><use href="#is-cut" /></g>`
    if (i === count - 1) {
      drawn.push(picture)
      continue
    }
    const line = lines[i]
    const down = (key: 'y' | 'out') => `M0 0H${W}V${fmt(line[steps][key], 1)}${line.toReversed().map((point) => `L${fmt(point.x, 1)} ${fmt(point[key], 1)}`).join('')}Z`
    defs.push(`<clipPath id="tn-${i}"><path d="${down('y')}" /></clipPath>`)
    drawn.push(`<path d="${down('out')}" fill="#fbf9f4" filter="url(#tn-lift)" /><g clip-path="url(#tn-${i})">${picture}</g>`)
  }
  const svg = page(request, cutDefs(subject) + defs.join(''), drawn.join('\n'), 'Slice shift: torn')
  const occupancy = createOccupancy(W, H)
  stampRect(occupancy, 0, 0, W, H)
  return { svg, width: W, height: H, occupancy, stats: { slices: count, moved: shift > 0 ? count : 0, maxOffset: Number((shift * W * 0.36).toFixed(1)), ...photoStats(subject, svg) } }
}

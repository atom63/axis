import type { ParameterDefinition } from '../../engine/parameterSchema'
import { cutDefs, fmt, num, page, photoStats, solidAt, subjectBox } from '../image-stretch/art'
import type { ResolvedSubject } from '../mask'
import { distanceTo } from '../mask/distance'
import { createOccupancy, stampRect } from '../occupancy'
import { toolRng } from '../seed'
import type { ToolLoop, ToolOutput, ToolPreset, ToolRunRequest } from '../types'
import { clamp, FORM } from './form'
import { groundsOf } from './grounds'

/* The picture fills the page and is cut into wheels that lie on one another, each turned on its own. */

const form = 'discs'

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'discs.turn', form, kind: 'range', label: '转动 Turn', hint: '每一圈转开多少。0 是完整的画面。', min: 0, max: 1, step: 0.01, defaultValue: 0.5 },
  { id: 'discs.count', form, kind: 'range', label: '几圈 Wheels', hint: '切成几圈。', min: 2, max: 16, step: 1, defaultValue: 6 },
  { id: 'discs.size', form, kind: 'range', label: '主体大小 Size', hint: '主体占画面多大，超过 1 就出血。', min: 0.6, max: 2.4, step: 0.05, defaultValue: 1.25 },
  { id: 'discs.colours', form, kind: 'range', label: '底色数 Colours', hint: '圈与圈之间换几种底色。1 是同一种。', min: 1, max: 4, step: 1, defaultValue: 2 },
  { id: 'discs.lift', form, kind: 'range', label: '投影 Shadow', hint: '每一圈浮起来多高。', min: 0, max: 1, step: 0.05, defaultValue: 0.5 },
]

export const LOOP: ToolLoop = { parameterId: 'discs.turn', to: 0 }

export const PRESETS: ToolPreset[] = [
  { id: 'discs-pineapple', label: '转盘 · 菠萝', inputs: { subject: 'sample:pineapple' }, parameters: { [FORM]: form, 'palette.preset': 'ref-violet-white' } },
  { id: 'discs-tulip', label: '转盘 · 郁金香', inputs: { subject: 'sample:tulip' }, parameters: { [FORM]: form, 'discs.count': 8, 'palette.preset': 'ref-rose-cream' } },
]

/** The point farthest in from the subject's edge, photo px. */
function broadest({ mask, scale }: ResolvedSubject) {
  const depth = distanceTo((i) => mask.alpha[i] < 0.5, mask.width, mask.height)
  let most = 0
  for (let i = 1; i < depth.length; i += 1) if (depth[i] > depth[most]) most = i
  return { x: ((most % mask.width) + 0.5) * scale, y: (Math.floor(most / mask.width) + 0.5) * scale }
}

export function draw(request: ToolRunRequest, subject: ResolvedSubject): ToolOutput {
  const { canvas, parameters } = request
  const { width: W, height: H } = canvas
  const short = Math.min(W, H)
  const box = subjectBox(subject)
  const count = Math.round(clamp(num(parameters['discs.count'], 6), 2, 16))
  const turn = clamp(num(parameters['discs.turn'], 0.5), 0, 1)
  const lift = clamp(num(parameters['discs.lift'], 0.5), 0, 1)
  const rng = toolRng(request.seed, request.seedBlend, (seed) => seed * 8011 + 37)
  const scale = Math.min(W / box.w, H / box.h) * num(parameters['discs.size'], 1.25)
  const grounds = groundsOf(request.palette, subject, Math.round(clamp(num(parameters['discs.colours'], 2), 1, 4)))
  const [cx, cy] = [W / 2, H / 2]
  // The wheels turn about the middle of the subject, or about its broadest part where the middle is empty.
  const middle = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
  const pin = solidAt(subject, middle.x, middle.y) ? middle : broadest(subject)
  // The outermost wheel is the page itself, and the one inside it is cut by the page's sides.
  const far = short * 0.6
  const weights = Array.from({ length: count - 1 }, () => rng.float(0.55, 1.45))
  const whole = weights.reduce((sum, weight) => sum + weight, 0)
  const turns = Array.from({ length: count }, (_, i) => (i % 2 ? 1 : -1) * rng.float(0.3, 1) * 180 * turn)
  const picture = (i: number) => `<g transform="rotate(${fmt(turns[i])} ${fmt(cx)} ${fmt(cy)}) translate(${fmt(cx - pin.x * scale)} ${fmt(cy - pin.y * scale)}) scale(${fmt(scale, 5)})"><use href="#is-cut" /></g>`
  const defs = [`<filter id="dc-lift" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="${fmt(short * 0.012 * lift)}" stdDeviation="${fmt(short * 0.016 * lift)}" flood-color="#000" flood-opacity="0.5" /></filter>`]
  const drawn = [`<rect width="${W}" height="${H}" fill="${grounds[0]}" />${picture(0)}`]
  let radius = far
  weights.forEach((weight, index) => {
    const i = index + 1
    const circle = `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(radius)}"`
    defs.push(`<clipPath id="dc-${i}">${circle} /></clipPath>`)
    drawn.push(`${circle} fill="${grounds[i % grounds.length]}"${lift > 0 ? ' filter="url(#dc-lift)"' : ''} /><g clip-path="url(#dc-${i})">${picture(i)}</g>`)
    radius -= (far * weight) / whole
  })
  const svg = page(request, cutDefs(subject) + defs.join(''), drawn.join('\n'), 'Slice shift: wheels')
  const occupancy = createOccupancy(W, H)
  stampRect(occupancy, 0, 0, W, H)
  return { svg, width: W, height: H, occupancy, stats: { slices: count, moved: turn > 0 ? count : 0, maxOffset: Number(Math.max(...turns.map(Math.abs)).toFixed(1)), ...photoStats(subject, svg) } }
}

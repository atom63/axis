import type { ParameterDefinition } from '../../engine/parameterSchema'
import { createRng } from '../../engine/rng'
import type { ResolvedSubject } from '../mask'
import { createOccupancy, stampRect } from '../occupancy'
import type { ToolLoop, ToolOutput, ToolPreset, ToolRunRequest } from '../types'
import { cutDefs, FORM, fmt, num, page, photoStats, piece, subjectBox } from './art'

/* The subject several times side by side, each pulled long in other places, from edge to edge of the page. */

const form = 'long'

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'long.pull', form, kind: 'range', label: '拉长 Pull', hint: '0 是原来的样子，1 拉到撑满画面。', min: 0, max: 1, step: 0.01, defaultValue: 1 },
  { id: 'long.count', form, kind: 'range', label: '几个 Count', hint: '主体并排几个，每个拉长的地方都不同。', min: 1, max: 7, step: 1, defaultValue: 3 },
  { id: 'long.cuts', form, kind: 'range', label: '拉几处 Places', hint: '每个主体有几处被拉长。', min: 1, max: 4, step: 1, defaultValue: 2 },
  { id: 'long.uneven', form, kind: 'range', label: '长短差别 Uneven', hint: '0 每处拉得一样长，1 有的很长有的很短。', min: 0, max: 1, step: 0.05, defaultValue: 0.7 },
  { id: 'long.gap', form, kind: 'range', label: '间距 Gap', hint: '主体之间和画面四边留多少。', min: 0, max: 0.1, step: 0.005, defaultValue: 0.02 },
]

export const LOOP: ToolLoop = { parameterId: 'long.pull', to: 0 }

export const PRESETS: ToolPreset[] = [
  { id: 'long-moka', label: '拉长 · 摩卡壶', inputs: { subject: 'sample:moka-pot' }, parameters: { [FORM]: 'long', 'palette.preset': 'ref-orange-black' } },
  { id: 'long-sneaker', label: '拉长 · 球鞋', inputs: { subject: 'sample:sneaker' }, parameters: { [FORM]: 'long', 'long.count': 4, 'long.cuts': 1, 'palette.preset': 'ref-green-yellow' } },
]

const STEPS = 60

/**
 * How badly the subject takes a pull at each of `STEPS` places along it: a place where its outline is about to change
 * smears into a slab that belongs to nothing, and an empty one tears it in two.
 */
export function pullCosts(subject: ResolvedSubject, upright: boolean) {
  const { mask } = subject
  const { bbox } = mask
  const length = upright ? bbox.h : bbox.w
  const width = upright ? bbox.w : bbox.h
  const solid = (along: number, across: number) => {
    const x = bbox.x + (upright ? across : along)
    const y = bbox.y + (upright ? along : across)
    return (mask.alpha[Math.min(mask.height - 1, y) * mask.width + Math.min(mask.width - 1, x)] ?? 0) >= 0.5
  }
  const reach = Math.max(1, Math.round(length * 0.02))
  return Array.from({ length: STEPS }, (_, step) => {
    const along = Math.min(length - 1, Math.round(((step + 0.5) / STEPS) * length))
    let covered = 0
    let changed = 0
    for (let across = 0; across < width; across += 1) {
      const here = solid(along, across)
      if (here) covered += 1
      if (here !== solid(Math.max(0, along - reach), across) || here !== solid(Math.min(length - 1, along + reach), across)) changed += 1
    }
    return covered === 0 ? 10 : changed / covered
  })
}

/** Where one of the subjects is pulled (0..1 along it, in order) and what share of the pull each place takes. */
export function pullPlan(costs: number[], seed: number, index: number, cuts: number, uneven: number) {
  const rng = createRng(seed * 7919 + index * 104729 + 41)
  const picked: { at: number; weight: number }[] = []
  for (let cut = 0; cut < cuts; cut += 1) {
    // Each place is looked for in its own stretch of the subject, away from its two ends.
    const low = 0.06 + (0.88 * cut) / cuts
    const high = 0.06 + (0.88 * (cut + 1)) / cuts
    let best = { at: (low + high) / 2, score: Infinity }
    costs.forEach((cost, step) => {
      const taste = rng.next()
      const at = (step + 0.5) / costs.length
      if (at < low || at >= high) return
      const score = cost * 3 + taste * 0.5
      if (score < best.score) best = { at, score }
    })
    const size = rng.next()
    picked.push({ at: best.at, weight: 1 - uneven + uneven * (0.04 + size ** 3 * 2) })
  }
  const total = picked.reduce((sum, { weight }) => sum + weight, 0)
  return picked.map(({ at, weight }) => ({ at, share: weight / total }))
}

export function draw(request: ToolRunRequest, subject: ResolvedSubject): ToolOutput {
  const { canvas, parameters, seed, seedBlend } = request
  const box = subjectBox(subject)
  // What is wider than tall is pulled sideways, one above the other.
  const upright = box.h >= box.w
  const size = upright ? { along: box.h, across: box.w } : { along: box.w, across: box.h }
  const sheet = upright ? { along: canvas.height, across: canvas.width } : { along: canvas.width, across: canvas.height }
  const count = Math.max(1, Math.round(num(parameters['long.count'], 3)))
  const gap = num(parameters['long.gap'], 0.02) * Math.min(canvas.width, canvas.height)
  const lane = (sheet.across - gap * (count + 1)) / count
  const room = sheet.along - gap * 2
  // At least a quarter of the way is pull, however wide a lane is.
  const scale = Math.min(lane / size.across, (room * 0.75) / size.along)
  const spare = (room - size.along * scale) * Math.min(1, Math.max(0, num(parameters['long.pull'], 1)))
  const cuts = Math.max(1, Math.round(num(parameters['long.cuts'], 2)))
  const uneven = num(parameters['long.uneven'], 0.7)
  const costs = pullCosts(subject, upright)
  const blend = seedBlend ? Math.min(1, Math.max(0, seedBlend.amount)) : 0

  const occupancy = createOccupancy(canvas.width, canvas.height)
  let body = ''
  for (let index = 0; index < count; index += 1) {
    // The places are chosen for whole seeds only, and slide from one choice to the next between them.
    const here = pullPlan(costs, seed, index, cuts, uneven)
    const next = blend > 0 ? pullPlan(costs, seedBlend!.to, index, cuts, uneven) : here
    // Weighed this way each end is exactly the seed's own number, with nothing lost to rounding.
    const between = (from: number, to: number) => from * (1 - blend) + to * blend
    const pulls = here.map(({ at, share }, cut) => ({ at: between(at, next[cut].at), share: between(share, next[cut].share) }))
    const across = gap + index * (lane + gap) + (lane - size.across * scale) / 2
    const put = (from: number, thick: number, at: number, length: number) => {
      if (upright) return piece({ x: box.x, y: box.y + from, w: box.w, h: thick }, { x: across, y: at, w: size.across * scale, h: length })
      return piece({ x: box.x + from, y: box.y, w: thick, h: box.h }, { x: at, y: across, w: length, h: size.across * scale })
    }
    // It stands on the foot of the page, or starts from its left edge.
    let at = upright ? sheet.along - gap - size.along * scale - spare : gap
    const [x, y, w, h] = upright ? [across, at, size.across * scale, size.along * scale + spare] : [at, across, size.along * scale + spare, size.across * scale]
    stampRect(occupancy, x, y, w, h)
    let last = 0
    let held = ''
    let pulled = ''
    for (const pull of [...pulls, { at: 1, share: 0 }]) {
      const kept = (pull.at - last) * size.along
      held += put(last * size.along, kept, at, kept * scale)
      at += kept * scale
      const long = pull.share * spare
      // It goes on a little under the kept parts, so no ground shows where they meet.
      if (pull.at < 1) pulled += put(pull.at * size.along - 0.25, 0.5, at - 2, long + 4)
      at += long
      last = pull.at
    }
    body += pulled + held
  }
  const svg = page(request, cutDefs(subject), body)
  return { svg, width: canvas.width, height: canvas.height, occupancy, stats: { cells: count * (cuts + 1), stretched: count * cuts, lane: Number(fmt(lane)), ...photoStats(subject, svg) } }
}

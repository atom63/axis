import type { ParameterDefinition } from '../../engine/parameterSchema'
import type { ResolvedSubject } from '../mask'
import { createOccupancy, stampRect } from '../occupancy'
import type { ToolCanvas, ToolLoop, ToolOutput, ToolPreset, ToolRunRequest } from '../types'
import { colourAt, cutDefs, FORM, fmt, num, page, photoStats, piece, solidAt, subjectBox } from './art'

/* The subject is cut across, and every pixel of the cut runs on as a line, side by side round the bends and off the page. */

const KEEPS = ['base', 'tip'] as const

const form = 'ribbon'

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'ribbon.length', form, kind: 'range', label: '拉出长度 Length', hint: '丝带拉出来多长。1 是一直拉出画面。', min: 0, max: 1, step: 0.01, defaultValue: 1 },
  { id: 'ribbon.turns', form, kind: 'range', label: '弯几次 Bends', hint: '丝带掉头几次再拉出画面。', min: 0, max: 5, step: 1, defaultValue: 2 },
  { id: 'ribbon.size', form, kind: 'range', label: '粗细 Width', hint: '丝带多宽，主体跟着一起变大。', min: 0.1, max: 0.6, step: 0.01, defaultValue: 0.34 },
  { id: 'ribbon.slit', form, kind: 'range', label: '切口 Cut', hint: '从主体的哪里开始拉，主体留下多少。', min: 0.1, max: 0.9, step: 0.01, defaultValue: 0.5 },
  { id: 'ribbon.gap', form, kind: 'range', label: '弯的松紧 Bend gap', hint: '相邻两道丝带之间的空隙。', min: 0.04, max: 0.6, step: 0.02, defaultValue: 0.14 },
  { id: 'ribbon.keep', form, kind: 'select', label: '留下哪头 Keep', hint: '横的主体分左右，竖的主体分上下。', options: [...KEEPS], optionLabels: { base: '左边或底部 Left or foot', tip: '右边或顶部 Right or top' }, defaultValue: 'base' },
]

export const LOOP: ToolLoop = { parameterId: 'ribbon.length', to: 0 }

export const PRESETS: ToolPreset[] = [
  { id: 'ribbon-sneaker', label: '丝带 · 球鞋', inputs: { subject: 'sample:sneaker' }, parameters: { [FORM]: 'ribbon', 'ribbon.slit': 0.45, 'palette.preset': 'signal-blue' } },
  { id: 'ribbon-lamp', label: '丝带 · 台灯', inputs: { subject: 'sample:table-lamp' }, parameters: { [FORM]: 'ribbon', 'ribbon.slit': 0.7, 'ribbon.turns': 1, 'ribbon.size': 0.4, 'palette.preset': 'ref-forest-lemon' } },
]

/** A run of the ribbon's middle line: straight along `u`, or half a circle from one row to the next. */
type Run = { length: number } & ({ from: number; to: number; row: number } | { centre: number; row: number; way: 1 | -1 })

export interface RibbonPlan {
  /** Page px of a photo px. */
  scale: number
  /** Half the ribbon's width, and the radius its middle line turns on. */
  half: number
  radius: number
  /** Where the kept part starts along the pull, and the rows' middle lines across it. */
  start: number
  cut: number
  rows: number[]
  runs: Run[]
  length: number
}

/**
 * The way of the ribbon on a page `along` px long the way it is pulled and `across` px the other way. The kept part
 * always fits before the first bend; rows that do not fit the page go on past its far side.
 */
export function planRibbon(size: { along: number; across: number }, page: { along: number; across: number; margin: number }, asked: { width: number; turns: number; slit: number; gap: number }): RibbonPlan {
  const { margin } = page
  const room = page.along - margin * 2
  const spread = 1 + asked.gap / 2
  const kept = size.along * asked.slit
  // The kept part and the outer half of a bend, or two halves of bends, side by side in the room there is.
  const scale = Math.min((asked.width * Math.min(page.along, page.across)) / size.across, asked.turns > 0 ? Math.min(room / (kept + size.across * (0.5 + spread / 2)), room / (size.across * (1 + spread))) : room / kept)
  const half = (size.across * scale) / 2
  const radius = half * spread
  const tall = half * 2 + radius * 2 * asked.turns
  const first = tall > page.across - margin * 2 ? margin + half : (page.across - tall) / 2 + half
  const rows = Array.from({ length: asked.turns + 1 }, (_, row) => first + radius * 2 * row)
  const start = margin
  const cut = start + kept * scale
  const far = page.along - margin - radius - half
  const near = margin + radius + half
  const runs: Run[] = []
  let at = cut - 2
  rows.forEach((_, row) => {
    const way = row % 2 === 0 ? 1 : -1
    const last = row === rows.length - 1
    const to = last ? (way > 0 ? page.along + 4 : -4) : way > 0 ? far : near
    // The first row starts under the kept part, so no ground shows where they meet.
    runs.push({ from: at, to, row, length: Math.abs(to - at) })
    if (!last) runs.push({ centre: to, row, way, length: Math.PI * radius })
    at = to
  })
  // Rows past the far side are never seen, so the whole pull ends with the last run that is.
  const seen = runs.filter((run) => rows[run.row] - half < page.across)
  return { scale, half, radius, start, cut, rows, runs, length: seen.reduce((sum, run) => sum + run.length, 0) }
}

/** The path of the line `off` px across from the ribbon's middle, as far as `length`. `at` puts a point on the page, `flip` says that it mirrors. */
export function strandPath(plan: RibbonPlan, off: number, length: number, at: (along: number, across: number) => string, flip: boolean) {
  let left = length
  let d = ''
  for (const run of plan.runs) {
    if (left <= 0) break
    const share = Math.min(1, left / run.length)
    if ('from' in run) {
      // Every second row runs back, so its lines are the other way round.
      const across = plan.rows[run.row] + (run.row % 2 === 0 ? off : -off)
      if (!d) d = `M${at(run.from, across)}`
      d += `L${at(run.from + (run.to - run.from) * share, across)}`
    } else {
      const radius = plan.radius - run.way * off
      const angle = Math.PI * share
      const middle = plan.rows[run.row] + plan.radius
      const r = fmt(radius)
      d += `A${r} ${r} 0 0 ${run.way > 0 !== flip ? 1 : 0} ${at(run.centre + run.way * Math.sin(angle) * radius, middle - Math.cos(angle) * radius)}`
    }
    left -= run.length
  }
  return d
}

/** The ribbon's lines cut across the subject: each a colour and how far from the middle, photo px, with the gaps left out. */
function strands(subject: ResolvedSubject, lengthwise: boolean, slit: number, step: number) {
  const box = subjectBox(subject)
  const size = lengthwise ? box.w : box.h
  const start = lengthwise ? box.x : box.y
  const found: { off: number; colour: string }[] = []
  for (let t = step / 2; t < size; t += step) {
    const [x, y] = lengthwise ? [start + t, slit] : [slit, start + t]
    if (solidAt(subject, x, y)) found.push({ off: t - size / 2, colour: colourAt(subject, x, y) })
  }
  return found
}

/** The cut asked for, or the nearest one with some body where it falls into a hollow and there is nothing to pull. */
export function cutWithBody(asked: number, bodyAt: (slit: number) => number) {
  if (bodyAt(asked) > 0.01) return asked
  const cuts = Array.from({ length: 81 }, (_, step) => 0.1 + step / 100).map((slit) => ({ slit, body: bodyAt(slit) }))
  const enough = Math.max(...cuts.map(({ body }) => body)) * 0.5
  if (enough <= 0) return asked
  return cuts.filter(({ body }) => body >= enough).sort((a, b) => Math.abs(a.slit - asked) - Math.abs(b.slit - asked))[0].slit
}

function stampRibbon(plan: RibbonPlan, length: number, canvas: ToolCanvas, at: (along: number, across: number) => [number, number]) {
  const occupancy = createOccupancy(canvas.width, canvas.height)
  const mark = (along: number, across: number) => {
    const [x, y] = at(along, across)
    stampRect(occupancy, x - occupancy.cell / 2, y - occupancy.cell / 2, occupancy.cell, occupancy.cell)
  }
  const step = occupancy.cell
  for (let off = -plan.half; off <= plan.half; off += step) {
    for (let along = plan.start; along < plan.cut; along += step) mark(along, plan.rows[0] + off)
    let left = length
    for (const run of plan.runs) {
      const run_ = Math.min(left, run.length)
      for (let on = 0; on < run_; on += step) {
        if ('from' in run) mark(run.from + Math.sign(run.to - run.from) * on, plan.rows[run.row] + off)
        else {
          const angle = (on / run.length) * Math.PI
          const radius = plan.radius - run.way * off
          mark(run.centre + run.way * Math.sin(angle) * radius, plan.rows[run.row] + plan.radius - Math.cos(angle) * radius)
        }
      }
      left -= run_
    }
  }
  return occupancy
}

export function draw(request: ToolRunRequest, subject: ResolvedSubject): ToolOutput {
  const { canvas, parameters } = request
  const box = subjectBox(subject)
  // A subject taller than wide stands on the page and is pulled up from its foot, or down from its top.
  const upright = box.h > box.w
  const tip = parameters['ribbon.keep'] === 'tip'
  // The pull runs from the kept end.
  const back = upright !== tip
  const span = upright ? box.h : box.w
  const wide = upright ? box.w : box.h
  const cutFor = (slit: number) => (upright ? box.y : box.x) + (back ? span * (1 - slit) : span * slit)
  const slit = cutWithBody(Math.min(0.9, Math.max(0.1, num(parameters['ribbon.slit'], 0.5))), (cut) => strands(subject, upright, cutFor(cut) + (back ? 1 : -1), wide / 200).length / 200)
  const margin = canvas.content.x
  const plan = planRibbon(
    upright ? { along: box.h, across: box.w } : { along: box.w, across: box.h },
    upright ? { along: canvas.height, across: canvas.width, margin } : { along: canvas.width, across: canvas.height, margin },
    { width: num(parameters['ribbon.size'], 0.34), turns: Math.round(num(parameters['ribbon.turns'], 2)), slit, gap: num(parameters['ribbon.gap'], 0.14) },
  )
  // Rows go up the page, or to the right for a subject that stands.
  const place = (along: number, across: number): [number, number] => {
    const on = back ? (upright ? canvas.height : canvas.width) - along : along
    return upright ? [across, on] : [on, canvas.height - across]
  }
  const at = (along: number, across: number) => place(along, across).map((value) => fmt(value)).join(' ')
  // Turned on its side or drawn backwards, a page is a mirror of the plan; both, and it is none.
  const mirrors = (upright ? 1 : 0) + (upright ? 0 : 1) + (back ? 1 : 0)
  const flip = mirrors % 2 === 1

  const { scale, half } = plan
  const length = Math.min(1, Math.max(0, num(parameters['ribbon.length'], 1))) * plan.length
  const cutAt = cutFor(slit)
  const pen = Math.min(canvas.width, canvas.height) / 700
  const lines = length > 0 ? strands(subject, upright, cutAt + (back ? 1 : -1), pen / scale) : []
  const sign = upright ? 1 : -1
  const strand = (off: number, colour: string, width?: number) => `<path d="${strandPath(plan, off * scale * sign, length, at, flip)}" stroke="${colour}"${width ? ` stroke-width="${fmt(width)}"` : ''} />`
  // Shown small, thin lines let the ground through between them, so broad ones of the same colours lie underneath.
  const broad: string[] = []
  for (let first = 0; first < lines.length; ) {
    let end = first
    while (end + 1 < lines.length && end - first < 7 && (lines[end + 1].off - lines[end].off) * scale < pen * 1.5) end += 1
    if (end > first) broad.push(strand((lines[first].off + lines[end].off) / 2, lines[(first + end) >> 1].colour, (lines[end].off - lines[first].off) * scale + pen))
    first = end + 1
  }
  const ribbon = broad.join('') + lines.map(({ off, colour }) => strand(off, colour)).join('')

  const kept = span * slit
  const from = upright ? { x: box.x, y: back ? cutAt : box.y, w: box.w, h: kept } : { x: back ? cutAt : box.x, y: box.y, w: kept, h: box.h }
  const [ax, ay] = place(plan.start, plan.rows[0] - half)
  const [bx, by] = place(plan.cut, plan.rows[0] + half)
  const subjectArt = piece(from, { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) })
  const svg = page(request, cutDefs(subject), `<g fill="none" stroke-width="${fmt(pen * 1.5)}">${ribbon}</g>\n${subjectArt}`)
  return { svg, width: canvas.width, height: canvas.height, occupancy: stampRibbon(plan, length, canvas, place), stats: { cells: lines.length, stretched: lines.length, ...photoStats(subject, svg) } }
}

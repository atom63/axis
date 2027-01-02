import { frameRect, type PageGrid, type Rect } from '../page/grid'
import type { Frame, ResolvedElement } from '../page/types'
import { shapeFrame } from '../shape/shape'

/*
 * What a hand does to a frame. On the grid every move and edge lands on whole columns and rows; a free
 * frame (canvas px) moves by whole px and catches on the grid's lines when it comes near one. Pure, so the
 * gestures are tested without a browser.
 */

export interface Point {
  x: number
  y: number
}

/** The edges a handle moves: -1 the start, 1 the end, 0 neither. */
export interface Handle {
  x: -1 | 0 | 1
  y: -1 | 0 | 1
}

export const HANDLES: Handle[] = [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => ({ x, y }) as Handle)).filter(({ x, y }) => x || y)
/** The least width and height of a free frame. */
const LEAST = 8
/** The least columns and rows of a block worth putting something new in. */
const LEAST_ROOM = 2

export const onGrid = (frame: Frame): frame is Extract<Frame, { columns: unknown }> => 'columns' in frame

/** Where an element stands without a hand's frame; undefined for a picture lying on the whole page and for text in the whole type area. */
export const ownFrame = (element: ResolvedElement): Frame | undefined => element.frame ?? (element.kind === 'shape' ? shapeFrame(element.shape.box) : undefined)

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Columns or rows of the grid as one axis. */
function axis(grid: PageGrid, along: 'x' | 'y') {
  const x = along === 'x'
  const size = x ? grid.cell.w : grid.cell.h
  return { start: x ? grid.area.x : grid.area.y, size, step: size + grid.gutter, count: x ? grid.columns : grid.rows }
}

/** The column or row a point lies in, half of each gutter included; a point off the grid takes the nearest. */
function trackAt(grid: PageGrid, along: 'x' | 'y', at: number) {
  const { start, step, count } = axis(grid, along)
  return clamp(Math.floor((at - start + grid.gutter / 2) / step) + 1, 1, count)
}

/** The frame drawn from one point to another: every column and row it touches, or, when free, just what was drawn. */
export function drawFrame(grid: PageGrid, from: Point, to: Point, free = false): Frame {
  if (free) {
    const [w, h] = [Math.max(LEAST, Math.round(Math.abs(to.x - from.x))), Math.max(LEAST, Math.round(Math.abs(to.y - from.y)))]
    return { x: Math.round(Math.min(from.x, to.x)), y: Math.round(Math.min(from.y, to.y)), w, h }
  }
  const span = (along: 'x' | 'y'): [number, number] => {
    const [a, b] = [trackAt(grid, along, from[along]), trackAt(grid, along, to[along])]
    return [Math.min(a, b), Math.max(a, b)]
  }
  return { columns: span('x'), rows: span('y') }
}

/** A frame of so many columns and rows from the cell under a point, moved in where the grid ends. */
export function frameAt(grid: PageGrid, at: Point, columns: number, rows: number): Frame {
  const span = (along: 'x' | 'y', wanted: number): [number, number] => {
    const { count } = axis(grid, along)
    const taken = Math.min(wanted, count)
    const first = Math.min(trackAt(grid, along, at[along]), count - taken + 1)
    return [first, first + taken - 1]
  }
  return { columns: span('x', columns), rows: span('y', rows) }
}

/** Two lengths on one axis overlap; without a gutter neighbours share an edge, give or take the rounding. */
const meet = (a: number, long: number, b: number, wide: number) => Math.min(a + long, b + wide) - Math.max(a, b) > 1e-6

/**
 * The largest block of whole cells no box touches: where something new goes. The higher of two equal blocks,
 * then the one nearer the start. A full page gives the middle of the grid, over what is there.
 */
export function roomFor(grid: PageGrid, taken: Rect[]): Frame {
  const { columns, rows } = grid
  const free = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, column) => {
      const cell = frameRect(grid, { columns: [column + 1, column + 1], rows: [row + 1, row + 1] })
      return !taken.some(({ x, y, w, h }) => meet(x, w, cell.x, cell.w) && meet(y, h, cell.y, cell.h))
    }),
  )
  let best: { area: number; frame: Frame } | undefined
  for (let top = 0; top < rows; top += 1)
    for (let left = 0; left < columns; left += 1) {
      let right = columns
      for (let bottom = top; bottom < rows; bottom += 1) {
        const stop = free[bottom].indexOf(false, left)
        right = Math.min(right, stop < 0 ? columns : stop)
        const [wide, high] = [right - left, bottom - top + 1]
        if (!wide) break
        if (Math.min(wide, high) >= Math.min(LEAST_ROOM, columns, rows) && wide * high > (best?.area ?? 0)) best = { area: wide * high, frame: { columns: [left + 1, right], rows: [top + 1, bottom + 1] } }
      }
    }
  if (best) return best.frame
  const middle = (count: number): [number, number] => {
    const span = Math.ceil(count / 2)
    const first = Math.floor((count - span) / 2) + 1
    return [first, first + span - 1]
  }
  return { columns: middle(columns), rows: middle(rows) }
}

/** The grid frame nearest to a box. */
export function snapFrame(grid: PageGrid, rect: Rect): Frame {
  const span = (along: 'x' | 'y', at: number, length: number): [number, number] => {
    const { start, step, count } = axis(grid, along)
    const taken = clamp(Math.round((length + grid.gutter) / step), 1, count)
    const first = clamp(Math.round((at - start) / step) + 1, 1, count - taken + 1)
    return [first, first + taken - 1]
  }
  return { columns: span('x', rect.x, rect.w), rows: span('y', rect.y, rect.h) }
}

/** The whole columns and rows nearest to a size, in the middle of the page: as many are free before it as after. */
export function middleFrame(grid: PageGrid, { w, h }: { w: number; h: number }): Frame {
  const span = (along: 'x' | 'y', length: number): [number, number] => {
    const { step, count } = axis(grid, along)
    const taken = count - 2 * clamp(Math.round((count - (length + grid.gutter) / step) / 2), 0, Math.floor((count - 1) / 2))
    const first = (count - taken) / 2 + 1
    return [first, first + taken - 1]
  }
  return { columns: span('x', w), rows: span('y', h) }
}

/** The same box in canvas px, off the grid. */
export function freeFrame(grid: PageGrid, frame: Frame): Frame {
  const { x, y, w, h } = frameRect(grid, frame)
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
}

/** The frame moved by a drag. */
export function moveFrame(grid: PageGrid, frame: Frame, by: Point): Frame {
  if (!onGrid(frame)) return { ...frame, x: Math.round(frame.x + by.x), y: Math.round(frame.y + by.y) }
  const move = (along: 'x' | 'y', [from, to]: [number, number]): [number, number] => {
    const { step, count } = axis(grid, along)
    const shift = clamp(Math.round(by[along] / step), 1 - from, count - to)
    return [from + shift, to + shift]
  }
  return { columns: move('x', frame.columns), rows: move('y', frame.rows) }
}

/** The frame a step on, down and to the end, or back where the page's grid stops: a copy there shows beside its original. */
export function besideFrame(grid: PageGrid, frame: Frame): Frame {
  if (!onGrid(frame)) return moveFrame(grid, frame, { x: grid.cell.w / 2, y: grid.cell.w / 2 })
  const { w, h } = grid.cell
  const step = (by: 1 | -1) => moveFrame(grid, frame, { x: by * (w + grid.gutter), y: by * (h + grid.gutter) })
  const [on, back] = [step(1), step(-1)]
  if (!onGrid(on) || !onGrid(back)) return frame
  return { columns: on.columns[0] === frame.columns[0] ? back.columns : on.columns, rows: on.rows[0] === frame.rows[0] ? back.rows : on.rows }
}

/** A distance changed by a drag: by whole columns and rows, or by whole px when free. Unlike a frame it may leave the page, which is where things enter from. */
export function shiftBy(grid: PageGrid, shift: Point, by: Point, free: boolean): Point {
  const along = (key: 'x' | 'y') => {
    const step = free ? 1 : axis(grid, key).step
    return Math.round(shift[key] + Math.round(by[key] / step) * step)
  }
  return { x: along('x'), y: along('y') }
}

/** Whether a distance is whole columns and rows, so that stepping on by them stays on the grid. */
export const onSteps = (grid: PageGrid, shift: Point) => (['x', 'y'] as const).every((key) => Math.abs(shift[key] - Math.round(shift[key] / axis(grid, key).step) * axis(grid, key).step) <= 0.5)

/** A scale after a hand on the frame went from one point to another about its centre, in whole percent. */
export function scaleBy(scale: number, centre: Point, from: Point, to: Point): number {
  const reach = (p: Point) => Math.hypot(p.x - centre.x, p.y - centre.y)
  return Math.round(((scale || 0.01) * reach(to) * 100) / Math.max(1, reach(from))) / 100
}

/** The frame with one or two of its edges moved by a drag; the opposite edges stay. */
export function resizeFrame(grid: PageGrid, frame: Frame, handle: Handle, by: Point): Frame {
  if (!onGrid(frame)) {
    const next = { ...frame }
    if (handle.x > 0) next.w = Math.max(LEAST, Math.round(frame.w + by.x))
    if (handle.y > 0) next.h = Math.max(LEAST, Math.round(frame.h + by.y))
    if (handle.x < 0) next.w = Math.max(LEAST, Math.round(frame.w - by.x))
    if (handle.y < 0) next.h = Math.max(LEAST, Math.round(frame.h - by.y))
    if (handle.x < 0) next.x = frame.x + frame.w - next.w
    if (handle.y < 0) next.y = frame.y + frame.h - next.h
    return next
  }
  const move = (along: 'x' | 'y', edge: -1 | 0 | 1, [from, to]: [number, number]): [number, number] => {
    const { step, count } = axis(grid, along)
    const shift = Math.round(by[along] / step)
    if (edge > 0) return [from, clamp(to + shift, from, count)]
    if (edge < 0) return [clamp(from + shift, 1, to), to]
    return [from, to]
  }
  return { columns: move('x', handle.x, frame.columns), rows: move('y', handle.y, frame.rows) }
}

/** A frame that still fits after the grid lost columns or rows. */
export function fitFrame(grid: PageGrid, frame: Frame): Frame {
  if (!onGrid(frame)) return frame
  const fit = ([from, to]: [number, number], count: number): [number, number] => {
    const last = Math.min(to, count)
    return [Math.max(1, Math.min(from, last)), last]
  }
  return { columns: fit(frame.columns, grid.columns), rows: fit(frame.rows, grid.rows) }
}

/** A drag seen along the axes of a frame turned by `degrees`. */
export function turnBack({ x, y }: Point, degrees: number): Point {
  const turn = (-degrees * Math.PI) / 180
  return { x: x * Math.cos(turn) - y * Math.sin(turn), y: x * Math.sin(turn) + y * Math.cos(turn) }
}

/** The angle after the rotation handle went from one point to another about a centre: steps of 15°, or whole degrees when free. From -180 to 180. */
export function turnBy(rotate: number, centre: Point, from: Point, to: Point, free: boolean): number {
  const angle = (p: Point) => (Math.atan2(p.y - centre.y, p.x - centre.x) * 180) / Math.PI
  const step = free ? 1 : 15
  return upright(Math.round((rotate + angle(to) - angle(from)) / step) * step)
}

/** Whether a point is on a box turned about a centre. */
export function hits(rect: Rect, centre: Point, rotate: number, point: Point): boolean {
  const local = turnBack({ x: point.x - centre.x, y: point.y - centre.y }, rotate)
  const [x, y] = [local.x + centre.x, local.y + centre.y]
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h
}

/** A size as a multiple, a turn in degrees and a way in canvas px: what two fingers do to the thing between them. */
export interface Pinch {
  scale: number
  turn: number
  by: Point
}

/** Degrees a turned thing is caught at within: upright, on its side, upside down. */
const CATCH = 4

/** What takes one pair of points to another, for a thing with its centre here that is turned by `rotate`: it stays under the fingers. A turn comes in whole degrees, and near a right angle it is one. */
export function pinch([a, b]: [Point, Point], [c, d]: [Point, Point], centre: Point, rotate: number, limits: readonly [number, number]): Pinch {
  const between = (p: Point, q: Point) => ({ long: Math.hypot(q.x - p.x, q.y - p.y), angle: (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI })
  const [from, to] = [between(a, b), between(c, d)]
  const scale = clamp(to.long / Math.max(1, from.long), ...limits)
  const asked = rotate + to.angle - from.angle
  const right = Math.round(asked / 90) * 90
  const turned = Math.abs(asked - right) <= CATCH ? right : Math.round(asked)
  const turn = turned - rotate
  const arm = turnBack({ x: (centre.x - a.x) * scale, y: (centre.y - a.y) * scale }, -turn)
  return { scale, turn, by: { x: c.x + arm.x - centre.x, y: c.y + arm.y - centre.y } }
}

/** An angle as a file keeps it: from -180 to 180. */
export const upright = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180 || 0

/** A free frame made larger or smaller about its centre, and moved. It rounds up, so words that filled their line still fit it. */
export function growFrame({ x, y, w, h }: Rect, scale: number, by: Point): Rect {
  const [wide, high] = [Math.max(LEAST, Math.ceil(w * scale)), Math.max(LEAST, Math.ceil(h * scale))]
  return { x: Math.round(x + w / 2 + by.x - wide / 2), y: Math.round(y + h / 2 + by.y - high / 2), w: wide, h: high }
}

/** A line of the page that a dragged box has caught on. */
export interface Caught {
  along: 'x' | 'y'
  at: number
}

/** A line, and how far off it what is dragged is. */
interface Near {
  at: number
  off: number
}

/** The nearest line within `reach`. */
function nearest(lines: Near[], reach: number): Near | undefined {
  return lines.filter(({ off }) => Math.abs(off) <= reach).reduce<Near | undefined>((best, line) => (best && Math.abs(best.off) <= Math.abs(line.off) ? best : line), undefined)
}

/** Where a box's first and last edge may stand on one axis: the margins and the paper's edge, and with `cells` every column or row. */
function edgeLines(grid: PageGrid, canvas: { width: number; height: number }, along: 'x' | 'y', cells: boolean) {
  const { start, size, step, count } = axis(grid, along)
  const { bleed } = grid
  const whole = along === 'x' ? canvas.width : canvas.height
  const tracks = Array.from({ length: cells ? count : 1 }, (_, i) => i * step)
  const long = cells ? size : (count - 1) * step + size
  return {
    first: [0, ...(bleed ? [-bleed] : []), ...tracks.map((at) => start + at)],
    last: [whole, ...(bleed ? [whole + bleed] : []), ...tracks.map((at) => start + at + long)],
    middle: whole / 2,
  }
}

/** A drag that catches where the box's edges meet the margins or the paper's edge, or its middle the page's middle, when it is within `reach`; with `cells`, also where they meet a column or a row. */
export function catchDrag(grid: PageGrid, canvas: { width: number; height: number }, box: Rect, by: Point, reach: number, cells = false): { by: Point; caught: Caught[] } {
  const caught: Caught[] = []
  const along = (key: 'x' | 'y') => {
    const [start, long] = key === 'x' ? [box.x + by.x, box.w] : [box.y + by.y, box.h]
    const { first, last, middle } = edgeLines(grid, canvas, key, cells)
    const near = nearest([{ at: middle, off: middle - (start + long / 2) }, ...first.map((at) => ({ at, off: at - start })), ...last.map((at) => ({ at, off: at - (start + long) }))], reach)
    if (!near) return by[key]
    caught.push({ along: key, at: near.at })
    return by[key] + near.off
  }
  return { by: { x: along('x'), y: along('y') }, caught }
}

/** A stretch whose moved edges catch on the columns, the rows, the margins and the paper's edge within `reach`. */
export function catchEdges(grid: PageGrid, canvas: { width: number; height: number }, box: Rect, handle: Handle, by: Point, reach: number): { by: Point; caught: Caught[] } {
  const caught: Caught[] = []
  const along = (key: 'x' | 'y') => {
    if (!handle[key]) return by[key]
    const { first, last } = edgeLines(grid, canvas, key, true)
    const [start, long] = key === 'x' ? [box.x, box.w] : [box.y, box.h]
    const edge = start + (handle[key] > 0 ? long : 0) + by[key]
    // A line the least frame does not reach is none.
    const lines = handle[key] > 0 ? last.filter((at) => at >= start + LEAST) : first.filter((at) => at <= start + long - LEAST)
    const near = nearest(lines.map((at) => ({ at, off: at - edge })), reach)
    if (!near) return by[key]
    caught.push({ along: key, at: near.at })
    return by[key] + near.off
  }
  return { by: { x: along('x'), y: along('y') }, caught }
}

/** The upright box of something turned by a right angle about a centre; undefined at any other angle, where its edges say nothing about how it looks to stand. */
export function uprightBox(rect: Rect, centre: Point, rotate: number): Rect | undefined {
  if (rotate % 90) return undefined
  const [a, b] = [rect, { x: rect.x + rect.w, y: rect.y + rect.h }].map((corner) => turnBack({ x: corner.x - centre.x, y: corner.y - centre.y }, -rotate))
  return { x: centre.x + Math.min(a.x, b.x), y: centre.y + Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
}

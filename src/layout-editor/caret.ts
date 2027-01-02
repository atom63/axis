import type { Align } from '../page/types'
import { advance, symbolContext, type TypeRun } from '../tools/layout/type/setter'

/*
 * Where a caret stands in words set on the page. The engine breaks the lines, sets the scripts apart and may turn the
 * words, so the places are read from the runs it has drawn, and never from a browser's own text.
 */

/** One text as it is drawn. A title whose characters are elements of their own has one each. */
export interface Piece {
  text: string
  runs: readonly TypeRun[]
  align: Align
  /** From one line to the next, px. */
  step: number
}

/** A place between two characters, page px before the element's turn. */
export interface Stop {
  piece: number
  /** Counted over all pieces. */
  line: number
  vertical: boolean
  size: number
  /** Along the line. */
  at: number
  /** The baseline, or the left edge of a column. */
  base: number
}

/** The characters between two stops, as they are marked. */
export interface Span {
  piece: number
  line: number
  box: { x: number; y: number; w: number; h: number }
}

/** How far a line of type reaches over and under its baseline, em. */
const OVER = 0.88
const UNDER = 0.12

interface Placed {
  line: number
  base: number
  size: number
  from: number
  to: number
}

const same = (a: string, b: string) => a === b || (!a.trim() && !b.trim())

/** The drawn characters of a piece by their place in its text; what the engine dropped has none. */
function placed({ text, runs }: Piece): { chars: { char: string; index: number }[]; places: (Placed | undefined)[]; lines: number } {
  let index = 0
  const chars = Array.from(text, (char) => {
    const own = { char, index }
    index += char.length
    return own
  })
  const places: (Placed | undefined)[] = chars.map(() => undefined)
  let next = 0
  let line = -1
  let base: number | undefined
  for (const run of runs) {
    const [across, start] = run.vertical ? [run.x, run.y] : [run.y, run.x]
    if (base === undefined || Math.abs(base - across) > 0.01) line += 1
    base = across
    const symbols = symbolContext(run)
    let drawn = ''
    let from = start
    for (const char of Array.from(run.text)) {
      drawn += char
      const to = start + advance({ ...run, text: drawn, symbols })
      const found = chars.findIndex((other, i) => i >= next && same(other.char, char))
      if (found >= 0) {
        places[found] = { line, base: across, size: run.size, from, to }
        next = found + 1
      }
      from = to
    }
  }
  return { chars, places, lines: line + 1 }
}

/** The stops of all pieces, one for every index of their joined text, and one after it. */
export function stopsOf(pieces: readonly Piece[]): Stop[] {
  const stops: Stop[] = []
  let lines = 0
  pieces.forEach((piece, at) => {
    const { chars, places, lines: own } = placed(piece)
    const first = places.find(Boolean)
    const vertical = !!piece.runs[0]?.vertical
    if (!first) {
      for (let i = 0; i < piece.text.length; i += 1) stops.push(stops.at(-1) ?? { piece: at, line: lines, vertical, size: 0, at: 0, base: 0 })
      return
    }
    const onLine = (line: number) => places.filter((place) => place?.line === line) as Placed[]
    /** Where a line without words begins. */
    const edge = () => {
      const row = onLine(own - 1)
      const [from, to] = [row[0].from, row[row.length - 1].to]
      return piece.align === 'start' ? from : piece.align === 'end' ? to : (from + to) / 2
    }
    let now: Placed = { ...first, to: first.from }
    let drawn = false
    chars.forEach(({ char }, i) => {
      const place = places[i]
      const stop = (at_: number, { line, base, size }: Placed): Stop => ({ piece: at, line: lines + line, vertical, size, at: at_, base })
      const here = place ? stop(place.from, place) : stop(now.to, now)
      for (let unit = 0; unit < char.length; unit += 1) stops.push(here)
      if (place) {
        now = place
        drawn = true
      } else if (char === '\n') {
        // The next line is there once something is written on it: until then it is where it will be.
        const after = places.slice(i + 1).find(Boolean)
        if (drawn && !after) now = { ...now, line: now.line + 1, base: now.base + (vertical ? -piece.step : piece.step), from: edge(), to: edge() }
      } else if (drawn && !places[i + 1]) now = { ...now, to: now.to + now.size * 0.25 }
    })
    lines += Math.max(own, now.line + 1)
    if (at === pieces.length - 1) stops.push({ piece: at, line: lines - Math.max(own, now.line + 1) + now.line, vertical, size: now.size, at: now.to, base: now.base })
  })
  return stops
}

/** The caret at a stop, and how far it reaches across its line. */
export function caretBox({ vertical, size, at, base }: Stop): { x1: number; y1: number; x2: number; y2: number } {
  return vertical ? { x1: base, y1: at, x2: base + size, y2: at } : { x1: at, y1: base - OVER * size, x2: at, y2: base + UNDER * size }
}

/** The boxes that mark the words from one index to another, one for each line. */
export function spansOf(pieces: readonly Piece[], from: number, to: number): Span[] {
  const spans: Span[] = []
  let before = 0
  let lines = 0
  pieces.forEach((piece, at) => {
    const { chars, places, lines: own } = placed(piece)
    const vertical = !!piece.runs[0]?.vertical
    for (let line = 0; line < own; line += 1) {
      const on = places.filter((place, i) => place?.line === line && before + chars[i].index >= from && before + chars[i].index < to) as Placed[]
      if (!on.length) continue
      const { base, size } = on[0]
      const [start, end] = [on[0].from, on[on.length - 1].to]
      spans.push({ piece: at, line: lines + line, box: vertical ? { x: base, y: start, w: size, h: end - start } : { x: start, y: base - OVER * size, w: end - start, h: (OVER + UNDER) * size } })
    }
    lines += own
    before += piece.text.length
  })
  return spans
}

/** How far a point is from a stop: across the lines first, so that a press beside a line means that line. */
function farFrom({ vertical, size, at, base }: Stop, { x, y }: { x: number; y: number }): number {
  const [along, across] = vertical ? [y, x] : [x, y]
  const [low, high] = vertical ? [base, base + size] : [base - OVER * size, base + UNDER * size]
  return Math.abs(along - at) + 4 * Math.max(0, low - across, across - high)
}

/** The index a press means; `points` is the press as each piece sees it. */
export function indexAt(stops: readonly Stop[], points: readonly { x: number; y: number }[]): number {
  let best = 0
  let least = Infinity
  stops.forEach((stop, index) => {
    const far = points[stop.piece] ? farFrom(stop, points[stop.piece]) : Infinity
    if (far < least) [best, least] = [index, far]
  })
  return best
}

/** The index a line up or down, as near along it as there is one; the ends of the words past the first and the last. */
export function lineFrom(stops: readonly Stop[], index: number, by: 1 | -1): number {
  const from = stops[index]
  const line = from.line + by
  const on = stops.flatMap((stop, at) => (stop.line === line ? [{ at, far: Math.abs(stop.at - from.at) }] : []))
  if (!on.length) return by < 0 ? 0 : stops.length - 1
  return on.reduce((a, b) => (b.far < a.far ? b : a)).at
}

/** The first or the last index of the line an index is on. */
export function lineEnd(stops: readonly Stop[], index: number, end: 'start' | 'end'): number {
  const { line } = stops[index]
  return end === 'start' ? stops.findIndex((stop) => stop.line === line) : stops.findLastIndex((stop) => stop.line === line)
}

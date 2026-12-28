import { createRng, type Rng } from '../../engine/rng'
import { parsePath, pathBounds, writePath } from '../../shape/path'
import { breakCell, longOf, setLine, type Voice } from '../data-chart/type'
import { missingIn, outlineOf, TypeDrawer } from '../layout/type/setter'
import { noteMissing } from '../missing'
import { gapsMet } from '../outlines'
import { moved } from '../pieces/bend'
import type { Box } from '../pieces/draw'

/*
 * One copy set again and again: every sheet has all of its words, each time in another arrangement. A sheet depends on
 * the ones before it only in that it is none of them, so the first ten of a hundred are the ten of a pile of ten.
 */

/** A text set once, at a size of 100: its outline from its own corner, the box it is placed by and the box of its ink. */
export interface Unit {
  id: string
  /** Drawn from shared characters, for a text that is on one sheet only; `d` is empty then. */
  uses?: string
  /** Of the title. */
  main: boolean
  d: string
  w: number
  h: number
  ink: Box
}

export interface Placed {
  unit: Unit
  x: number
  y: number
  /** The size of its type, a share of 100. */
  k: number
}

export interface Copy {
  title: string
  text: string
  facts: string
}

const COLUMNS = 6
const ROWS = 12
/** The small type and the room round it, shares of the page's short side. */
const SMALL = 0.026
const APART = 0.022
/** The most pieces that a title is parted into. */
const PIECES = 5
const LEADING = 1.38
/** How often a sheet is tried before its words are simply set under each other. */
const TRIES = 60
const HAN = /[\u3400-\u9fff\u3040-\u30ff]/

type Align = 'start' | 'end'

/** Sets every text once, whatever the number of sheets it is on. */
class Setter {
  readonly units = new Map<string, Unit>()
  readonly drawer = new TypeDrawer()
  /** Characters that no face has. */
  readonly missing = new Set<string>()
  private readonly known = new Map<string, string | number>()
  private readonly voice: Voice

  constructor(voice: Voice) {
    this.voice = voice
  }

  set(text: string, main: boolean, { down = false, align = 'start' as Align, once = false } = {}): Unit | undefined {
    const key = `${main ? 1 : 0}${down ? 1 : 0}${align}${text}`
    const known = this.units.get(key)
    if (known) return known
    const parts = text.split('\n').flatMap((line, i) => setLine(this.voice, { text: line, main, size: 100, down, whole: text }, 0, i * 100 * (main ? 1.08 : LEADING), align) ?? [])
    if (!parts.length) return undefined
    const [x, y] = [Math.min(...parts.map(({ box }) => box.x)), Math.min(...parts.map(({ box }) => box.y))]
    const runs = parts.flatMap((part) => part.runs.map((run) => ({ ...run, x: run.x - x, y: run.y - y })))
    runs.flatMap(missingIn).forEach((char) => this.missing.add(char))
    const outline = runs.flatMap((run) => parsePath(outlineOf(run)) ?? [])
    // Small type is never drawn at half this size, so a tenth is fine enough for it.
    const d = once ? '' : writePath(main ? outline : moved(outline, (point) => ({ x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 })))
    const ink = pathBounds([outline])
    if (!outline.length || !Number.isFinite(ink.w)) return undefined
    const unit = { id: `ev-${this.units.size}`, main, d, ...(once ? { uses: runs.flatMap((run) => this.drawer.glyphs(run).map(({ use }) => use)).join('') } : {}), w: Math.max(...parts.map(({ box }) => box.x + box.w)) - x, h: Math.max(...parts.map(({ box }) => box.y + box.h)) - y, ink }
    this.units.set(key, unit)
    return unit
  }

  /** How long a text is on one line, in sizes of its type. */
  long(text: string, main: boolean) {
    return this.remember(`long ${main} ${text}`, () => longOf(this.voice, text, main))
  }

  /** A text in about so many lines. */
  broken(text: string, main: boolean, lines: number) {
    return this.remember(`${lines} ${main} ${text}`, () => breakCell(this.voice, text, main, (this.long(text, main) / lines) * 1.02))
  }

  private remember<T extends string | number>(key: string, make: () => T): T {
    const known = this.known.get(key) ?? make()
    this.known.set(key, known)
    return known as T
  }
}

/** The pieces a title is set in: its words, or the characters of a short Chinese one. */
function piecesOf(title: string, setter: Setter): string[] {
  const words = title.trim().split(/\s+/).filter(Boolean)
  if (words.length > PIECES) return setter.broken(words.join(' '), true, PIECES - 1).split('\n')
  if (words.length > 1 || !HAN.test(title)) return words
  const chars = Array.from(words[0] ?? '')
  return chars.length <= 4 ? chars : setter.broken(words[0], true, Math.min(3, Math.ceil(chars.length / 3))).split('\n')
}

export const inkBox = ({ unit: { ink }, x, y, k }: Placed): Box => ({ x: x + ink.x * k, y: y + ink.y * k, w: ink.w * k, h: ink.h * k })
const meets = (a: Box, b: Box, gap: number) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap

/** The large type of one sheet, somewhere in the frame. */
function setTitle(rng: Rng, setter: Setter, title: string, pieces: string[], { x: left, y: top, w, h }: Box, less: number): Placed[] {
  const column = w / COLUMNS
  const form = rng.pick(['steps', 'steps', 'steps', 'steps', 'sizes', 'sizes', 'block', 'block', 'down'] as const)
  if (form === 'down') {
    // On its side the title is one column, or a column for each piece.
    const units = (rng.chance(0.5) ? [title.trim().replace(/\s+/g, ' ')] : pieces).flatMap((text) => setter.set(text, true, { down: true }) ?? [])
    const wide = units.reduce((sum, unit) => sum + unit.w * 1.25, 0)
    const k = Math.min((h * rng.pick([0.7, 0.85, 1]) * less) / Math.max(...units.map((unit) => unit.h)), (w * 0.72 * less) / wide)
    const free = w - wide * k
    let at = left + rng.pick([0, 0, free, Math.min(free, column * 2)])
    const foot = rng.chance(0.4)
    return units.map((unit) => {
      const placed = { unit, k, x: at, y: foot ? top + h - unit.h * k : top }
      at += unit.w * 1.25 * k
      return placed
    })
  }
  const texts = form === 'block' ? setter.broken(title.trim().replace(/\s+/g, ' '), true, rng.pick([1, 2, 2])).split('\n') : pieces
  const units = texts.flatMap((text) => setter.set(text, true) ?? [])
  if (!units.length) return []
  const share = rng.pick(form === 'block' ? [0.5, 0.7, 0.85, 1] : [0.45, 0.6, 0.75, 0.9]) * less
  const even = (w * share) / Math.max(...units.map((unit) => unit.w))
  // A short word as large as the page would outshout the ones that carry the title.
  const widest = Math.max(...units.map((unit) => unit.w))
  const large = rng.pick(units.flatMap((unit, i) => (unit.w > widest * 0.6 ? i : [])))
  const sizes = units.map((unit, i) => (form !== 'sizes' ? even : i === large ? (w * Math.max(share, 0.8 * less)) / unit.w : even * 0.5))
  const gap = (i: number) => (i ? Math.min(sizes[i], sizes[i - 1]) * 100 * 0.34 : 0)
  const all = units.reduce((sum, unit, i) => sum + unit.h * sizes[i] + gap(i), 0)
  // Never higher than leaves the small type a place.
  const fits = Math.min(1, (h * 0.8 * less) / all)
  const heights = units.map((unit, i) => unit.h * sizes[i] * fits)
  const free = h - heights.reduce((sum, own) => sum + own, 0)
  const packed = h - all * fits
  const down = rng.pick(['top', 'foot', 'middle', 'spread', 'spread', 'loose', 'loose'] as const)
  const cuts = units.map(() => rng.next()).sort((a, b) => a - b)
  const across = rng.pick(['start', 'end', 'stairs', 'free', 'free', 'free'] as const)
  const back = rng.chance(0.3)
  let y = top + (down === 'foot' ? packed : down === 'middle' ? packed / 2 : 0)
  return units.map((unit, i) => {
    const k = sizes[i] * fits
    const spare = w - unit.w * k
    const stair = units.length > 1 ? (back ? units.length - 1 - i : i) / (units.length - 1) : 0
    // On a column, or against the far edge.
    const steps = Array.from({ length: Math.floor(spare / column + 1e-6) + 1 }, (_, at) => at * column)
    const x = left + (across === 'start' ? 0 : across === 'end' ? spare : across === 'stairs' ? spare * stair : rng.pick([...steps, spare]))
    if (down === 'spread' && units.length > 1) y = top + heights.slice(0, i).reduce((sum, own) => sum + own, 0) + (free * i) / (units.length - 1)
    else if (down === 'loose') y = top + heights.slice(0, i).reduce((sum, own) => sum + own, 0) + free * cuts[i]
    else if (i) y += gap(i) * fits
    const placed = { unit, k, x, y }
    y += heights[i]
    return placed
  })
}

/** A place for a small text on the columns and rows, or in line with the title, that is clear of all that stands already. */
function findPlace(rng: Rng, unit: Unit, k: number, placed: Placed[], { x: left, y: top, w, h }: Box, page: Box, end: boolean, gap: number): Placed | undefined {
  const [wide, high] = [unit.w * k, unit.h * k]
  const taken = placed.map(inkBox)
  for (let i = 0; i < 40; i += 1) {
    const by = rng.chance(0.3) && placed.length ? rng.pick(placed) : undefined
    const line = left + (end ? rng.pick([4, 5, 6, 6, 6]) : rng.int(0, COLUMNS - 1)) * (w / COLUMNS)
    const x = by ? (end ? by.x + by.unit.w * by.k : by.x) : line
    const level = rng.chance(0.45) && placed.length ? rng.pick(placed) : undefined
    const row = rng.int(0, ROWS)
    const y = level ? (rng.chance(0.5) ? level.y : level.y + level.unit.h * level.k - high) : top + ((h - high) * row) / ROWS
    const at = { unit, k, x: end ? x - wide : x, y }
    const ink = inkBox(at)
    if (at.x < left - 0.01 || at.x + wide > left + w + 0.01 || at.y < top - 0.01 || at.y + high > top + h + 0.01 || ink.y + ink.h > page.y + page.h) continue
    if (!taken.some((box) => meets(box, ink, gap))) return at
  }
  return undefined
}

/** `#` in a text is the number of its sheet. */
const numbered = (text: string, number: number) => text.replace(/#/g, String(number))

function setSheet(rng: Rng, setter: Setter, copy: Copy, pieces: string[], number: number, frame: Box, page: Box, size: number): Placed[] {
  const short = Math.min(page.w, page.h)
  const text = copy.text.trim().replace(/\s*\n\s*/g, ' ')
  const facts = copy.facts.split('\n').map((line) => ({ once: line.includes('#'), block: numbered(line.trim(), number).replace(/\s*\/\s*/g, '\n') })).filter(({ block }) => block)
  for (let attempt = 0; attempt < TRIES; attempt += 1) {
    const less = size * 0.975 ** attempt
    const placed = setTitle(rng, setter, copy.title, pieces, frame, less)
    const inside = placed.map(inkBox).every((box) => box.x > page.x && box.y > page.y && box.x + box.w < page.x + page.w && box.y + box.h < page.y + page.h)
    const small = (short * SMALL * rng.pick([1, 1, 1.25]) * Math.max(0.7, less)) / 100
    const rows = Math.max(2, Math.ceil((setter.long(text, false) * small * 100) / frame.w))
    const blocks = [...(text ? [{ block: setter.broken(text, false, rows + rng.int(0, 4)), once: false }] : []), ...facts]
    const fits = inside && blocks.every(({ block, once }, i) => {
      // A paragraph with a ragged left edge is hard to read.
      const end = !(i === 0 && text) && rng.chance(0.4)
      const unit = setter.set(block, false, { align: end ? 'end' : 'start', once })
      if (!unit) return true
      const k = i === 0 && text && rng.chance(0.3) ? small * 1.35 : small
      const found = findPlace(rng, unit, k, placed, frame, page, end, short * APART)
      if (found) placed.push(found)
      return found
    })
    if (fits) return placed
  }
  // Too many words for any arrangement: one under the other, as large as they all fit.
  const units = [...pieces.flatMap((piece) => setter.set(piece, true) ?? []), ...[...(text ? [setter.broken(text, false, 6)] : []), ...facts.map(({ block }) => block)].flatMap((block) => setter.set(block, false) ?? [])]
  const k = Math.min(frame.h / units.reduce((sum, unit) => sum + unit.h + 60, 0), frame.w / Math.max(...units.map((unit) => unit.w)))
  let y = frame.y
  return units.map((unit) => {
    const placed = { unit, k, x: frame.x, y }
    y += (unit.h + 60) * k
    return placed
  })
}

/** What two sheets have in common that look alike: where the large type stands and how large it is. */
const looks = (sheet: Placed[], page: Box) =>
  sheet.filter(({ unit }) => unit.main).map(({ unit, x, y, k }) => [x / page.w, y / page.h, (unit.w * k) / page.w].map((value) => Math.round(value * 12)).join()).join(' ')

export interface Pile {
  sheets: Placed[][]
  units: Unit[]
  /** The outlines of the shared characters. */
  defs: string
}

const kept = new Map<string, { setter: Setter; pieces: string[]; sheets: Placed[][]; seen: Set<string> }>()

/** The first `count` sheets of a pile. They are kept, for a film of the pile asks for the same ones in every frame. */
export function pileOf(voice: Voice, copy: Copy, seed: number, count: number, page: Box, margins: number[]): Pile {
  const key = JSON.stringify([voice, copy, seed, page, margins])
  let pile = kept.get(key)
  const gaps = gapsMet()
  if (!pile) {
    const setter = new Setter(voice)
    pile = { setter, pieces: piecesOf(copy.title, setter), sheets: [], seen: new Set() }
    if (kept.size > 7) kept.delete(kept.keys().next().value!)
    kept.set(key, pile)
  }
  const { setter, pieces, sheets, seen } = pile
  while (sheets.length < count) {
    const number = sheets.length + 1
    const rng = createRng(seed * 7919 + number * 104729)
    const margin = rng.pick(margins)
    const frame = { x: page.x + margin, y: page.y + margin, w: page.w - margin * 2, h: page.h - margin * 2 }
    let sheet: Placed[] = []
    // A short title has few places at one size, so after some tries it is set smaller.
    for (let i = 0; i < 40; i += 1) {
      sheet = setSheet(rng, setter, copy, pieces, number, frame, page, 0.97 ** Math.max(0, i - 8))
      const look = looks(sheet, page)
      if (seen.has(look)) continue
      seen.add(look)
      break
    }
    sheets.push(sheet)
  }
  // Named every time, for a kept pile is not set again.
  setter.missing.forEach(noteMissing)
  // A character still on its way is a gap in this pile, so the next one is set anew.
  if (gapsMet() !== gaps || !setter.units.size) kept.delete(key)
  const shown = sheets.slice(0, count)
  return { sheets: shown, units: [...new Set(shown.flat().map(({ unit }) => unit))], defs: setter.drawer.defsSvg() }
}

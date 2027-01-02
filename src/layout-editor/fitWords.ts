import { frameRect, type PageGrid, type Rect } from '../page/grid'
import { setText, type SetText } from '../page/text'
import { TEXT_RANGES } from '../page/resolve'
import type { Align, Frame, ResolvedPage, ResolvedText } from '../page/types'
import type { Layer } from '../page/render'
import { getFace, type FaceName } from '../tools/layout/face'
import { isCjk } from '../tools/layout/typeset'
import { familyOf } from './families'
import { onGrid } from './frames'

/*
 * Words typed over others keep the place these had. The frame grows across the lines as far as there is room; where
 * there is none the type gets smaller. All of it is worked out from the words as they stood before the typing, so that
 * taking the new ones out again brings the size back.
 */

/** A text as it stood before a hand typed in it, and what stands around it. */
export interface Standing {
  text: ResolvedText
  frame?: Frame
  align: Align
  anchor: Align
  /** Degrees about the frame's centre. */
  rotate: number
  grid: PageGrid
  /** The boxes of what else is on the page, as turned as it is. */
  others: Rect[]
}

/** One try is this much smaller than the one before; between the last two the size is found more closely. */
const STEP = 0.95
const CLOSER = 4
/** Words in a frame that runs off the page are one line; smaller than this share of their size they break into several instead. */
const LINE_LEAST = 0.4
const LEAST = 0.15
/** Chinese stands taller and wider in its line than Latin: in another face, words may pass where the others ended by this share of their size. */
const OTHER_FACE = 0.12
/** Rounding, px. */
const SLACK = 1

/** How far two boxes lie over each other, px. */
const deep = (a: Rect, b: Rect) => Math.max(0, Math.min(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)))
/** Words that lie over their neighbour by less than this share of either's shorter side only touch it, as tight lines do: they go no deeper. Deeper, they were put over it. */
const TOUCHES = 0.25
const around = (a: Rect, b: Rect): Rect => {
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)]
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }
}
const shared = (a: Rect, b: Rect): Rect => {
  const [x, y] = [Math.max(a.x, b.x), Math.max(a.y, b.y)]
  return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y }
}
/** The upright box round one that is turned about the middle of its frame. */
function turned(box: Rect, frame: Rect, rotate: number): Rect {
  const [cos, sin] = [Math.cos((rotate * Math.PI) / 180), Math.sin((rotate * Math.PI) / 180)]
  const [cx, cy] = [frame.x + frame.w / 2, frame.y + frame.h / 2]
  const [dx, dy] = [box.x + box.w / 2 - cx, box.y + box.h / 2 - cy]
  const [w, h] = [box.w * Math.abs(cos) + box.h * Math.abs(sin), box.w * Math.abs(sin) + box.h * Math.abs(cos)]
  return { x: cx + dx * cos - dy * sin - w / 2, y: cy + dx * sin + dy * cos - h / 2, w, h }
}
const within = (a: Rect, b: Rect, by = SLACK) => a.x >= b.x - by && a.y >= b.y - by && a.x + a.w <= b.x + b.w + by && a.y + a.h <= b.y + b.h + by

/** The frame `by` px longer across the lines, on the side the words do not stand against. */
function grown(grid: PageGrid, frame: Frame, by: number, vertical: boolean, anchor: Align): Frame {
  // Columns of vertical text run from right to left, so they grow to the left.
  const back = vertical ? anchor !== 'end' : anchor === 'end'
  if (!onGrid(frame)) {
    const more = Math.ceil(by)
    const before = anchor === 'center' ? Math.round(more / 2) : back ? more : 0
    return vertical ? { ...frame, x: frame.x - before, w: frame.w + more } : { ...frame, y: frame.y - before, h: frame.h + more }
  }
  const [span, size, count] = vertical ? [frame.columns, grid.cell.w, grid.columns] : [frame.rows, grid.cell.h, grid.rows]
  const more = Math.ceil((by - SLACK) / (size + grid.gutter))
  const [before, after] = anchor === 'center' ? [Math.ceil(more / 2), Math.ceil(more / 2)] : back ? [more, 0] : [0, more]
  const next: [number, number] = [Math.max(1, span[0] - before), Math.min(count, span[1] + after)]
  return vertical ? { ...frame, columns: next } : { ...frame, rows: next }
}

/** The part of a frame that is on the page, the words in it standing as they did. */
function onPage(rect: Rect, room: Rect, [along, down]: [Align, Align]): Frame {
  const cut = (from: number, size: number, start: number, end: number, stands: Align): [number, number] => {
    if (stands === 'center') {
      const middle = from + size / 2
      const half = Math.min(size / 2, middle - start, end - middle)
      return [middle - half, 2 * half]
    }
    const [a, b] = [Math.max(from, stands === 'start' ? Math.min(from, end) : start), Math.min(from + size, end)]
    return [a, b - a]
  }
  const [x, w] = cut(rect.x, rect.w, room.x, room.x + room.w, along)
  const [y, h] = cut(rect.y, rect.h, room.y, room.y + room.h, down)
  return { x: Math.round(x), y: Math.round(y), w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) }
}

/** The size and the frame that `words` take in the place of the ones before. */
export function fitWords({ text, frame, align, anchor, rotate, grid, others }: Standing, words: string, face = text.face): { size: number; frame?: Frame } {
  const kept = { size: text.size, frame }
  if (!getFace(text.face) || !getFace(face) || !words.trim()) return kept
  const set = (size: number, value: string, at: Frame | undefined): SetText => setText({ ...text, face: value === words ? face : text.face, text: value, size }, at ? frameRect(grid, at) : grid.area, align, anchor)
  const before = set(text.size, text.text, frame)
  // Words may have stood past the margin, over a picture or out of their frame: that was meant, and they may again.
  const rect = frame ? frameRect(grid, frame) : grid.area
  const stands = (box: Rect) => (rotate ? turned(box, rect, rotate) : box)
  const stood = stands(before.box)
  // Words on a card stay on it.
  const room = others.filter((box) => within(stood, box)).reduce(shared, around(grid.area, stood))
  const stops = others.flatMap((box) => {
    const over = deep(box, stood)
    return within(stood, box) || over > TOUCHES * Math.min(box.w, box.h, stood.w, stood.h) ? [] : [{ box, over }]
  })
  const across = text.vertical ? 'w' : 'h'

  function tried(wanted: number, from: Frame | undefined): { size: number; frame?: Frame; fits: boolean } {
    // Tried as it is kept: a tenth of a px less can break the lines elsewhere.
    const size = wanted === text.size ? wanted : Math.max(TEXT_RANGES.size[0], Math.floor(wanted * 10) / 10)
    let at = from
    let now = set(size, words, at)
    const past = now.over[across] - before.over[across]
    // Turned about its middle, a frame that grew would carry the words off.
    if (at && !rotate && past > SLACK) {
      at = grown(grid, at, past, text.vertical, anchor)
      now = set(size, words, at)
    }
    const slack = face === text.face ? SLACK : OTHER_FACE * size
    const fits = now.over.w <= before.over.w + slack && now.over.h <= before.over.h + slack && (!now.cut.length || before.cut.length > 0) && within(stands(now.box), room, slack) && !stops.some(({ box, over }) => deep(box, stands(now.box)) > over + slack)
    return { size, frame: at, fits }
  }
  /** The largest size that fits, down to a share of the one before; the smallest when none does. */
  function largest(from: Frame | undefined, least: number) {
    let large = text.size
    let now = tried(large, from)
    const smallest = Math.max(TEXT_RANGES.size[0], least * text.size)
    // By the size asked for: the one tried is rounded, and may never come down to the smallest.
    for (let wanted = text.size; !now.fits && wanted > smallest; ) {
      large = now.size
      wanted = Math.max(smallest, wanted * STEP)
      now = tried(wanted, from)
    }
    for (let i = 0; now.fits && large > now.size && i < CLOSER; i += 1) {
      const between = tried((large + now.size) / 2, from)
      if (between.fits) now = between
      else large = between.size
    }
    return now
  }

  const loose = !!frame && !rotate && !within(rect, around(grid.area, stood))
  const line = largest(frame, loose ? LINE_LEAST : LEAST)
  const best = line.fits || !loose ? line : largest(onPage(rect, room, text.vertical ? [anchor === 'center' ? 'center' : anchor === 'start' ? 'end' : 'start', align] : [align, anchor]), LEAST)
  // Its handles are then round the words, and not round all the page under them.
  if (best !== line && best.frame && !onGrid(best.frame) && !text.vertical && anchor === 'start') {
    const { box } = set(best.size, words, best.frame)
    best.frame = { ...best.frame, h: Math.ceil(box.y + box.h - best.frame.y) }
  }
  return { size: best.size, frame: best.frame }
}

/** The face that `words` take in a text: its own, or where that has no Chinese, the face of the page's Chinese nearest in size. */
export function faceFor(page: Pick<ResolvedPage, 'elements'>, { face, size }: ResolvedText, words: string): FaceName {
  const chinese = (value: string) => Array.from(value).some(isCjk)
  if (!chinese(words) || familyOf(face).family.han) return face
  const far = (other: number) => Math.abs(Math.log(other / size))
  const others = page.elements.flatMap((element) => (element.kind === 'text' && familyOf(element.text.face).family.han && chinese(element.text.text) ? [element.text] : []))
  return others.sort((a, b) => far(a.size) - far(b.size))[0]?.face ?? 'hanSans'
}

/** What stands around a text, for `fitWords`; undefined when it is not on the page. */
export function standingOf({ elements, overrides, grid }: ResolvedPage, layers: Layer[], id: string): Standing | undefined {
  const element = elements.find((item) => item.id === id)
  if (element?.kind !== 'text') return undefined
  const { text, align, anchor } = element
  const own = overrides[id]
  return { text, frame: own?.frame ?? element.frame, align, anchor, rotate: own?.rotate ?? 0, grid, others: layers.flatMap((layer) => (layer.id === id || layer.opacity === 0 ? [] : [layer.rotate ? turned(layer.box, layer.frame, layer.rotate) : layer.box])) }
}

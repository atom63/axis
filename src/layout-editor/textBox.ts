import type { Rect } from '../page/grid'
import { setText } from '../page/text'
import type { Align, ResolvedText } from '../page/types'
import { getFace } from '../tools/layout/face'
import type { Handle, Point } from './frames'
import { turnBack } from './frames'

/*
 * A text off the grid is held by its words. Its frame may be far larger than they are, or run off the page; the box
 * here is the least frame in which they stand just as they do. A corner of it makes the type larger or smaller, a side
 * changes how long the lines are.
 */

/** A text and how it stands in its frame. */
export interface Words {
  text: ResolvedText
  align: Align
  anchor: Align
}

/** A frame this many times the area of its words says nothing about where they are. */
const LOOSE = 3
/** What a frame may be wider than the ink so that a line still fits it, em; and how far words may stand from where they were, px. */
const ROOMS = [0, 0.05, 0.1, 0.2, 0.4, 0.8]
const STILL = 0.6
const NEAREST = [0, -1, 1, -2, 2, 3, 4, 6, 8]
const SHARE: Record<Align, number> = { start: 0, center: 0.5, end: 1 }

const centreOf = ({ x, y, w, h }: Rect): Point => ({ x: x + w / 2, y: y + h / 2 })
const moved = (rect: Rect, by: Point): Rect => ({ ...rect, x: rect.x + by.x, y: rect.y + by.y })

/** How far the lines reach across from the first one's edge to the last one's, px: what the frame has to be there. */
function depthOf({ text, align }: Words, frame: Rect): number {
  const [first, last] = (['start', 'end'] as const).map((anchor) => setText(text, frame, align, anchor).runs[0])
  if (!first) return 0
  return text.vertical ? frame.w - (first.x - last.x) : frame.h - (last.y - first.y)
}

/** `frame` with these measures, the words in it at the same edge or middle. */
function resized(frame: Rect, w: number, h: number, { text: { vertical }, align, anchor }: Words): Rect {
  // Columns of vertical text run from right to left: they start at the right edge.
  const [along, down] = vertical ? [1 - SHARE[anchor], SHARE[align]] : [SHARE[align], SHARE[anchor]]
  return { x: frame.x + (frame.w - w) * along, y: frame.y + (frame.h - h) * down, w, h }
}

/** Whether a text's frame is no mark of where its words are: far larger than they are. */
export const isLoose = (frame: Rect, ink: Rect) => frame.w * frame.h > LOOSE * ink.w * ink.h

/** The least frame in which the words stand as they do in this one, turned by `rotate` about its middle; undefined when there is none. */
export function wordsBox(set: Words, frame: Rect, rotate: number): Rect | undefined {
  const { text, align, anchor } = set
  if (!getFace(text.face) || !text.text.trim()) return undefined
  const now = setText(text, frame, align, anchor)
  const across = Math.ceil(depthOf(set, frame))
  const [ink, full] = text.vertical ? [now.box.h, frame.h] : [now.box.w, frame.w]
  // Lines are broken for the length they have, so some words only break the same way in all of it.
  for (const along of [...ROOMS.map((room) => Math.ceil(ink + room * text.size)), full]) {
    const box = resized(frame, text.vertical ? across : along, text.vertical ? along : across, set)
    const { runs } = setText(text, box, align, anchor)
    const same = runs.length === now.runs.length && runs.every((run, i) => run.text === now.runs[i].text && Math.abs(run.x - now.runs[i].x) <= STILL && Math.abs(run.y - now.runs[i].y) <= STILL)
    if (!same) continue
    // Turned about its own middle, and no longer about the old frame's, it has to stand where the turn had put it.
    const [from, at] = [centreOf(frame), centreOf(box)]
    const arm = turnBack({ x: at.x - from.x, y: at.y - from.y }, -rotate)
    return moved(box, { x: from.x + arm.x - at.x, y: from.y + arm.y - at.y })
  }
  return undefined
}

/** A box changed to these measures while the edge across from `handle` stays where it is on the page. */
function pulled(box: Rect, handle: Handle, w: number, h: number, rotate: number): Rect {
  const centre = centreOf(box)
  const arm = turnBack({ x: (handle.x * (w - box.w)) / 2, y: (handle.y * (h - box.h)) / 2 }, -rotate)
  return { x: centre.x + arm.x - w / 2, y: centre.y + arm.y - h / 2, w, h }
}

/** A box as a file keeps it: moved later, it goes by whole px and must not lose any of its length then. */
const kept = ({ x, y, w, h }: Rect): Rect => ({ x: Math.round(x), y: Math.round(y), w, h })

/** A corner pulled by `by`, seen along the box's own axes: the type and its box grow alike, and the lines break where they did. */
export function scaleText({ text, align, anchor }: Words, box: Rect, handle: Handle, by: Point, rotate: number, [least, most]: readonly [number, number]): { frame: Rect; size: number } {
  const { size, vertical } = text
  const reach = (by.x * handle.x * box.w + by.y * handle.y * box.h) / (box.w ** 2 + box.h ** 2)
  const wanted = Math.min(most, Math.max(least, Math.floor(size * (1 + reach) * 10) / 10))
  const linesIn = (at: number, frame: Rect) => setText({ ...text, size: at }, frame, align, anchor).runs.map((run) => run.text).join('\n')
  const lines = linesIn(size, box)
  const framed = (at: number, more: number) => {
    const grown = (value: number) => Math.ceil((value * at) / size + 0.1)
    return kept(pulled(box, handle, grown(box.w) + (vertical ? 0 : more), grown(box.h) + (vertical ? more : 0), rotate))
  }
  // Whole px are a little more or less than the type grew by, and a pixel can move a break: the nearest that keeps them all.
  for (const less of [0, 0.1, 0.2, 0.3]) {
    const next = Math.max(least, Math.round((wanted - less) * 10) / 10)
    for (const more of NEAREST) {
      const frame = framed(next, more)
      if (linesIn(next, frame) === lines) return { frame, size: next }
    }
  }
  return { frame: framed(wanted, 0), size: wanted }
}

/** A side pulled by `by`: the lines are that much longer, and the box is as deep as they then are. */
export function widenText(set: Words, box: Rect, handle: Handle, by: Point, rotate: number): Rect {
  const { text } = set
  // One character wide, unless it is narrower already.
  const length = (now: number, more: number) => Math.round(Math.max(Math.min(text.size, now), now + more))
  const long = text.vertical ? { ...box, h: length(box.h, by.y * handle.y) } : { ...box, w: length(box.w, by.x * handle.x) }
  const depth = Math.ceil(depthOf(set, long))
  const wide = pulled(box, handle, text.vertical ? box.w : long.w, text.vertical ? long.h : box.h, rotate)
  const [from, deep] = [centreOf(wide), resized(wide, text.vertical ? depth : wide.w, text.vertical ? wide.h : depth, set)]
  const at = centreOf(deep)
  const arm = turnBack({ x: at.x - from.x, y: at.y - from.y }, -rotate)
  return kept(moved(deep, { x: from.x + arm.x - at.x, y: from.y + arm.y - at.y }))
}

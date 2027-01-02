import { isPageId, keptPage } from '../lib/keptPages'
import { PRESSINGS, type Pressing } from './renderer'
import { FRAMES, LIGHTS, VIEWS, type FrameId, type LightId, type View } from './scenes'

export const GROUNDS = ['auto', 'color', 'deep', 'paper', 'night'] as const
export type SheetGround = (typeof GROUNDS)[number]

/** The sides that are not the cover. Each can be a page of its own; until then it is made from the cover. */
export const OTHER_SIDES = ['back', 'a', 'b'] as const
export type OtherSide = (typeof OTHER_SIDES)[number]

/** How a page is shown as a record. */
export interface RecordLook extends Partial<Record<OtherSide, string>> {
  pressing: Pressing
  /** `#rrggbb`; absent = the cover's strongest. */
  color?: string
  light: LightId
  ground: SheetGround
  view: View
  frame: FrameId
  /** A cover that is no square: cut to one, or whole on a ground of its own colour. */
  fill?: boolean
}

export const START: RecordLook = { pressing: 'clear', light: 'window', ground: 'auto', view: 'angle', frame: '4:5' }

const KEY = 'axis-studio:record:'

const among = <T extends string>(list: readonly T[], value: unknown, other: T) => (list.includes(value as T) ? (value as T) : other)

/** Anything as a look: what it does not say, or says wrong, is as at the start. */
export function readLook(raw: unknown): RecordLook {
  const given = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const look: RecordLook = {
    pressing: among(PRESSINGS, given.pressing, START.pressing),
    light: among(LIGHTS, given.light, START.light),
    ground: among(GROUNDS, given.ground, START.ground),
    view: among(VIEWS, given.view, START.view),
    frame: among(FRAMES, given.frame, START.frame),
  }
  if (typeof given.color === 'string' && /^#[0-9a-f]{6}$/.test(given.color)) look.color = given.color
  if (given.fill === true) look.fill = true
  for (const side of OTHER_SIDES) if (isPageId(given[side])) look[side] = given[side]
  return look
}

/** The look kept for a page in this browser. */
export function keptLook(page: string): RecordLook {
  try {
    return readLook(JSON.parse(window.localStorage.getItem(KEY + page) ?? 'null'))
  } catch {
    return readLook(undefined)
  }
}

export function keepLook(page: string, look: RecordLook) {
  try {
    window.localStorage.setItem(KEY + page, JSON.stringify(look))
  } catch {
    // No room: it starts afresh next time.
  }
}

/** The cover a page was made from as a side of its record. */
const SIDE = 'axis-studio:record-side:'

export function keepSideOf(page: string, cover: string) {
  try {
    window.localStorage.setItem(SIDE + page, cover)
  } catch {
    // Then the page is shown as a record of its own.
  }
}

/** The page whose record this one is seen on: the cover it was made from while it still is a side of it, else itself. */
export function recordOf(page: string): string {
  try {
    const cover = window.localStorage.getItem(SIDE + page)
    if (cover && keptPage(cover) && OTHER_SIDES.some((side) => keptLook(cover)[side] === page)) return cover
  } catch {
    // Without storage no record is kept.
  }
  return page
}

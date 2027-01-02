import { isPageId, keptPage } from '../lib/keptPages'
import type { Choices, MockupKind } from './kind'
import { mockupKind, MOCKUPS } from './kinds'
import { FRAMES, GROUNDS, LIGHTS, type FrameId, type LightId, type SheetGround } from './scene'

/** How a page is shown as one kind of mockup. */
export interface MockupLook {
  choices: Choices
  /** The pages on the sides that are not the cover; a side that is not here is made from it. */
  sides: Readonly<Record<string, string>>
  /** `#rrggbb`; absent = the cover's strongest. */
  color?: string
  light: LightId
  ground: SheetGround
  view: string
  frame: FrameId
  /** Where its slider stands, for a kind whose measure that is. */
  amount?: number
  /** A cover of another shape than the kind's: cut to it, or whole on a ground of its own colour. */
  fill?: boolean
}

export const startLook = ({ start }: MockupKind): MockupLook => ({ ...start, sides: {}, frame: '4:5' })

/** The first mockup there was keeps the key it had. */
const KEY = (kind: string) => (kind === 'record' ? 'axis-studio:record:' : `axis-studio:mockup:${kind}:`)
const LAST = 'axis-studio:mockup-kind:'
/** The cover a page was made from as a side of its mockup. */
const SIDE = 'axis-studio:record-side:'

const among = <T extends string>(list: readonly T[], value: unknown, other: T) => (list.includes(value as T) ? (value as T) : other)
const fields = (raw: unknown) => (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>

/** Anything as a look: what it does not say, or says wrong, is as at the start. */
export function readLook(kind: MockupKind, raw: unknown): MockupLook {
  const given = fields(raw)
  const start = startLook(kind)
  // A record was kept flat before there were other kinds.
  const [choices, sides] = [fields(given.choices ?? given), fields(given.sides ?? given)]
  const look: MockupLook = {
    choices: Object.fromEntries(kind.choices.map(({ id, values }) => [id, among(values, choices[id], start.choices[id])])),
    sides: Object.fromEntries(kind.sides.slice(1).flatMap(({ id }) => (isPageId(sides[id]) ? [[id, sides[id]]] : []))),
    light: among(LIGHTS, given.light, start.light),
    ground: among(GROUNDS, given.ground, start.ground),
    view: among(Object.keys(kind.views), given.view, start.view),
    frame: among(FRAMES, given.frame, start.frame),
  }
  if (typeof given.color === 'string' && /^#[0-9a-f]{6}$/.test(given.color)) look.color = given.color
  if (given.fill === true) look.fill = true
  const { own, min, max } = kind.slider
  if (own && typeof given.amount === 'number' && given.amount >= min && given.amount <= max) look.amount = given.amount
  return look
}

const read = (key: string) => {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // No room: it starts afresh next time.
  }
}

/** The look kept for a page in this browser. */
export function keptLook(kind: MockupKind, page: string): MockupLook {
  try {
    return readLook(kind, JSON.parse(read(KEY(kind.id) + page) ?? 'null'))
  } catch {
    return startLook(kind)
  }
}

export const keepLook = (kind: MockupKind, page: string, look: MockupLook) => write(KEY(kind.id) + page, JSON.stringify(look))

export const keepSideOf = (page: string, cover: string) => write(SIDE + page, cover)

/** The page whose mockup this one is seen on: the cover it was made from while it still is a side of it, else itself. */
export function coverOf(page: string): string {
  const cover = read(SIDE + page)
  return cover && keptPage(cover) && MOCKUPS.some((kind) => Object.values(keptLook(kind, cover).sides).includes(page)) ? cover : page
}

export const keepKind = (page: string, kind: string) => write(LAST + page, kind)

/** The kind a page was last shown as, a record if it was one before there were others; else a square is a record, and any other shape a poster. */
export function kindOf(page: string): MockupKind {
  const record = read(KEY('record') + page) !== null || (keptPage(page)?.page as { canvas?: string } | undefined)?.canvas === '1:1'
  return mockupKind(read(LAST + page)) ?? MOCKUPS.find(({ id }) => id === (record ? 'record' : 'poster'))!
}


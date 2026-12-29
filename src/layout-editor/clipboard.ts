import { isRecord } from '../config/resolve'
import type { PageGrid } from '../page/grid'
import { elementOf } from '../page/motion'
import type { AxisPage, Frame, Override, PageTimeline, SheetPage } from '../page/types'
import { addElement, freeId, isSheet, patchOverride, setFrame, without, type PageElement } from './document'
import { besideFrame, fitFrame } from './frames'
import { freeSheet } from './sheets'

/* An element on the system's clipboard, under a type of its own, so that nothing else takes it for text. */

const TYPE = 'application/x-axis-element'

/** An element with all that is its own, so that it can be cut out of its page and put back, or in another. */
interface Copied {
  element: PageElement
  override?: Override
  /** Where it stands when nobody has framed it. */
  stands?: Frame
  /** The timeline of its page, with its own tracks alone. */
  timeline?: PageTimeline
  /** The sheet it lays down. */
  sheet?: SheetPage
}

export function copyElement(transfer: DataTransfer, page: AxisPage, id: string, stands?: Frame): boolean {
  const element = page.elements.find((item) => item.id === id)
  if (!element) return false
  const tracks = page.timeline?.tracks.filter(({ target }) => elementOf(target) === id)
  const copied: Copied = { element, override: page.overrides?.[id], stands, timeline: tracks?.length ? { ...page.timeline!, tracks } : undefined, sheet: isSheet(element) ? page.sheets?.[element.sheet] : undefined }
  transfer.setData(TYPE, JSON.stringify(copied))
  return true
}

function read(transfer: DataTransfer): Copied | undefined {
  try {
    const copied: unknown = JSON.parse(transfer.getData(TYPE))
    return isRecord(copied) && isRecord(copied.element) && typeof copied.element.id === 'string' ? (copied as unknown as Copied) : undefined
  } catch {
    return undefined
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const frameOf = (page: AxisPage, { id, frame }: PageElement) => page.overrides?.[id]?.frame ?? frame

/** The page with an element a step off every other that stands in the same frame: a copy is seen to be one. `frame` is where it and its original stand when nobody has framed them. */
export function setBeside(page: AxisPage, grid: PageGrid, id: string, frame?: Frame): AxisPage {
  const element = page.elements.find((item) => item.id === id)
  const own = element && (frameOf(page, element) ?? frame)
  if (!own) return page
  let at = fitFrame(grid, own)
  const taken = page.elements.filter((item) => item.id !== id).map((item) => frameOf(page, item) ?? frame)
  // Back and forth between the grid's last two steps there may be no free place.
  for (let i = 0; i < taken.length && taken.some((other) => same(other, at)); i += 1) at = besideFrame(grid, at)
  return same(at, own) ? page : setFrame(page, id, at)
}

/** The page with what was copied in front of everything, and its id; undefined when the clipboard holds no element that can be there. A sheet holds none of its own. */
export function pasteElement(transfer: DataTransfer, page: AxisPage, grid: PageGrid, takesSheets: boolean): { page: AxisPage; id: string } | undefined {
  const copied = read(transfer)
  if (!copied) return undefined
  const { override, stands, timeline, sheet } = copied
  const id = freeId(page, copied.element.id)
  // It goes on the side that is in view.
  let element = without({ ...copied.element, id, side: undefined }) as PageElement
  let next = page
  if (isSheet(element)) {
    if (!sheet || !takesSheets) return undefined
    // The same sheet lies twice; another of its name keeps its own.
    if (!same(page.sheets?.[element.sheet], sheet)) {
      if (page.sheets?.[element.sheet]) element = { ...element, sheet: freeSheet(page) }
      next = { ...page, sheets: { ...page.sheets, [element.sheet]: sheet } }
    }
  }
  next = addElement(next, element)
  if (timeline) {
    const tracks = timeline.tracks.map((track) => ({ ...track, target: id + track.target.slice(copied.element.id.length) }))
    next = { ...next, timeline: next.timeline ? { ...next.timeline, tracks: [...next.timeline.tracks, ...tracks] } : { ...timeline, tracks } }
  }
  if (override) next = patchOverride(next, id, { ...override, locked: undefined })
  return { page: setBeside(next, grid, id, stands), id }
}

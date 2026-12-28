import { isRecord } from '../config/resolve'
import type { AxisPage, PageVersion, PageVersions } from './types'

/*
 * The versions of a page. They are kept in the page itself: the page is the one that is open, the others stand in
 * `versions`. So a change to any of them is a change to the page, which is undone, saved and copied as one.
 */

/** The versions a page file carries, when they have their form; whether each can be drawn is not asked here. */
export function readVersions(raw: unknown): PageVersions | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.others) || !raw.others.every((other) => isRecord(other) && Array.isArray(other.elements) && other.elements.every(isRecord))) return undefined
  return Number.isInteger(raw.at) && (raw.at as number) >= 0 && (raw.at as number) <= raw.others.length ? (raw as unknown as PageVersions) : undefined
}

function alone(page: AxisPage): PageVersion {
  const own = { ...page }
  delete own.versions
  delete own.photos
  return own
}

/** Every version of a page in its order, the open one among them, and the place of that one. */
export function allVersions(page: AxisPage): { list: PageVersion[]; at: number } {
  const { at, others } = readVersions(page.versions) ?? { at: 0, others: [] }
  return { list: others.toSpliced(at, 0, alone(page)), at }
}

/** `page` with these versions in place of its own, the one at `at` open. Its photos stay. */
export function withVersions({ photos }: AxisPage, list: PageVersion[], at: number): AxisPage {
  return { ...list[at], ...(list.length > 1 ? { versions: { at, others: list.toSpliced(at, 1) } } : {}), ...(photos ? { photos } : {}) }
}

/** `made`, what the open version of `page` was turned into elsewhere, with the other versions of `page` beside it. */
export const besideOthers = ({ versions }: AxisPage, made: AxisPage): AxisPage => (versions === made.versions ? made : { ...made, versions })

export const openVersion = (page: AxisPage, at: number): AxisPage => (at === allVersions(page).at ? page : withVersions(page, allVersions(page).list, at))

/** The page without one of its versions. After the open one, the one before it is open. */
export function removeVersion(page: AxisPage, gone: number): AxisPage {
  const { list, at } = allVersions(page)
  return list.length < 2 ? page : withVersions(page, list.toSpliced(gone, 1), gone < at || at === list.length - 1 ? Math.max(0, at - 1) : at)
}

/** JSON that is the same for two values that say the same, whatever the order of their fields. */
export const sameText = (value: unknown): string => JSON.stringify(value, (_, field) => (isRecord(field) ? Object.fromEntries(Object.entries(field).sort(([a], [b]) => (a < b ? -1 : 1))) : field)) ?? ''

/** Adds a version at the end and opens it; one that is there already is opened instead. */
export function addVersion(page: AxisPage, version: PageVersion): AxisPage {
  const { list } = allVersions(page)
  const text = sameText(version)
  const there = list.findIndex((one) => sameText(one) === text)
  return there >= 0 ? openVersion(page, there) : withVersions(page, [...list, version], list.length)
}

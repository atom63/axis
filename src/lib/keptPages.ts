/**
 * The layout editor's pages, kept in this browser: one record a page, so two tabs on two pages never
 * write over each other. Only the storage is here; what a page holds is read in `layout-editor/storage.ts`.
 */

const PAGE = 'axis-studio:page:'
const PICTURE = 'axis-studio:page-picture:'
/** When the page a picture was drawn from had last changed. */
const DRAWN_FROM = 'axis-studio:page-drawn-from:'
/** Where the one page was kept before there were several. */
const ONLY = 'axis-studio:layout'

export interface PageRecord {
  /** The name a hand gave it. */
  name?: string
  /** When it was first kept and when it last changed, in ms. */
  made: number
  at: number
  /** What a poster of the library said and showed when this page was made from it. */
  was?: string[]
  /** The page file's content, not checked. */
  page: unknown
}

export interface KeptPage extends PageRecord {
  id: string
}

/** Starts with a letter: an address reads digits alone as a number. */
export const newPageId = () => `p${crypto.randomUUID().slice(0, 7)}`

export const isPageId = (id: unknown): id is string => typeof id === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(id)

let list: KeptPage[] | undefined
const listeners = new Set<() => void>()

/** Reads the pages again and tells whoever shows them. */
export function changed() {
  list = undefined
  listeners.forEach((listener) => listener())
}

function parseRecord(text: string | null): PageRecord | undefined {
  try {
    const raw: unknown = JSON.parse(text ?? 'null')
    if (typeof raw !== 'object' || raw === null || !('page' in raw)) return undefined
    const { name, made, at, was, page } = raw as Partial<PageRecord>
    return { ...(typeof name === 'string' && name ? { name } : {}), made: Number(made) || 0, at: Number(at) || 0, ...(Array.isArray(was) ? { was: was.filter((item) => typeof item === 'string') } : {}), page }
  } catch {
    return undefined
  }
}

/** Moves the one page of before into a record of its own; it stays where it is until that worked. */
function moveOnlyPage() {
  const text = window.localStorage.getItem(ONLY)
  if (text === null) return
  let page: unknown
  try {
    page = JSON.parse(text)
  } catch {
    page = undefined
  }
  if ((page as { elements?: unknown[] } | undefined)?.elements?.length) {
    const now = Date.now()
    window.localStorage.setItem(PAGE + newPageId(), JSON.stringify({ made: now, at: now, page } satisfies PageRecord))
  }
  window.localStorage.removeItem(ONLY)
}

/** Every kept page, the newest first. The same array until something changes. */
export function keptPages(): KeptPage[] {
  if (list) return list
  const found: KeptPage[] = []
  try {
    moveOnlyPage()
  } catch {
    // No room to move it: it waits where it was, and the other pages open all the same.
  }
  try {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index)
      if (!key?.startsWith(PAGE)) continue
      const id = key.slice(PAGE.length)
      const record = parseRecord(window.localStorage.getItem(key))
      if (record && isPageId(id)) found.push({ id, ...record })
    }
  } catch {
    // Without storage there are no kept pages.
  }
  list = found.sort((a, b) => b.made - a.made || a.id.localeCompare(b.id))
  return list
}

export function keptPage(id: string): KeptPage | undefined {
  return keptPages().find((page) => page.id === id)
}

/** The page changed last: what the editor opens when its address names none. */
export function latestPage(): KeptPage | undefined {
  return keptPages().reduce<KeptPage | undefined>((latest, page) => (latest && latest.at >= page.at ? latest : page), undefined)
}

/** Removes the picture of the page left alone the longest. False when there is none to remove. */
function dropOldestPicture(): boolean {
  const oldest = keptPages().filter(({ id }) => pagePicture(id)).reduce<KeptPage | undefined>((old, page) => (old && old.at <= page.at ? old : page), undefined)
  if (!oldest) return false
  window.localStorage.removeItem(PICTURE + oldest.id)
  window.localStorage.removeItem(DRAWN_FROM + oldest.id)
  return true
}

/** Keeps a page. False when the browser has no room left, or no storage at all. */
export function writePage(id: string, record: PageRecord): boolean {
  const text = JSON.stringify(record)
  for (;;) {
    try {
      window.localStorage.setItem(PAGE + id, text)
      changed()
      return true
    } catch {
      // A page matters more than pictures, which are drawn again when their page is opened.
      try {
        if (!dropOldestPicture()) return false
      } catch {
        return false
      }
    }
  }
}

export function removePage(id: string) {
  try {
    window.localStorage.removeItem(PAGE + id)
    window.localStorage.removeItem(PICTURE + id)
    window.localStorage.removeItem(DRAWN_FROM + id)
  } catch {
    // Without storage there is nothing to remove.
  }
  changed()
}

/** A page's small picture for the list, as a data URL. */
export function pagePicture(id: string): string | undefined {
  try {
    return window.localStorage.getItem(PICTURE + id) ?? undefined
  } catch {
    return undefined
  }
}

/** When a page last changed, from its own record alone. */
export function pageAt(id: string): number | undefined {
  try {
    return parseRecord(window.localStorage.getItem(PAGE + id))?.at
  } catch {
    return undefined
  }
}

/** A page's small picture if it shows the page as it is now. One from before pictures said so is taken at its word. */
export function currentPagePicture(id: string): string | undefined {
  try {
    const drawnFrom = window.localStorage.getItem(DRAWN_FROM + id)
    return drawnFrom === null || drawnFrom === String(pageAt(id)) ? pagePicture(id) : undefined
  } catch {
    return undefined
  }
}

/**
 * Keeps a page's picture, drawn from the page as it was changed `at`, or null when that is not what is kept.
 * With no room for it the list shows the page without one.
 */
export function writePagePicture(id: string, href: string, at: number | null = pageAt(id) ?? null) {
  try {
    if (window.localStorage.getItem(PAGE + id) === null) return
    // The time second: with no room for it, the picture does not count as the page's own.
    window.localStorage.setItem(PICTURE + id, href)
    window.localStorage.setItem(DRAWN_FROM + id, String(at))
    changed()
  } catch {
    // The page itself matters more than its picture.
  }
}

/** Tells when the pages change, in this tab or another one. */
export function onPagesChange(listener: () => void) {
  const onStorage = ({ key }: StorageEvent) => {
    if (key !== null && !key.startsWith(PAGE) && !key.startsWith(PICTURE)) return
    list = undefined
    listener()
  }
  listeners.add(listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

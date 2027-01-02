import { inReadingOrder } from '../page/reading'
import { changed, keptPage, newPageId, writePage, type KeptPage } from '../lib/keptPages'
import type { AxisPage } from '../page/types'
import { catalogEntry } from '../tools/catalog'
import { retiredTool } from '../tools/retired'
import { isGraphic, isSheet, isText } from './elementKinds'

/*
 * The kept pages as the lists need them: named, added and shown without the engine that draws them. What a page
 * holds is checked and drawn with `storage.ts`.
 */

/** Whether something has a page's shape, for a list: the engine, which knows whether it can be drawn, says so later. */
function looksLikePage(raw: unknown): AxisPage | undefined {
  const page = raw as AxisPage | null
  if (typeof page !== 'object' || page?.format !== 'axis/2' || !Array.isArray(page.elements)) return undefined
  try {
    ownName(page, (toolId) => toolId)
    return page
  } catch {
    return undefined
  }
}

let read: (kept: KeptPage) => AxisPage | undefined = ({ page }) => looksLikePage(page)

/** What a kept page holds, or undefined when it is no page. Until the engine is here a page is taken by its shape alone. */
export const pageContent = (kept: KeptPage) => read(kept)

/** The engine has come (`storage.ts`): from now on only a page it can draw counts, and the lists look again. */
export function readPagesWith(reader: typeof read) {
  read = reader
  changed()
}

/** Names a page; an empty name gives it back the one it has by itself. */
export function namePage(id: string, name: string, page: AxisPage): boolean {
  const { made, at, was } = keptPage(id) ?? {}
  const now = Date.now()
  return writePage(id, { ...(name.trim() ? { name: name.trim() } : {}), made: made ?? now, at: at ?? now, ...(was ? { was } : {}), page })
}

/** Keeps a page beside the others, with what the poster it was made from said (`was`), and gives its id; undefined when the browser would not keep it. */
export function addPage(page: AxisPage, name?: string, was?: string[]): string | undefined {
  const id = newPageId()
  const now = Date.now()
  return writePage(id, { ...(name ? { name } : {}), made: now, at: now, ...(was ? { was } : {}), page }) ? id : undefined
}

/** The page's name from what is on it: its largest words, else its first picture's tool, by the tool's id. Undefined for an empty page. */
export function ownName(page: AxisPage, toolName: (toolId: string) => string | undefined): string | undefined {
  const texts = inReadingOrder(page.elements.filter(isText), page.layout?.made)
  const largest = texts.reduce<(typeof texts)[number] | undefined>((most, text) => (most && (most.size ?? 0) >= (text.size ?? 0) ? most : text), undefined)
  // An arranged title may stand on the page in several pieces.
  const made = page.layout?.made ?? {}
  const title = largest && made[largest.id] === 'title' ? texts.filter(({ id }) => made[id] === 'title') : largest ? [largest] : []
  // A line break between two Han characters is no space.
  const words = title.map(({ text }) => text).join('\n').replace(/(?<=\p{Script=Han})\s+(?=\p{Script=Han})/gu, '').replace(/\s+/g, ' ').trim()
  if (words) return words
  for (const element of page.elements.filter(isSheet)) {
    const sheet = page.sheets?.[element.sheet]
    const said = sheet && ownName({ ...page, sheets: undefined, layout: undefined, elements: sheet.elements }, toolName)
    if (said) return said
  }
  const pictures = page.elements.filter(isGraphic).map((element) => ({ element, tool: catalogEntry(retiredTool(element.tool)?.tool ?? element.tool) }))
  // A page opened from a tool that needs something under it is that tool's, not that of what is under it.
  const tool = (pictures.find((one) => one.tool?.under && !one.element.frame) ?? pictures[0])?.tool
  return tool && toolName(tool.toolId)
}

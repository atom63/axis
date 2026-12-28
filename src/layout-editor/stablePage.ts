import type { PageVersion } from '../page/types'
import { sameText } from '../page/versions'

/** Pages by what they say, the last ones asked for at the end. */
const pages = new Map<string, PageVersion>()
const KEPT = 200

/** The same object for pages that say the same, so that a drawing kept by its page (`PageThumb`) is made once. */
export function stablePage(page: PageVersion): PageVersion {
  const text = sameText(page)
  const kept = pages.get(text) ?? page
  pages.delete(text)
  pages.set(text, kept)
  if (pages.size > KEPT) pages.delete(pages.keys().next().value!)
  return kept
}

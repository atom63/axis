import { composePage } from '../page/render'
import { resolvePage } from '../page/resolve'
import type { AxisPage, PageLayout } from '../page/types'
import { sameText } from '../page/versions'
import { tools } from '../tools'
import { fetchToolAsset } from '../tools/assets'
import { completeOutlines } from '../tools/outlines'
import { loadFaces } from '../tools/layout/face'
import { loadPhrases } from '../tools/layout/phrases'
import { generateFaces, generateLayout, needsCover, readLayoutFrom, type Generated } from './generate'
import { drawPagePictures } from './sheetPictures'
import { picturePixels } from './usePagePictures'

/**
 * Has the layout engine ready for a page that is not in the editor, with its pictures drawn and its faces loaded;
 * what comes back gives one arrangement after the other, as "Generate" would. Undefined for a page that cannot be drawn.
 */
export async function arrangeAlone(page: AxisPage, signal?: AbortSignal): Promise<{ layout: PageLayout; at: (pick: number) => Generated } | undefined> {
  const resolved = resolvePage(page, tools)
  if (!('elements' in resolved)) return undefined
  const pictures = await drawPagePictures(resolved, signal)
  const { layers } = composePage(resolved, pictures)
  const layout = resolved.layout ?? readLayoutFrom(resolved, layers)
  const source = { ...page, layout }
  const words = Object.values(layout).filter((value) => typeof value === 'string').join('')
  const shown = layout.picture ? pictures[layout.picture] : undefined
  // Chinese titles break between words.
  const [pixels] = await Promise.all([shown && picturePixels(shown, needsCover(layout)), loadFaces(generateFaces(source), fetchToolAsset, words), loadPhrases()])
  // What it measures, a chart's rows included, is kept with the page.
  await completeOutlines()
  signal?.throwIfAborted()
  return { layout, at: (pick) => generateLayout(source, { ...resolved, layout }, layers, pick, pixels) }
}

type Refused = Extract<Generated, { refused: unknown }>

/**
 * A version after a change to its picture or its words, arranged again as it was: the same pick for what it now says
 * and shows. `rough` is the changed version with its old lines. Where the engine has no room it stays rough; a `strict`
 * change, whose old lines say the old words, throws why instead.
 */
export async function arrangeAgain(rough: AxisPage, strict: boolean): Promise<{ page: AxisPage } | Refused> {
  const pick = rough.layout?.pick ?? 1
  const made = (await arrangeAlone(rough))?.at(pick)
  if (made && 'page' in made) return made
  return strict && made ? made : { page: rough }
}

/** Whether a version lies as the engine left it, with nothing moved, turned, hidden or faded by hand since. */
export async function isAsArranged(version: AxisPage): Promise<boolean> {
  const { pick, made } = version.layout ?? {}
  if (!pick || !made) return false
  const again = (await arrangeAlone(version))?.at(pick)
  return !!again && 'page' in again && sameText([again.page.elements, again.page.overrides]) === sameText([version.elements, version.overrides])
}

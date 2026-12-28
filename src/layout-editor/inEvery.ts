import type { AxisPage, PageVersion } from '../page/types'
import type { ParameterValue } from '../engine/parameterSchema'
import { allVersions, sameText, withVersions } from '../page/versions'
import { isGraphic } from './document'

/**
 * The page with a version for every `option` of one parameter of a picture, in their order, and all else the same.
 * The version that is open stands among them as the one it is (`now`, said in so many words, so a later round knows it again)
 * and stays open; the other versions keep their place before them, but for one that would be there twice.
 */
export function inEvery(page: AxisPage, id: string, parameter: string, options: readonly ParameterValue[], now: ParameterValue): AxisPage {
  const { list, at } = allVersions(page)
  const own = list[at]
  const made = options.map((option): PageVersion => ({
    ...own,
    elements: own.elements.map((element) => (element.id === id && isGraphic(element) ? { ...element, parameters: { ...element.parameters, [parameter]: option } } : element)),
  }))
  const texts = new Set(made.map(sameText))
  const others = list.filter((version, index) => index !== at && !texts.has(sameText(version)))
  return withVersions(page, [...others, ...made], others.length + Math.max(0, options.indexOf(now)))
}

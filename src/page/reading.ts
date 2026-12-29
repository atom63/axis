import type { MadePart } from './types'

/**
 * Elements with the pieces of an arranged title in the order they are read. Where the title passes through a picture
 * its pieces stand on the page in the order they are drawn; `made` names them as they are said.
 */
export function inReadingOrder<T extends { id: string }>(elements: T[], made: Record<string, MadePart> = {}): T[] {
  const isTitle = ({ id }: T) => made[id] === 'title'
  const said = Object.keys(made)
  const titles = elements.filter(isTitle).sort((a, b) => said.indexOf(a.id) - said.indexOf(b.id))
  return elements.map((element) => (isTitle(element) ? titles.shift()! : element))
}

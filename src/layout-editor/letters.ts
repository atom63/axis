import type { AxisPage, ResolvedText, TextElement } from '../page/types'
import { isText, patchElement, patchOverride } from './document'
import type { PageElement } from './elementKinds'

/*
 * A title whose characters are elements of their own, each put where it is by hand. It is read and written as one:
 * what is typed is dealt out over the places there are.
 */

const LETTER = /^\p{L}$/u
/** Fewer are as likely initials. */
const LEAST = 3
/** The characters of one title are about as large as each other, and as the largest type on the page. */
const ALIKE = 1.7
const LARGE = 0.5
/** Smaller ones are a list or labels, px. */
const LEAST_SIZE = 100
/** Places whose starts differ by less than this share of their size stand in one column. */
const COLUMN = 0.7

const placeOf = ({ frame }: TextElement) => (frame && 'x' in frame ? frame : undefined)

/** The elements of a title set in single characters, in the order it is read; empty when the page has none. Hidden ones are its places too. */
export function lettersOf({ overrides }: Pick<AxisPage, 'overrides'>, elements: readonly PageElement[]): string[] {
  const texts = elements.filter(isText)
  const shown = texts.filter(({ id }) => !overrides?.[id]?.hidden)
  const largest = Math.max(0, ...shown.map(({ size }) => size ?? 0))
  const single = texts.filter(({ text, size }) => LETTER.test(text.trim()) && (size ?? 0) >= Math.max(LEAST_SIZE, LARGE * largest))
  const sizes = single.map(({ size }) => size ?? 0)
  if (single.length < LEAST || !single.some((text) => shown.includes(text)) || Math.max(...sizes) > ALIKE * Math.min(...sizes)) return []
  const places = single.map(placeOf)
  const xs = places.map((place) => place?.x ?? NaN)
  const column = Math.max(...xs) - Math.min(...xs) < COLUMN * Math.min(...sizes)
  const down = column ? single.toSorted((a, b) => placeOf(a)!.y - placeOf(b)!.y) : []
  const apart = down.every((text, i) => !i || placeOf(text)!.y - placeOf(down[i - 1])!.y > LARGE * Math.min(...sizes))
  // Down a column they are read from the top, in whatever order they were made.
  return (column && apart ? down : single).map(({ id }) => id)
}

/** What each of `places` takes of the words: one character, and where there are more than places, as even a share as there is. */
export function dealt(words: string, places: number): string[] {
  const chars = Array.from(words.replace(/\s+/gu, ''))
  const [each, more] = [Math.floor(chars.length / places), chars.length % places]
  let at = 0
  return Array.from({ length: places }, (_, i) => {
    const share = chars.slice(at, (at += each + (i < more ? 1 : 0)))
    return share.join('')
  })
}

/** The page with `words` dealt out over the title's places. Those left without any are hidden: they keep their place, turn and motion for a longer title. */
export function writeLetters(page: AxisPage, ids: readonly string[], words: string, sized: (id: string, text: string) => Partial<Pick<TextElement, 'size' | 'face'>> = () => ({})): AxisPage {
  const shares = dealt(words, ids.length)
  return ids.reduce((now, id, i) => {
    if (!shares[i]) {
      // One letter, as the others have, by which the title is known again.
      const element = now.elements.find((item) => item.id === id)
      const own = element && isText(element) ? Array.from(element.text.trim())[0] : ''
      const text = LETTER.test(own) ? own : (/\p{L}/u.exec(words)?.[0] ?? own)
      return patchElement(patchOverride(now, id, { hidden: true }), id, { text, ...sized(id, text) })
    }
    const shown = now.overrides?.[id]?.hidden ? patchOverride(now, id, { hidden: undefined }) : now
    return patchElement(shown, id, { text: shares[i], ...sized(id, shares[i]) })
  }, page)
}

/** A title that was typed in: its characters as they were before the first letter, and all that it has said since. */
export interface Title {
  ids: readonly string[]
  before: Map<string, { own: TextElement; text: ResolvedText }>
  said: Set<string>
  /** The faces that typing left it in. */
  faces: Set<string>
  /** It is another title in another size, and nothing was typed since. */
  sized?: true
}

/** For the canvas and the list alike: a title that got more characters than places is still one. The last ones only. */
const titles: Title[] = []
const MOST = 20

/** What a title says and how large, by which it is known again; its places are the page's own and are never kept here. */
export const wordsIn = ({ elements, overrides }: Pick<AxisPage, 'elements' | 'overrides'>, ids: readonly string[]) =>
  JSON.stringify(ids.map((id) => elements.find((element) => element.id === id)).map((element) => element && isText(element) && !overrides?.[element.id]?.hidden && [element.text, element.size]))

export const typedTitle = (page: Pick<AxisPage, 'elements' | 'overrides'>, ids: readonly string[]) => titles.find((title) => title.ids.join() === ids.join() && title.said.has(wordsIn(page, ids)))

export function keepTitle(title: Title): Title {
  titles.unshift(title)
  titles.length = Math.min(titles.length, MOST)
  return title
}

/** The faces of a title's places. They change without its being another title. */
export const facesIn = ({ elements }: Pick<AxisPage, 'elements'>, ids: readonly string[]) => JSON.stringify(ids.map((id) => elements.find((element) => element.id === id)).map((element) => element && isText(element) && element.face))

/** A typed title whose face was changed since: what is typed next keeps to that one. `now` is its characters as they are. */
export function refaceTitle(title: Title, page: Pick<AxisPage, 'elements'>, now: Title['before']) {
  const faces = facesIn(page, title.ids)
  if (title.faces.has(faces)) return
  title.faces = new Set([faces])
  title.before = new Map([...title.before].map(([id, { own, text }]) => [id, { own: { ...own, face: now.get(id)?.own.face }, text: { ...text, face: now.get(id)?.text.face ?? text.face } }]))
}

/** All of a typed title in another size: what is typed next starts from that, and a longer one is still known. */
export function resizeTitle(page: AxisPage, ids: readonly string[], size: number) {
  const title = typedTitle(page, ids)
  if (!title) return
  const before = new Map([...title.before].map(([id, { own, text }]) => [id, { own: { ...own, size }, text: { ...text, size } }]))
  // One drag goes through many sizes: only the last is kept.
  if (title.sized && title.said.size === 1) titles.splice(titles.indexOf(title), 1)
  keepTitle({ ids, before, sized: true, faces: new Set(title.faces), said: new Set([wordsIn(ids.reduce((now, id) => patchElement(now, id, { size }), page), ids)]) })
}

/** The places of the title among `elements`, those included that what was typed has no character for; empty when there is none. */
export function titleIn(page: Pick<AxisPage, 'elements' | 'overrides'>, elements: readonly PageElement[]): readonly string[] {
  const typed = titles.find(({ ids, said }) => ids.every((id) => elements.some((element) => element.id === id)) && said.has(wordsIn(page, ids)))
  return typed?.ids ?? lettersOf(page, elements)
}

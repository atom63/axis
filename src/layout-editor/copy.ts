import { inForm } from '../tools/forms'
import { isFact } from '../tools/layout/splitCopy'
import { defaultToolInputs } from '../tools/request'
import { tools } from '../tools'
import type { AxisPage, Frame } from '../page/types'
import { isGraphic, isText, patchElement, removeElement } from './document'
import type { PageElement } from './elementKinds'
import { titleIn } from './letters'
import { drawsPhoto, photoInput, photoKey } from './photo'

/*
 * All the words of a page in one list: its texts, and the words its graphics carry (a sticker, an overlay). A poster
 * taken from the library is made one's own here. Read from the page as it is written, without drawing it.
 */

/** One place on the page where words stand: a text, or an input of a graphic. */
export interface Spot {
  key: string
  element: string
  /** The graphic's input; none for a text. */
  input?: string
  text: string
  /** The most characters it takes. */
  most?: number
  /** It can go: a text with its element, a graphic's words without it. */
  goes: boolean
}

export const COPY_PARTS = ['title', 'facts', 'texts', 'graphics'] as const
export type CopyPart = (typeof COPY_PARTS)[number]

/** The spots written as one: the same words printed one on the other, a little off, and otherwise one spot by itself. */
export interface CopyGroup {
  part: CopyPart
  spots: Spot[]
  /** A title set in single characters: the spots are one each, in the order they are read. */
  letters?: readonly string[]
}

/** A mark or a line drawn with a character says nothing. */
const SAYS = /[\p{L}\p{N}]/u
/** Texts at least this share of the largest one's size are the title with it. */
const TITLE_SIZE = 0.7
/** Words this much of their size apart, at most, are printed one on the other. */
const OFF = 0.35

/** What a graphic is drawn from, as far as the page and its preset say it. */
function drawnFrom(element: Extract<PageElement, { tool: string }>) {
  const tool = tools.find(({ id }) => id === element.tool)
  if (!tool) return undefined
  const preset = tool.presets.find(({ id }) => id === element.preset)
  return { tool: inForm(tool, { ...preset?.parameters, ...element.parameters }), values: { ...defaultToolInputs(tool), ...preset?.inputs, ...element.inputs } }
}

/**
 * Every spot with words on it, of the elements that show, in the order they are drawn. One that is `known` stays while
 * it holds any character at all: the first one typed may be a mark.
 */
export function copyOf({ overrides }: Pick<AxisPage, 'overrides'>, elements: readonly PageElement[], known?: ReadonlySet<string>): Spot[] {
  const says = (key: string, text: string) => SAYS.test(text) || (!!known?.has(key) && !!text.trim())
  return elements.flatMap((element): Spot[] => {
    const { id } = element
    if (overrides?.[id]?.hidden) return []
    if (isText(element)) return says(id, element.text) ? [{ key: id, element: id, text: element.text, goes: true }] : []
    const from = isGraphic(element) ? drawnFrom(element) : undefined
    if (!from) return []
    return from.tool.inputs.flatMap((input) => {
      const text = from.values[input.id]
      if (input.kind !== 'text' || input.id.startsWith('layout.') || typeof text !== 'string' || !says(`${id}/${input.id}`, text)) return []
      return [{ key: `${id}/${input.id}`, element: id, input: input.id, text, most: input.maxLength, goes: !input.minLength }]
    })
  })
}

/** The graphics that show a photo, with the photo's key. */
export function photosOf({ overrides }: Pick<AxisPage, 'overrides'>, elements: readonly PageElement[]): { element: string; photo: string }[] {
  return elements.flatMap((element) => {
    if (!isGraphic(element) || overrides?.[element.id]?.hidden) return []
    const tool = tools.find(({ id }) => id === element.tool)
    const input = photoInput(element.tool)
    if (!tool || !input || !drawsPhoto(tool, element.preset, element.parameters)) return []
    // A sticker may have a photo or words: it shows one that was given to it.
    if (tool.piece && !element.inputs?.[input]) return []
    const value = element.inputs?.[input] ?? tool.presets.find(({ id }) => id === element.preset)?.inputs[input] ?? defaultToolInputs(tool)[input]
    const photo = typeof value === 'string' ? value : value && photoKey(value)
    return photo ? [{ element: element.id, photo }] : []
  })
}

/** What a page says and shows, for telling later what of it is still there. */
export const contentOf = (page: AxisPage): string[] => [...new Set([...copyOf(page, page.elements).map(({ text }) => text), ...arrangeCopy(copyOf(page, page.elements), page).map(wordsOf), ...photosOf(page, page.elements).map(({ photo }) => photo)])]

/** Whether two texts say the same and are printed one on the other, a little off. */
function printedOn(a: PageElement | undefined, b: PageElement | undefined): boolean {
  if (!a || !b || !isText(a) || !isText(b) || a.text !== b.text) return false
  const near = OFF * Math.min(a.size ?? 0, b.size ?? 0)
  const [from, to] = [placeOf(a.frame), placeOf(b.frame)]
  return !!from && !!to && Math.abs(from.x - to.x) <= near && Math.abs(from.y - to.y) <= near
}

/** A text and the ones printed with it, which are written as one. */
export const printsOf = (elements: readonly PageElement[], id: string): string[] => {
  const own = elements.find((element) => element.id === id)
  return [id, ...elements.filter((other) => other !== own && printedOn(own, other)).map((other) => other.id)]
}

/** What a group says: a title in single characters as one. */
export const wordsOf = ({ spots, letters }: CopyGroup): string => (letters ? spots.map(({ text }) => text.trim()).join('') : spots[0].text)

/** Where a frame set in px begins. */
const placeOf = (frame: Frame | undefined) => (frame && 'x' in frame ? frame : undefined)

/** The spots by what they are: the title, when and where, the other texts, and what its graphics say; each in the order of the page, which keeps together what was made together. */
export function arrangeCopy(spots: readonly Spot[], { elements, layout, overrides }: Pick<AxisPage, 'elements' | 'layout' | 'overrides'>): CopyGroup[] {
  const byId = new Map(elements.map((element) => [element.id, element]))
  const sizes = new Map(elements.flatMap((element) => (isText(element) ? [[element.id, element.size ?? 0] as const] : [])))
  const made = layout?.made ?? {}
  const titled = spots.some(({ element }) => made[element] === 'title')
  const largest = Math.max(0, ...spots.map(({ element }) => sizes.get(element) ?? 0))
  const partOf = ({ element, input, text }: Spot): CopyPart => {
    if (input !== undefined) return 'graphics'
    if (titled ? made[element] === 'title' : sizes.get(element)! >= TITLE_SIZE * largest && !isFact(text, true)) return 'title'
    return isFact(text) ? 'facts' : 'texts'
  }
  const groups: CopyGroup[] = []
  // A title in single characters is read over all of them, and comes first.
  const letters = titleIn({ elements, overrides }, elements.filter(({ id }) => overrides?.[id]?.hidden || spots.some(({ element }) => element === id)))
  const one = letters.flatMap((id) => spots.find(({ element, input }) => element === id && input === undefined) ?? [])
  if (one.length) groups.push({ part: 'title', spots: one, letters })
  for (const spot of spots) {
    if (one.includes(spot)) continue
    const part = partOf(spot)
    const group = groups.find((group) => group.part === part && !group.letters && spot.input === undefined && printedOn(byId.get(group.spots[0].element), byId.get(spot.element)))
    if (group) group.spots.push(spot)
    else groups.push({ part, spots: [spot] })
  }
  return groups
}

/** Takes words off the page. A graphic that is left with neither words nor a photo goes with them. */
export function dropCopy(page: AxisPage, spots: readonly Spot[]): AxisPage {
  return spots.reduce((now, { element: id, input }) => {
    const element = now.elements.find((item) => item.id === id)
    if (!element) return now
    if (input === undefined || !isGraphic(element)) return removeElement(now, id)
    const next = patchElement(now, id, { inputs: { ...element.inputs, [input]: '' } })
    const left = next.elements.filter((item) => item.id === id)
    return !tools.find((tool) => tool.id === element.tool)?.piece || copyOf({}, left).length || photosOf({}, left).length ? next : removeElement(next, id)
  }, page)
}

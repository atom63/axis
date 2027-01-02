import type { DrawnPart } from '../lib/drawnParts'
import { PAPER_KINDS, type PaperKind } from '../paper/paper'
import { DEFAULT_PALETTE, pagePalettes } from '../page/resolve'
import { LAYOUT_LOOKS, LAYOUT_TEXTS, type AxisPage, type LayoutText, type PageLayout } from '../page/types'
import { sameText } from '../page/versions'
import { tools } from '../tools'
import { TOOL_CATALOG } from '../tools/catalog'
import { contrastRatio } from '../tools/layout/contrast'
import { without } from './document'
import { mainGraphic, photoOf, withGraphic, withPaper } from './flow'
import type { Generated } from './generate'
import { picturePresets } from './libraryTabs'
import { drawsPhoto } from './photo'

/*
 * One card drawn from all a poster can be: the words, the photo and whatever is locked stay, and chance picks the
 * rest from what each part allows. The layout engine still arranges it, so a card keeps every rule "Generate" keeps.
 */

/** A number from 0 to below 1, as `Math.random` gives it. */
export type Chance = () => number

const oneOf = <T>(list: readonly T[], chance: Chance): T => list[Math.min(list.length - 1, Math.floor(chance() * list.length))]
const shuffled = <T>(list: readonly T[], chance: Chance): T[] => {
  const left = [...list]
  return list.map(() => left.splice(Math.min(left.length - 1, Math.floor(chance() * left.length)), 1)[0])
}

/** Small text reads in it (WCAG 2.2). */
const READS = 4.5
/** Papers that replace the colours of the page, so a palette drawn with one would not be seen. */
const OWN_COLOURS: readonly PaperKind[] = ['black', 'thermal', 'carbon', 'blueprint']
/** Papers whose bars and flecks run through small text wherever chance puts it. */
const BUSY: readonly PaperKind[] = ['form', 'gold']
/** How often an arrangement gets a look over it. */
const LOOKED = 0.25

/** The palettes a card may come in. */
export const drawnPalettes = () => pagePalettes(tools).filter(({ roles }) => (contrastRatio(roles.ink, roles.background) ?? 0) >= READS)
export const DRAWN_PAPERS = PAPER_KINDS.filter((kind) => !OWN_COLOURS.includes(kind) && !BUSY.includes(kind))

/** The page with another palette, paper and picture, as far as `parts` has them; never the one it has. `recent`: palettes to leave out. */
export function dress(page: AxisPage, parts: readonly DrawnPart[], chance: Chance, recent: readonly string[] = []): AxisPage {
  let next = page
  if (parts.includes('palette')) {
    const now = page.palette ?? DEFAULT_PALETTE
    next = { ...next, palette: oneOf(drawnPalettes().filter(({ id }) => id !== now && !recent.includes(id)), chance).id }
  }
  if (parts.includes('paper')) {
    const kind = oneOf(DRAWN_PAPERS.filter((item) => item !== page.paper?.kind), chance)
    next = { ...next, ...withPaper(next, { kind, seed: 1 + Math.floor(chance() * 9999) }) }
  }
  const main = mainGraphic(page)
  if (parts.includes('picture') && main && photoOf(main) && !page.overrides?.[main.id]?.locked) {
    // Only what draws the photo: a card may not take it off the page.
    const presets = (tool: (typeof tools)[number]) => picturePresets(tool).filter(({ id }) => drawsPhoto(tool, id))
    const others = TOOL_CATALOG.flatMap(({ toolId }) => tools.find(({ id }) => id === toolId && id !== main.tool) ?? []).filter((tool) => !tool.piece && presets(tool).length > 0)
    const tool = oneOf(others, chance)
    next = { ...next, ...withGraphic(next, tool.id, oneOf(presets(tool), chance).id) }
  }
  return next
}

/** The ways to arrange a page in the order they are tried: each that suits what is on it, with the plain one, which asks for the least, always among them. */
export function waysToArrange(page: AxisPage, layout: PageLayout, chance: Chance): Pick<PageLayout, 'style' | 'look'>[] {
  const chart = page.elements.some((element) => 'tool' in element && element.tool === 'data-chart')
  const groups = [layout.title, layout.subtitle, layout.body, ...(layout.meta ?? '').split('·')].filter((text) => text?.trim()).length
  const styles = chart ? (['dense'] as const) : (['plain', 'plain', ...(groups > 3 ? (['dense'] as const) : []), ...(layout.picture ? (['woven'] as const) : [])] as const)
  const [first, ...rest] = [...new Set(shuffled(styles, chance))]
  const look = chance() < LOOKED ? oneOf(LAYOUT_LOOKS, chance) : undefined
  return [...(look ? [{ style: first, look }] : []), ...[first, ...rest.filter((style) => style !== 'plain'), ...(first === 'plain' ? [] : ['plain' as const])].map((style) => ({ style, look: undefined }))]
}

/** Where the arranged words stand: the same for two cards that differ in their colours alone. */
const placesOf = (page: AxisPage) => sameText(page.elements.flatMap((element) => (page.layout?.made?.[element.id] && 'text' in element ? [[element.text, element.frame]] : [])))
/** So many arrangements are tried for one that was not seen lately, each this far from the last: neighbours are alike. */
const TRIES = 3
const APART = 5

/** What the last cards were, for the next to differ from. */
export interface Drawn {
  palettes: string[]
  places: string[]
}
/** So many cards back nothing comes again. */
const RECENT = 6
export const NONE_DRAWN: Drawn = { palettes: [], places: [] }
export const remember = ({ palettes, places }: Drawn, page: AxisPage): Drawn => ({ palettes: [...palettes, page.palette ?? DEFAULT_PALETTE].slice(-RECENT), places: [...places, placesOf(page)].slice(-RECENT) })

/** What came out: the page, if anything on it could be drawn, and why the engine did not arrange it. */
export interface Card {
  page?: AxisPage
  refused?: Extract<Generated, { refused: unknown }>
}

const letters = (text = '') => text.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()

/**
 * What a page arranged before still says: words taken off it since are no longer set. Undefined where its title is
 * gone, for the page is then read as one that was never arranged.
 */
export function stillSaid(page: AxisPage): PageLayout | undefined {
  const { layout } = page
  if (!layout) return undefined
  const set = page.elements.flatMap((element) => (layout.made?.[element.id] && 'text' in element ? [{ part: layout.made[element.id], text: letters(element.text) }] : []))
  if (!set.some(({ part }) => part === 'title')) return undefined
  const all = set.map(({ text }) => text).join('\n')
  const stands = (part: LayoutText) => set.some((item) => item.part === part) || all.includes(letters(layout[part]))
  const meta = (layout.meta ?? '').split('·').filter((item) => all.includes(letters(item))).map((item) => item.trim()).join(' · ')
  return without({ ...layout, subtitle: stands('subtitle') ? layout.subtitle : undefined, body: stands('body') ? layout.body : undefined, meta: meta || undefined })
}

/** The page's words and picture for the engine: as they were arranged, or read off the page. */
async function readPage(page: AxisPage): Promise<PageLayout | undefined> {
  const { arrangeAlone } = await import('./arrangeAlone')
  const said = stillSaid(page)
  if (said?.picture || (said && !mainGraphic(page))) return said
  const read = (await arrangeAlone({ ...page, layout: undefined }))?.layout
  // A picture that came later is placed as well.
  if (!read || said) return read && without({ ...said, picture: read.picture })
  // The shapes and panes of the last arrangement are still the engine's to replace.
  const drawn = Object.entries(page.layout?.made ?? {}).filter(([id, part]) => !(LAYOUT_TEXTS as readonly string[]).includes(part) && page.elements.some((element) => element.id === id))
  const old = Object.fromEntries(Object.entries(page.layout ?? {}).filter(([key]) => !(LAYOUT_TEXTS as readonly string[]).includes(key) && !['made', 'picture', 'pick'].includes(key)))
  return without({ ...old, ...read, made: { ...Object.fromEntries(drawn), ...read.made } })
}

/** Draws a card for `page`; undefined where the page cannot be drawn at all. `words` are for a page that has none. */
export async function drawCard(page: AxisPage, parts: readonly DrawnPart[], words: Partial<Record<LayoutText, string>>, drawn: Drawn = NONE_DRAWN, chance: Chance = Math.random): Promise<Card | undefined> {
  const dressed = dress(page, parts, chance, drawn.palettes)
  if (!parts.includes('layout')) return { page: dressed }
  const { arrangeAlone } = await import('./arrangeAlone')
  const read = await readPage(dressed)
  if (!read) return undefined
  const wordless = !page.elements.some((element) => 'text' in element && !page.overrides?.[element.id]?.hidden)
  const layout: PageLayout = { ...read, ...(wordless ? words : {}) }
  let refused: Card['refused']
  for (const way of waysToArrange(dressed, layout, chance)) {
    const arranged = await arrangeAlone({ ...dressed, layout: { ...layout, ...way, pick: undefined } })
    if (!arranged) return undefined
    // The engine counts round, so any number is one of its arrangements.
    const from = 1 + Math.floor(chance() * 9999)
    let made = arranged.at(from)
    const seen = [placesOf(page), ...drawn.places]
    for (let next = 1; next < TRIES && 'page' in made && seen.includes(placesOf(made.page)); next += 1) made = arranged.at(from + next * APART)
    if ('page' in made) return { page: made.page }
    // What the plain way is refused for is what there is to change.
    if (!refused || (way.style !== 'dense' && way.style !== 'woven' && !way.look)) refused = made
  }
  // The words stay where they are, a locked title for one; what else was asked for still changes.
  return { refused, ...(parts.length > 1 ? { page: dressed } : {}) }
}

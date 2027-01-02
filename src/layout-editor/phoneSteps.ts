import { tools } from '../tools'
import { isGraphic, isShape, isSheet, isText, type PageElement } from './document'
import { photoHolder } from './photo'
import type { AxisPage, PageGridSettings } from '../page/types'

/*
 * The order a poster is made in, as the phone shows it: the paper's size, the grid, words and pictures, what it is
 * printed on, how, what is laid over it, and what is stuck on last. Then it can move. What is chosen has tools of its own.
 */

export const STEPS = ['canvas', 'grid', 'layout', 'paper', 'print', 'stack', 'extras', 'motion'] as const
export type Step = (typeof STEPS)[number]

/** What opens for the page, step by step. */
export const STEP_TOOLS = {
  canvas: ['ratio', 'palettes'],
  grid: ['grid', 'margin', 'bleed'],
  layout: ['copy', 'draw', 'drawn', 'text', 'photos', 'graphics', 'generate'],
  paper: ['paper', 'wear', 'fold'],
  print: ['sheetFinish', 'effects', 'ink', 'slide', 'separation'],
  stack: ['papers', 'boards', 'cards', 'sheets'],
  extras: ['stickers', 'film', 'drops'],
  motion: ['enter', 'sweep', 'order', 'curve', 'length', 'still'],
} as const satisfies Record<Step, readonly string[]>

/** What a grid is set by, in the groups a phone opens one at a time. */
export const GRID_PARTS = {
  grid: ['columns', 'rows', 'gutter'],
  margin: ['margin'],
  bleed: ['bleed'],
} as const satisfies Record<string, readonly (keyof PageGridSettings)[]>
export type GridPart = keyof typeof GRID_PARTS

/** What is done with one tap and opens nothing. */
export const ACTS = ['draw', 'enter', 'sweep', 'still'] as const satisfies readonly PageTool[]
export type Act = (typeof ACTS)[number]
export const isAct = (tool: PageTool): tool is Act => ACTS.some((act) => act === tool)

/** The steps that stay when something is chosen: they are about all that is on the page. */
export const staysAt = (step: Step) => step === 'grid' || step === 'motion'

/** What opens for the chosen element. */
export const ELEMENT_TOOLS = ['words', 'look', 'photos', 'graphics', 'acrylic', 'finish', 'motion'] as const

export type PageTool = (typeof STEP_TOOLS)[Step][number]
export type ElementTool = (typeof ELEMENT_TOOLS)[number]
export type PhoneTool = PageTool | ElementTool | 'layers'

/** Tools that are one kind of thing, shown as one section; without a name each is a section of its own. */
export interface ToolGroup {
  name?: 'paper' | 'board'
  /** Says what this kind is for. */
  note?: 'paper' | 'board' | 'card'
  tools: readonly string[]
}

/** A translucent paper, without and with words of its own: a switch goes from one to the other. */
export const PAPER_TOOLS = ['tracing-paper', 'overlay-sheet'] as const
/** What lies on the page as a further sheet, by what it is made of. The boards of acrylic are shapes and no tool. */
export const PAPERS: readonly ToolGroup[] = [{ name: 'paper', note: 'paper', tools: PAPER_TOOLS }]
export const BOARDS: readonly ToolGroup[] = [{ name: 'board', note: 'board', tools: ['ribbed-glass'] }]
export const CARDS: readonly ToolGroup[] = [{ note: 'card', tools: ['cut-card'] }]
export const SHEETS = [...PAPERS, ...BOARDS, ...CARDS]
/** What is stuck on when the poster is done. */
export const STICKERS: readonly ToolGroup[] = ['tape', 'sticker', 'object', 'paint-mark'].map((tool) => ({ tools: [tool] }))

const SHEET_TOOLS = SHEETS.flatMap(({ tools }) => tools)
const STICKER_TOOLS = STICKERS.flatMap(({ tools }) => tools)
/** What lies over the poster and is no part of its own sheet: a tab of its own in a window, the two steps above on a phone. */
export const OVERLAY_TOOLS: readonly string[] = [...SHEET_TOOLS, ...STICKER_TOOLS]

const among = (list: readonly string[], id: string) => list.includes(id)

/** The step an element belongs to. */
export function stepOf(element: PageElement): Step {
  if (isSheet(element) || (isShape(element) && element.acrylic)) return 'stack'
  if (isGraphic(element)) return among(SHEET_TOOLS, element.tool) ? 'stack' : among(STICKER_TOOLS, element.tool) ? 'extras' : 'layout'
  return 'layout'
}

/** What can be set on an element, the most wanted first; how it moves is that in the step for it, and the last elsewhere. */
export function toolsFor(element: PageElement, page: Pick<AxisPage, 'elements'>, step?: Step): ElementTool[] {
  const own = ownTools(element, page)
  return step === 'motion' ? ['motion', ...own] : [...own, 'motion']
}

function ownTools(element: PageElement, page: Pick<AxisPage, 'elements'>): ElementTool[] {
  if (isText(element)) return ['words', 'look', 'finish']
  if (isSheet(element)) return ['look']
  if (isShape(element)) return element.acrylic ? ['acrylic', 'look'] : ['look', 'acrylic', 'finish']
  // Only a tool that takes a photo, or shows the one under it, has a photo to change.
  return [...(photoHolder(page, element.id) ? (['photos'] as const) : []), 'look', ...(tools.some(({ id }) => id === element.tool) ? (['graphics'] as const) : []), 'finish']
}

/** A list of all that is on the page: choosing in it, or on the page, leaves it open. */
export const isList = (tool: PhoneTool) => tool === 'layers' || tool === 'copy'

/** The tool that stays open when something else is chosen: the same one, or for new words the one they are typed in and for a new board its own. */
export function toolAfter(tool: PhoneTool, element: PageElement | undefined, page: Pick<AxisPage, 'elements'>): PhoneTool | undefined {
  if (isList(tool)) return tool
  if (!element) return undefined
  const own = toolsFor(element, page)
  const next = tool === 'text' ? 'words' : tool === 'boards' ? 'acrylic' : tool
  return own.find((id) => id === next)
}

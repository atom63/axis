import type { AxisConfig } from '../config/types'
import { keptPage, latestPage, newPageId, writePage, type KeptPage } from '../lib/keptPages'
import { pageGrid } from '../page/grid'
import { resolvePage } from '../page/resolve'
import type { AxisPage } from '../page/types'
import { allVersions, readVersions, withVersions } from '../page/versions'
import { tools } from '../tools'
import { migrateRetiredPage, presetNow, retiredTool } from '../tools/retired'
import { startOf } from '../tools/catalog'
import { RATIO_SIZES, ratioForSize, type RatioId } from '../tools/ratios'
import { PALETTE_PARAMETER } from '../tools/request'
import { carryOver, type Carried } from './carryOver'
import { addElement, configElement, emptyPage, isGraphic, toolPage, without } from './document'
import { pageContent, readPagesWith } from './pageStore'
import { photoRef } from './photo'

const isDrawn = (raw: unknown) => 'elements' in resolvePage(raw, tools)

/** A page file's content, or undefined when it cannot be drawn. A version that cannot be drawn is left out. */
export function readPage(given: unknown): AxisPage | undefined {
  const raw = migrateRetiredPage(given)
  if (!isDrawn(raw)) return undefined
  const page = raw as AxisPage
  if (page.versions === undefined) return page
  if (readVersions(page.versions)?.others.every(isDrawn)) return page
  const { list, at } = allVersions(page)
  const drawn = list.filter((version, index) => index === at || isDrawn(version))
  return withVersions(page, drawn, drawn.indexOf(list[at]))
}

/** What a kept page holds, read once per record. */
const contents = new WeakMap<KeptPage, AxisPage | false>()

function drawnContent(kept: KeptPage): AxisPage | undefined {
  let content = contents.get(kept)
  if (content === undefined) {
    content = readPage(kept.page) ?? false
    contents.set(kept, content)
  }
  return content || undefined
}

readPagesWith(drawnContent)

/** The page an address opens: the kept one, else what a new one starts with. */
export function startPage(id: string, fresh: AxisPage = emptyPage()): AxisPage {
  const kept = keptPage(id)
  return (kept && pageContent(kept)) ?? fresh
}

/** What a new page that names a tool starts with: the picture it starts from, or one of its presets, and at a seed when they are named. */
export function startWithTool(toolId: string | undefined, picture: { preset?: string; seed?: number } = {}): AxisPage | undefined {
  const retired = retiredTool(toolId)
  if (retired) return startWithTool(retired.tool, { ...picture, preset: presetNow(retired, picture.preset) })
  const tool = tools.find((item) => item.id === toolId)
  if (!tool || picture.preset) return tool && toolPage(tool, picture)
  const { preset, inputs } = startOf(tool)
  const page = toolPage(tool, { ...picture, preset: preset?.id })
  if (!inputs) return page
  const put = Object.fromEntries(Object.entries(inputs).map(([id, value]) => [id, value.startsWith('sample:') ? photoRef(value) : value]))
  return { ...page, elements: page.elements.map((element) => (isGraphic(element) ? { ...element, inputs: { ...element.inputs, ...put } } : element)) }
}

/** A page that is a tool's configuration, in its own ratio and palette and moving as it did; undefined when it cannot be drawn. */
export function configPage(config: AxisConfig, carried?: Carried): AxisPage | undefined {
  const tool = tools.find(({ id }) => id === config.tool)
  const start = tool && toolPage(tool)
  if (!start) return undefined
  const palette = config.parameters?.[PALETTE_PARAMETER]
  const canvas = ratioForSize(config.canvas) ?? start.canvas
  const under = canvas && tool.piece?.under?.(RATIO_SIZES[canvas])
  const page: AxisPage = { ...start, canvas, ...(typeof palette === 'string' ? { palette } : {}), overrides: undefined, elements: [], ...under }
  const placed = placeConfig(page, config)
  // Over the whole page, as the tool's own page shows it.
  if (!placed) return undefined
  const whole = { ...placed.page, elements: placed.page.elements.map((element) => (element.id === placed.id ? without({ ...element, frame: undefined }) : element)) }
  return carried ? carryOver(whole, placed.id, carried) : whole
}

/**
 * Keeps a page as it is now. False when the browser would not. A page of before that cannot be drawn, so that the
 * editor opened an empty one at its address, is set aside under an id of its own and never written over.
 */
export function savePage(id: string, page: AxisPage): boolean {
  const kept = keptPage(id)
  if (kept && !pageContent(kept)) {
    const { name, made, at, was, page: old } = kept
    if (!writePage(newPageId(), { ...(name ? { name } : {}), made, at, ...(was ? { was } : {}), page: old })) return false
  }
  const { name, made, was } = kept ?? {}
  const at = Date.now()
  return writePage(id, { ...(name ? { name } : {}), made: made ?? at, at, ...(was ? { was } : {}), page })
}

/** Puts a tool's picture on the page changed last, over what is there; the editor opens with it. */
export function placeOnLatestPage(config: AxisConfig, ratio: RatioId): { page: string; element: string } | undefined {
  const id = latestPage()?.id ?? newPageId()
  const placed = placeConfig(startPage(id), config, ratio)
  return placed && savePage(id, placed.page) ? { page: id, element: placed.id } : undefined
}

/** A page with a tool's configuration on it as an element across its whole grid, in the picture's own ratio; undefined when it cannot be drawn. */
export function placeConfig(page: AxisPage, config: AxisConfig, ratio?: RatioId): { page: AxisPage; id: string } | undefined {
  const grid = pageGrid(page.canvas ?? '4:5', page.grid)
  if (!grid) return undefined
  const element = { ...configElement(page, config, { columns: [1, grid.columns], rows: [1, grid.rows] }), ...(ratio ? { canvas: ratio } : {}) }
  const next = readPage(addElement(page, element))
  return next && { page: next, id: element.id }
}

import type { ToolDefinition } from './types'

/**
 * The tools in order: a number and the parameter swing its preview loop plays. Order is shipping order, so numbers never change when tools are added.
 */
export interface ToolCatalogEntry {
  toolId: string
  number: number
  /** Preview loop: swing this range parameter to `to` and back. Absent = a still. */
  preview?: { parameterId: string; to: number }
  /** What the tool starts from, on its tile and on a new page: one of its presets with these photos and words. Absent = its first preset. */
  start?: { preset: string; inputs: Record<string, string> }
  /** The tool puts something under itself (`piece.under`): a page opened from it is that tool's, whatever lies beneath. */
  under?: true
  /** Used less: home keeps it behind "More". */
  more?: true
  /** One kind of thing with this tool, which stands for both on home; a switch in the settings goes from one to the other. */
  within?: string
}

export const TOOL_CATALOG: ToolCatalogEntry[] = [
  { toolId: 'glyph-fill', number: 1, preview: { parameterId: 'glyph.detail', to: 16 }, more: true },
  { toolId: 'subject-mask', number: 2, start: { preset: 'cutout', inputs: { subject: 'sample:tulip' } } },
  { toolId: 'image-stretch', number: 3, preview: { parameterId: 'ribbon.length', to: 0 }, start: { preset: 'ribbon-sneaker', inputs: {} } },
  { toolId: 'photo-glyph', number: 4, preview: { parameterId: 'wrap.turn', to: 1 }, start: { preset: 'wrap-soda', inputs: {} }, more: true },
  { toolId: 'photo-slice', number: 5, preview: { parameterId: 'slabs.open', to: 0 }, start: { preset: 'slabs-pepper', inputs: {} }, more: true },
  { toolId: 'contour', number: 6, preview: { parameterId: 'stack.rise', to: 0 }, start: { preset: 'stack-pepper', inputs: {} }, more: true },
  { toolId: 'sign-wall', number: 7, preview: { parameterId: 'street.walk', to: 1 }, start: { preset: 'street-robot', inputs: {} } },
  { toolId: 'region-pattern', number: 8, preview: { parameterId: 'region.flow', to: 1 }, start: { preset: 'side-table-pixel', inputs: { subject: 'sample:horse' } }, more: true },
  { toolId: 'micrographics', number: 9, preview: { parameterId: 'spec.scan', to: 1 }, start: { preset: 'spec-camera', inputs: {} } },
  { toolId: 'photo-print', number: 10, preview: { parameterId: 'print.tone', to: -0.6 } },
  { toolId: 'tape', number: 11, preview: { parameterId: 'tape.length', to: 6 } },
  { toolId: 'sticker', number: 12, preview: { parameterId: 'sticker.peel', to: 0 } },
  { toolId: 'overlay-sheet', number: 13, preview: { parameterId: 'sheet.cover', to: 0.3 }, within: 'tracing-paper' },
  { toolId: 'object', number: 14 },
  { toolId: 'type-rings', number: 15, preview: { parameterId: 'rings.push', to: 2 }, more: true },
  { toolId: 'cut-card', number: 18, preview: { parameterId: 'card.clear', to: 0 } },
  { toolId: 'data-chart', number: 19, preview: { parameterId: 'chart.grow', to: 0 } },
  { toolId: 'ribbed-glass', number: 20, preview: { parameterId: 'glass.bend', to: 0.1 }, under: true },
  { toolId: 'photo-tiles', number: 21, preview: { parameterId: 'tiles.change', to: 0 } },
  { toolId: 'construction', number: 22, preview: { parameterId: 'lines.reach', to: 0 }, under: true },
  { toolId: 'pattern-ground', number: 23, preview: { parameterId: 'pattern.shift', to: 1 } },
  { toolId: 'drawing', number: 24 },
  { toolId: 'merged-outline', number: 25, preview: { parameterId: 'merge.push', to: 1 }, more: true },
  { toolId: 'type-void', number: 27, preview: { parameterId: 'void.orbit', to: 1 }, more: true },
  { toolId: 'every-version', number: 28, preview: { parameterId: 'version.open', to: 1 } },
  { toolId: 'tracing-paper', number: 29, preview: { parameterId: 'trace.soft', to: 18 }, under: true },
  { toolId: 'gradient', number: 30, preview: { parameterId: 'gradient.flow', to: 1 } },
  { toolId: 'texture', number: 31, preview: { parameterId: 'texture.slide', to: 1 } },
  { toolId: 'barrier-grid', number: 32, preview: { parameterId: 'grid.slide', to: 1 } },
  { toolId: 'future-parts', number: 33, preview: { parameterId: 'future.run', to: 1 } },
  { toolId: 'object-3d', number: 34, preview: { parameterId: 'solid.turn', to: 1 } },
  { toolId: 'paint-mark', number: 35, preview: { parameterId: 'paint.drips', to: 0 } },
]

/** Home's lists, the newest first. */
export const NEWEST_TOOLS = TOOL_CATALOG.toReversed()
export const HOME_TOOLS = NEWEST_TOOLS.filter(({ more, within }) => !more && !within)
export const MORE_TOOLS = NEWEST_TOOLS.filter(({ more }) => more)

export function catalogEntry(toolId: string) {
  return TOOL_CATALOG.find((entry) => entry.toolId === toolId)
}

/** The preset a tool starts from, and what is put in it instead of the preset's own photo and words. */
export function startOf(tool: ToolDefinition) {
  const start = catalogEntry(tool.id)?.start
  return { preset: tool.presets.find(({ id }) => id === start?.preset) ?? tool.presets[0], inputs: start?.inputs }
}

/** Frames in a tile's loop; a tool without one has its still. */
export const tileFrameCount = (entry: ToolCatalogEntry) => (entry.preview ? 24 : 1)

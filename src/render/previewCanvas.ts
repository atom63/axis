import { makeToolCanvas } from '../tools/canvas'
import { PHOTO_PRINT } from '../tools/photo-print/page'
import type { ToolDefinition } from '../tools/types'

/** The width a tool is drawn at for a small picture when its time goes by the pixel. Photo Print's dots go by the page, and a solid has no size of its own. */
const DRAWN = 480
const BY_PIXEL = [PHOTO_PRINT, 'object-3d']

/**
 * The canvas a small picture of a tool is drawn on (a home tile, a preset's thumbnail): the tool's own. Sizes inside a
 * tool are canvas px, so on a small canvas its lines and tiles would come out larger than on the page. `ratio` is
 * height by width, the tool's own unless given.
 */
export function previewCanvas(tool: ToolDefinition, ratio?: number) {
  const { width: own, height, marginRatio = 0.08 } = tool.canvas ?? { width: 1600, height: 1600 }
  const width = BY_PIXEL.includes(tool.id) ? DRAWN : own
  return makeToolCanvas(width, Math.round(width * (ratio ?? height / own)), marginRatio)
}

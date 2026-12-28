import type { PaperKind } from '../../paper/paper'
import type { ToolParameterValues } from '../types'

/* What a page knows of Photo Print, apart from the code that prints. */

export const PHOTO_PRINT = 'photo-print'
export const METHOD = 'print.method'
export const CELL = 'print.cell'
/** The way to print when there is no paper to follow. */
export const PLAIN: PaperKind = 'newsprint'

/**
 * The parameters a photo is printed with on a page: by the page's paper, unless it names a way of its own, and with
 * dots as large as on the whole sheet, however small the picture stands there (`scale`, page px to the picture's own).
 */
export function printedOn(parameters: ToolParameterValues, paper: PaperKind | undefined, scale: number): ToolParameterValues {
  const method = parameters[METHOD] ?? 'paper'
  // In steps, so the picture is not drawn anew for every px its frame is dragged.
  const step = Math.max(0.05, Math.round(scale * 20) / 20)
  return { ...parameters, [METHOD]: method === 'paper' ? (paper ?? PLAIN) : method, [CELL]: Number(parameters[CELL] ?? 1) / step }
}

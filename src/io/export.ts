import { pictureSvg, separateSvg } from '../separation/browser'
import type { SeparationOptions } from '../separation/separate'
import type { EffectPass } from '../effects/shader'
import { canvasPng, svgToPngBlob } from '../engine/rasterize'
import { drawSvg } from '../engine/drawSvg'
import { credited } from '../credit/credit'
import { markSvg, withMark } from '../credit/mark'

/** Saves a file to the downloads, with the credit in its metadata. */
export async function downloadBlob(blob: Blob, filename: string) {
  downloadFile(await credited(blob), filename)
}

/** Saves a file to the downloads as it is. */
export function downloadFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

/** The picture with the credit mark over its pixels, after everything that prints or lights them. */
export async function markedPng(png: Blob): Promise<Blob> {
  const picture = await createImageBitmap(png)
  const { width, height } = picture
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is unavailable')
  ctx.drawImage(picture, 0, 0)
  picture.close()
  await drawSvg(ctx, markSvg(width, height), width, height)
  return canvasPng(canvas)
}

/** Saves the picture as PNG, SVG and its file, when it has one. `print` is what the pixels are drawn from, where that is not the SVG; `back` is the other side of a page that folds, `mark` draws the credit mark on it, `alone` leaves the SVG and the file out, and `save` takes the files somewhere other than the downloads. */
export async function exportSvgBundle(base: string, svg: string, width: number, height: number, sidecar: unknown, scale = 1, effects?: EffectPass, separation?: SeparationOptions | null, print = svg, back?: HTMLCanvasElement, mark = false, save: (blob: Blob, filename: string) => unknown = downloadBlob, alone = false) {
  const [w, h] = [Math.round(width * scale), Math.round(height * scale)]
  const separated = separation ? await separateSvg(print, w, h, separation) : undefined
  const png = separated && !effects ? separated.preview : await svgToPngBlob(separated ? await pictureSvg(separated.preview, w, h) : print, w, h, effects, back)
  await save(mark ? await markedPng(png) : png, `${base}.png`)
  for (const { role, png } of separated?.plates ?? []) await save(png, `${base}.plate-${role}.png`)
  if (alone) return
  await save(new Blob([mark ? withMark(svg, width, height) : svg], { type: 'image/svg+xml;charset=utf-8' }), `${base}.svg`)
  if (sidecar !== undefined) await save(new Blob([JSON.stringify(sidecar, null, 2)], { type: 'application/json;charset=utf-8' }), `${base}.json`)
}

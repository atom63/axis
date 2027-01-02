import { atOpening } from '../layout-editor/phoneMotion'
import { drawPagePictures } from '../layout-editor/sheetPictures'
import { pageCanvas } from '../layout-editor/usePagePicture'
import { restoreNamed, restoreUploads } from '../lib/keptUploads'
import { resolvePage } from '../page/resolve'
import type { AxisPage } from '../page/types'
import { tools } from '../tools'
import { RATIO_SIZES } from '../tools/ratios'

/** Px along a side of the sleeve: as fine as the largest picture shows it. */
export const SLEEVE = 1600
export const LABEL = 1024

/** The mean colour along the edge of a picture, for the ground it stands on. */
function edgeColor(picture: HTMLCanvasElement): string {
  const small = Object.assign(document.createElement('canvas'), { width: 24, height: 24 })
  const paint = small.getContext('2d', { willReadFrequently: true })!
  paint.drawImage(picture, 0, 0, 24, 24)
  const { data } = paint.getImageData(0, 0, 24, 24)
  const sum = [0, 0, 0]
  let count = 0
  for (let y = 0; y < 24; y += 1)
    for (let x = 0; x < 24; x += 1) {
      if (x > 0 && x < 23 && y > 0 && y < 23) continue
      for (let part = 0; part < 3; part += 1) sum[part] += data[(y * 24 + x) * 4 + part]
      count += 1
    }
  return `rgb(${sum.map((part) => Math.round(part / count)).join(' ')})`
}

/** A page as its export draws it, on a square. One of another shape is cut to it with `fill`, else it stands whole on a ground of its own colour. */
export async function drawSide(page: AxisPage, size: number, fill: boolean, signal?: AbortSignal): Promise<HTMLCanvasElement> {
  await restoreUploads().catch(() => undefined)
  await restoreNamed(JSON.stringify(page))
  signal?.throwIfAborted()
  const resolved = resolvePage(page, tools)
  if (!('elements' in resolved)) throw new Error('This page cannot be drawn')
  const { width, height } = RATIO_SIZES[resolved.canvas]
  const long = fill ? (size * Math.max(width, height)) / Math.min(width, height) : size
  const picture = await pageCanvas(atOpening(resolved), await drawPagePictures(resolved, signal), Math.round(long))
  signal?.throwIfAborted()
  if (picture.width === size && picture.height === size) return picture
  const square = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const paint = square.getContext('2d')!
  paint.fillStyle = edgeColor(picture)
  paint.fillRect(0, 0, size, size)
  paint.drawImage(picture, (size - picture.width) / 2, (size - picture.height) / 2)
  return square
}

/** A small copy, for a tile or to read colours from. */
export function shrunk(picture: HTMLCanvasElement, size: number): HTMLCanvasElement {
  const small = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const paint = small.getContext('2d', { willReadFrequently: true })!
  paint.imageSmoothingQuality = 'high'
  paint.drawImage(picture, 0, 0, size, size)
  return small
}

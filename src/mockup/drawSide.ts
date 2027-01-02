import { atOpening } from '../layout-editor/phoneMotion'
import { drawPagePictures } from '../layout-editor/sheetPictures'
import { pageCanvas } from '../layout-editor/usePagePicture'
import { restoreNamed, restoreUploads } from '../lib/keptUploads'
import { resolvePage } from '../page/resolve'
import type { AxisPage } from '../page/types'
import { tools } from '../tools'
import { RATIO_SIZES } from '../tools/ratios'
import type { Size } from './kind'

/** The long side of a print that has its page's own shape, px: as fine as the largest picture shows it. */
const LONG = 2000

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

/** A page as its export draws it, in its own shape or on a print of this size. There one of another shape is cut to it with `fill`, else it stands whole on a ground of its own colour. */
export async function drawSide(page: AxisPage, size: Size | undefined, fill: boolean, signal?: AbortSignal): Promise<HTMLCanvasElement> {
  await restoreUploads().catch(() => undefined)
  await restoreNamed(JSON.stringify(page))
  signal?.throwIfAborted()
  const resolved = resolvePage(page, tools)
  if (!('elements' in resolved)) throw new Error('This page cannot be drawn')
  const { width, height } = RATIO_SIZES[resolved.canvas]
  const scales = size && [size.width / width, size.height / height]
  const long = Math.max(width, height) * (scales ? (fill ? Math.max(...scales) : Math.min(...scales)) : LONG / Math.max(width, height))
  const picture = await pageCanvas(atOpening(resolved), await drawPagePictures(resolved, signal), Math.round(long))
  signal?.throwIfAborted()
  if (!size || (picture.width === size.width && picture.height === size.height)) return picture
  const print = Object.assign(document.createElement('canvas'), size)
  const paint = print.getContext('2d')!
  paint.fillStyle = edgeColor(picture)
  paint.fillRect(0, 0, size.width, size.height)
  paint.drawImage(picture, (size.width - picture.width) / 2, (size.height - picture.height) / 2)
  return print
}

/** A small copy, its long side this many px, for a tile. */
export function shrunk(picture: HTMLCanvasElement, long: number): HTMLCanvasElement {
  const scale = long / Math.max(picture.width, picture.height)
  return drawnAt(picture, Math.max(1, Math.round(picture.width * scale)), Math.max(1, Math.round(picture.height * scale)))
}

/** All of it in a box of this size, to read colours from. */
export function drawnAt(picture: HTMLCanvasElement, width: number, height: number): HTMLCanvasElement {
  const small = Object.assign(document.createElement('canvas'), { width, height })
  const paint = small.getContext('2d', { willReadFrequently: true })!
  paint.imageSmoothingQuality = 'high'
  paint.drawImage(picture, 0, 0, width, height)
  return small
}

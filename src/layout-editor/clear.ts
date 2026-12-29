import type { Rect } from '../page/grid'
import { SHARE, type Layer } from '../page/render'
import type { Align, ClearArea, ResolvedPage } from '../page/types'

/*
 * The areas of a page that generated words leave free. One drawn over a picture is kept in shares of that picture, so
 * it still lies on the same face once an arrangement has put the picture elsewhere.
 */

/** Where an arrangement puts a picture: the frame of its ink, which it fills or stands in. */
export interface Moved {
  frame: Rect
  covers?: boolean
  align?: Align
  anchor?: Align
}

type Turned = Pick<Layer, 'frame' | 'rotate'>

const turned = ({ x, y }: { x: number; y: number }, { frame, rotate }: Turned, by = 1) => {
  const [cx, cy] = [frame.x + frame.w / 2, frame.y + frame.h / 2]
  const angle = (by * rotate * Math.PI) / 180
  return { x: cx + (x - cx) * Math.cos(angle) - (y - cy) * Math.sin(angle), y: cy + (x - cx) * Math.sin(angle) + (y - cy) * Math.cos(angle) }
}

/** The upright box round a rectangle that turns with a layer, or `by` -1 turns back out of it. */
export function upright({ x, y, w, h }: Rect, layer: Turned, by = 1): Rect {
  if (!layer.rotate) return { x, y, w, h }
  const corners = [x, x + w].flatMap((left) => [y, y + h].map((top) => turned({ x: left, y: top }, layer, by)))
  const [left, top] = [Math.min(...corners.map((at) => at.x)), Math.min(...corners.map((at) => at.y))]
  return { x: left, y: top, w: Math.max(...corners.map((at) => at.x)) - left, h: Math.max(...corners.map((at) => at.y)) - top }
}

/** The areas in canvas px, with the pictures where they are, or where `moved` says they go. */
export function clearAreas(page: ResolvedPage, layers: Layer[], moved?: ReadonlyMap<string, Moved>): (Rect & { of?: string })[] {
  return (page.layout?.clear ?? []).flatMap(({ of, ...area }) => {
    if (of === undefined) return [area]
    const layer = layers.find(({ id }) => id === of)
    if (layer?.kind !== 'graphic') return []
    const { picture } = layer
    const to = moved?.get(of)
    let { x, y, scale } = layer
    if (to) {
      const { ink } = picture
      const { align = 'center', anchor = 'center' } = to
      scale = Math[to.covers ? 'max' : 'min'](to.frame.w / ink.w, to.frame.h / ink.h)
      x = to.frame.x + (to.frame.w - ink.w * scale) * SHARE[align] - ink.x * scale
      y = to.frame.y + (to.frame.h - ink.h * scale) * SHARE[anchor] - ink.y * scale
    }
    const rect = { x: x + area.x * picture.width * scale, y: y + area.y * picture.height * scale, w: area.w * picture.width * scale, h: area.h * picture.height * scale }
    return [{ ...(to ? rect : upright(rect, layer)), of }]
  })
}

/** How much of an area on a picture may be cut off at the edge of the page. */
const LOST = 0.05

/** Whether what was framed on a picture is on the page: a crop that takes it away has nothing left to keep clear. */
export function isOnPage({ of, x, y, w, h }: ReturnType<typeof clearAreas>[number], { width, height }: { width: number; height: number }): boolean {
  if (of === undefined) return true
  const [across, down] = [Math.min(width, x + w) - Math.max(0, x), Math.min(height, y + h) - Math.max(0, y)]
  return across >= (1 - LOST) * w && down >= (1 - LOST) * h
}

const rounded = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits

/** A rectangle drawn on the page as an area to keep: of the topmost picture its middle lies on, else of the page. */
export function areaAt(rect: Rect, layers: Layer[]): ClearArea {
  const middle = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }
  const under = layers.findLast((layer) => {
    if (layer.kind !== 'graphic' || layer.picture.construct || layer.picture.open) return false
    const at = turned(middle, layer, -1)
    const { x, y, w, h } = layer.clipped ? layer.frame : layer.box
    return at.x >= x && at.x <= x + w && at.y >= y && at.y <= y + h
  })
  if (under?.kind !== 'graphic') return { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.w), h: Math.round(rect.h) }
  const { x, y, w, h } = upright(rect, under, -1)
  const [width, height] = [under.picture.width * under.scale, under.picture.height * under.scale]
  return { x: rounded((x - under.x) / width, 4), y: rounded((y - under.y) / height, 4), w: rounded(w / width, 4), h: rounded(h / height, 4), of: under.id }
}

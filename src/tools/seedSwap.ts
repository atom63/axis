import type { Rect } from './image-stretch/engine'
import type { SeedBlend } from './seed'
import type { ToolCanvas } from './types'

/* What the forms that fill a page share: the part of it that is theirs, and how one seed's picture gives way to the next. */

export function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/** The page, or with a lockup on it the band beside that, out to the three edges away from it; `room` keeps the margins. */
export function sceneArea(canvas: ToolCanvas): { area: Rect; room: Rect; inBand: boolean } {
  const { width: W, height: H, content, body } = canvas
  if (!body) return { area: { x: 0, y: 0, w: W, h: H }, room: content, inBand: false }
  const under = body.y + body.h / 2 > H / 2
  return { area: under ? { x: 0, y: body.y, w: W, h: H - body.y } : { x: 0, y: 0, w: W, h: body.y + body.h }, room: body, inBand: true }
}

const fmt = (value: number) => Number(value.toFixed(2)).toString()

export interface Drawn {
  defs: string
  body: string
  stats: Record<string, number>
}

/** Window on the seed axis in which the next picture comes in over the one before. */
const HANDOVER: [number, number] = [0.12, 0.88]

/**
 * Draws the picture of a seed. Where the words and parts of two seeds cannot slide into each other, the next one
 * comes in over the one before inside a growing box: motion with no cut and no fade.
 */
export function betweenSeeds(seed: number, blend: SeedBlend | undefined, draw: (seed: number, prefix: string) => Drawn, boxAt: (t: number) => Rect, clip: string): Drawn {
  const t = blend ? smoothstep(HANDOVER[0], HANDOVER[1], blend.amount) : 0
  if (!blend || t <= 0) return draw(seed, 'sa')
  if (t >= 1) return draw(blend.to, 'sa')
  const [out, next] = [draw(seed, 'sa'), draw(blend.to, 'sb')]
  const box = boxAt(t)
  return {
    defs: `${out.defs}${next.defs}<clipPath id="${clip}"><rect x="${fmt(box.x)}" y="${fmt(box.y)}" width="${fmt(box.w)}" height="${fmt(box.h)}" /></clipPath>`,
    body: `${out.body}<g clip-path="url(#${clip})">${next.body}</g>`,
    stats: t >= 0.5 ? next.stats : out.stats,
  }
}

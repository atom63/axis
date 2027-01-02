import type { Rng } from '../../engine/rng'
import { simplifyLoop, traceContours } from '../mask/contour'

/* What the parts share: the sheet one is drawn on, and the few strokes and fills they are made of. */

/** One part's sheet, in page px, so a line is as thick as it says however large the part is. */
export interface Sheet {
  w: number
  h: number
  /** How thick a line is. */
  line: number
  /** How much there is of whatever the part is made of, 0 to 1. */
  dense: number
  /** Where its loop stands, 0 to 1; 1 is 0 again. */
  run: number
  ink: string
  rng: Rng
}

export const TAU = Math.PI * 2
export const px = (value: number) => Number(value.toFixed(2)).toString()
/** A whole number between two, by how dense the part is. */
export const many = (least: number, most: number, dense: number) => Math.round(least + (most - least) * dense)
export const polar = (cx: number, cy: number, r: number, angle: number): [number, number] => [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]

export const open = (points: readonly (readonly [number, number])[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${px(x)} ${px(y)}`).join('')
export const shut = (points: readonly (readonly [number, number])[]) => (points.length ? `${open(points)}Z` : '')
export const disc = (cx: number, cy: number, r: number) => `M${px(cx - r)} ${px(cy)}a${px(r)} ${px(r)} 0 1 0 ${px(r * 2)} 0a${px(r)} ${px(r)} 0 1 0 ${px(-r * 2)} 0Z`
export const oval = (cx: number, cy: number, rx: number, ry: number) => `M${px(cx - rx)} ${px(cy)}a${px(rx)} ${px(ry)} 0 1 0 ${px(rx * 2)} 0a${px(rx)} ${px(ry)} 0 1 0 ${px(-rx * 2)} 0Z`
export const block = (x: number, y: number, w: number, h: number) => `M${px(x)} ${px(y)}h${px(w)}v${px(h)}h${px(-w)}Z`

export const fill = (d: string, { ink }: Sheet) => (d ? `<path d="${d}" fill="${ink}" fill-rule="evenodd" />` : '')
export const stroke = (d: string, { ink, line }: Sheet, times = 1) => (d ? `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${px(line * times)}" stroke-linejoin="round" />` : '')
/** Drawn only inside `d`. Every part is a picture of its own, so one name does. */
export const within = (d: string, body: string, id = 'within') => `<clipPath id="${id}"><path d="${d}" /></clipPath><g clip-path="url(#${id})">${body}</g>`

/** The places where `value` is above nought, as a path: bands and ridges no circle or curve gives. */
export function whereOver(w: number, h: number, step: number, value: (x: number, y: number) => number, least = 0): string {
  const [wide, high] = [Math.ceil(w / step), Math.ceil(h / step)]
  const alpha = new Float32Array(wide * high)
  for (let y = 0; y < high; y += 1) for (let x = 0; x < wide; x += 1) alpha[y * wide + x] = 0.5 + value((x + 0.5) * step, (y + 0.5) * step)
  return loopsOf(alpha, wide, high, step, least)
}

/** How thick a closed shape is on the whole, in cells: its area over half its edge. */
function thickness(loop: readonly (readonly [number, number])[]): number {
  let [area, edge] = [0, 0]
  loop.forEach(([x, y], i) => {
    const [a, b] = loop[(i + 1) % loop.length]
    area += (x * b - a * y) / 2
    edge += Math.hypot(a - x, b - y)
  })
  return Math.abs(area) / (edge / 2 || 1)
}

/** The outline of a field at a half, `step` px a cell; slivers thinner than `least` cells are left out. */
export function loopsOf(alpha: Float32Array, width: number, height: number, step: number, least = 0): string {
  return traceContours({ width, height, alpha } as Parameters<typeof traceContours>[0])
    .map((loop) => simplifyLoop(loop, 0.06))
    .filter((loop) => loop.length > 3 && (!least || thickness(loop) >= least))
    .map((loop) => shut(loop.map(([x, y]) => [x * step, y * step] as const)))
    .join('')
}

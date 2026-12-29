import { simplifyLoop, traceContours, type Point } from '../mask/contour'
import type { SubjectMask } from '../mask/extract'

/** What the lines round the subject make: a map, bands of colour, a model cut from board, or ridges. */
export const FORM = 'contour.form'

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** A closed loop as a smooth path: quadratic curves through the middles of its sides. */
export function smoothLoop(loop: Point[], cell: number, fmt: (value: number) => string) {
  const n = loop.length
  const p = (i: number) => loop[((i % n) + n) % n]
  const mid = (i: number) => [(p(i)[0] + p(i + 1)[0]) / 2, (p(i)[1] + p(i + 1)[1]) / 2]
  const start = mid(0)
  let d = `M${fmt(start[0] * cell)} ${fmt(start[1] * cell)}`
  for (let i = 1; i <= n; i += 1) {
    const [c, m] = [p(i), mid(i)]
    d += `Q${fmt(c[0] * cell)} ${fmt(c[1] * cell)} ${fmt(m[0] * cell)} ${fmt(m[1] * cell)}`
  }
  return `${d}Z`
}

/** Everything of a field at or above `level`, as one path; empty where nothing is. */
export function above(values: Float32Array, cols: number, rows: number, level: number, cell: number, epsilon = 0.18) {
  const fmt = (value: number) => Number(value.toFixed(1)).toString()
  return traceContours({ width: cols, height: rows, alpha: values } as unknown as SubjectMask, level)
    .map((loop) => simplifyLoop(loop, epsilon))
    .filter((loop) => loop.length >= 4)
    .map((loop) => smoothLoop(loop, cell, fmt))
    .join('')
}

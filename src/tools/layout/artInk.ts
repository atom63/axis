import type { Occupancy } from '../occupancy'
import type { ArtInk, ArtMask } from './type'
import { PAGE } from './type/common'

/**
 * The art's silhouette on the page (poster px, PAGE on the short side): each column's first and last inked
 * row. From the tool's fine coverage where it has one (within a pixel), otherwise from the grid's cells.
 */
export function artInk(occupancy: Occupancy, canvas: { width: number; height: number }): ArtInk | undefined {
  const c = Math.min(canvas.width, canvas.height) / PAGE
  const [W, H] = [Math.round(canvas.width / c), Math.round(canvas.height / c)]
  const { cols, rows, cell, data, fine } = occupancy
  const top = new Float32Array(W).fill(-1)
  const bottom = new Float32Array(W).fill(-1)
  let [l, r, t, b, n, mx, my] = [Infinity, -Infinity, Infinity, -Infinity, 0, 0, 0]
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const v = data[row * cols + col]
      if (v <= 0) continue
      n += v
      mx += v * (col + 0.5)
      my += v * (row + 0.5)
    }
  }
  if (n <= 0) return undefined
  const inked = (x: number, y: number) => (fine ? fine(x * c, y * c, (x + 1) * c, (y + 1) * c) >= 0.5 : false)
  for (let x = 0; x < W; x += 1) {
    const c0 = Math.max(0, Math.floor((x * c) / cell))
    const c1 = Math.min(cols - 1, Math.floor(((x + 1) * c - 1e-6) / cell))
    let [r0, r1] = [-1, -1]
    for (let row = 0; row < rows; row += 1) {
      let any = false
      for (let col = c0; col <= c1; col += 1) if (data[row * cols + col] > 0) any = true
      if (!any) continue
      if (r0 < 0) r0 = row
      r1 = row
    }
    if (r0 < 0) continue
    let [y0, y1] = [(r0 * cell) / c, Math.min(H, ((r1 + 1) * cell) / c)]
    if (fine) {
      // Inside the grid's first and last inked cells, the first and last inked page row of this column.
      let [first, last] = [-1, -1]
      for (let y = Math.floor(y0); y < Math.ceil(y1); y += 1) {
        if (!inked(x, y)) continue
        if (first < 0) first = y
        last = y
      }
      if (first < 0) continue
      ;[y0, y1] = [first, last + 1]
    }
    top[x] = y0
    bottom[x] = y1
    l = Math.min(l, x)
    r = Math.max(r, x + 1)
    t = Math.min(t, y0)
    b = Math.max(b, y1)
  }
  if (!Number.isFinite(l)) return undefined
  const inks = ({ l: x0, r: x1, t: y0, b: y1 }: { l: number; r: number; t: number; b: number }) => {
    if (x1 <= l || x0 >= r || y1 <= t || y0 >= b) return false
    if (fine) return fine(x0 * c, y0 * c, x1 * c, y1 * c) > 0
    for (let row = Math.max(0, Math.floor((y0 * c) / cell)); row < Math.min(rows, Math.ceil((y1 * c) / cell)); row += 1) {
      for (let col = Math.max(0, Math.floor((x0 * c) / cell)); col < Math.min(cols, Math.ceil((x1 * c) / cell)); col += 1) if (data[row * cols + col] > 0) return true
    }
    return false
  }
  return { l, r, t, b, top, bottom, n: (n * cell * cell) / (c * c), mx: ((mx / n) * cell) / c, my: ((my / n) * cell) / c, inks }
}

/** The picture's coverage in 2 px cells of the page at scale 1 (cut.ts): from the tool's fine coverage, else its grid. */
export function artMask(occupancy: Occupancy, canvas: { width: number; height: number }, ink: ArtInk): ArtMask {
  const c = Math.min(canvas.width, canvas.height) / PAGE
  const cell = 2
  const [cols, rows] = [Math.ceil(canvas.width / c / cell), Math.ceil(canvas.height / c / cell)]
  const data = new Uint8Array(cols * rows)
  const { fine } = occupancy
  for (let row = Math.max(0, Math.floor(ink.t / cell)); row < Math.min(rows, Math.ceil(ink.b / cell)); row += 1) {
    for (let col = Math.max(0, Math.floor(ink.l / cell)); col < Math.min(cols, Math.ceil(ink.r / cell)); col += 1) {
      const [x0, y0] = [col * cell * c, row * cell * c]
      const value = fine
        ? fine(x0, y0, x0 + cell * c, y0 + cell * c)
        : occupancy.data[Math.min(occupancy.rows - 1, Math.floor((y0 + (cell * c) / 2) / occupancy.cell)) * occupancy.cols + Math.min(occupancy.cols - 1, Math.floor((x0 + (cell * c) / 2) / occupancy.cell))]
      data[row * cols + col] = Math.round(255 * Math.min(1, Math.max(0, value)))
    }
  }
  return { cell, cols, rows, data }
}

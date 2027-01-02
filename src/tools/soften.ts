/** Box blur of a grid of values (radius 1), `passes` times: takes the grid steps out of a shape before it is traced. */
export function soften(values: Float32Array, cols: number, rows: number, passes = 2) {
  let src = values
  for (let p = 0; p < passes; p += 1) {
    const tmp = new Float32Array(src.length)
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const l = src[y * cols + Math.max(0, x - 1)]
        const r = src[y * cols + Math.min(cols - 1, x + 1)]
        tmp[y * cols + x] = (l + src[y * cols + x] + r) / 3
      }
    }
    const next = new Float32Array(src.length)
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const u = tmp[Math.max(0, y - 1) * cols + x]
        const d = tmp[Math.min(rows - 1, y + 1) * cols + x]
        next[y * cols + x] = (u + tmp[y * cols + x] + d) / 3
      }
    }
    src = next
  }
  return src
}

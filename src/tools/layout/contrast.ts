/** The channels of a #rrggbb colour, 0 to 255; undefined for any other notation. */
export function rgb(value: string) {
  const m = /^#([0-9a-f]{6})$/i.exec(value.trim())
  if (!m) return undefined
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** WCAG 2.2 contrast ratio of two #rrggbb colours (undefined for any other notation). */
export function contrastRatio(a: string, b: string) {
  const [ca, cb] = [rgb(a), rgb(b)]
  if (!ca || !cb) return undefined
  const lum = (c: number[]) => {
    const [r, g, b] = c.map((v) => {
      const s = v / 255
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [x, y] = [lum(ca), lum(cb)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

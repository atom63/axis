import { flattenPath, sampleCoverage } from '../glyph-fill/outline'
import type { GlyphFont } from '../glyph-fill/font'
import { blur, mapped, speck } from '../photo-print/engine'
import { nearest, type Picture } from './picture'

/*
 * Ten ways to draw one picture. Each answers one question for a fine pixel, how much ink is there; two of them
 * (flat colours and cut paper) also say which colour lies there.
 */

export const KINDS = ['flat', 'cut', 'line', 'wire', 'contour', 'dots', 'grain', 'dither', 'pixel', 'type'] as const
export type Kind = (typeof KINDS)[number]

/** Fine pixels a unit. */
export const FINE = 2

export interface Setting {
  picture: Picture
  /** 0 light to 1 heavy. */
  weight: number
  /** The size of dots, cells, letters and the way between lines, as a multiple. */
  size: number
  seed: number
  chars: string[]
  font?: GlyphFont
  /** The picture's own colours are drawn, not one ink. */
  coloured: boolean
}

export interface Texture {
  /** The ink on a fine pixel, 0 to 1. */
  ink: (x: number, y: number) => number
  /** The colours that lie there, a unit each; absent = the ink, or the picture's own softened. */
  rgb?: Float32Array
  /** The unit whose colour a fine pixel takes, where a dot or a letter has one colour. */
  from?: (x: number, y: number) => number
  /** For one ink: how deep it is at each unit, over the whole of `ink`. */
  depth?: Float32Array
  /** There is no ink where the picture is not. */
  within?: true
}

/** A field that goes by the picture and `by` alone, made once and held for the next drawing: whoever changes it takes a copy. One is held for each name. */
export function kept<T>({ made }: Picture, name: string, by: unknown, make: () => T): T {
  const held = made.get(name)
  if (held && held.by === by) return held.value as T
  const value = make()
  made.set(name, { by, value })
  return value
}

const clamp = (value: number, low = 0, high = 1) => (value < low ? low : value > high ? high : value)
const smooth = (a: number, b: number, v: number) => {
  const u = clamp((v - a) / (b - a))
  return u * u * (3 - 2 * u)
}

/** Between which units the fine pixels along a side of the picture lie, and how far on the way to the second. */
function places(units: number) {
  const first = new Int32Array(units * FINE)
  const on = new Float64Array(units * FINE)
  for (let at = 0; at < first.length; at += 1) {
    const place = clamp((at + 0.5) / FINE - 0.5, 0, units - 1.001)
    first[at] = place | 0
    on[at] = place - first[at]
  }
  return { first, on }
}
let sides: { w: number; h: number; across: ReturnType<typeof places>; down: ReturnType<typeof places> } | undefined

/** A field read between its units at a fine pixel. */
const reader = (field: Float32Array, w: number, h: number) => {
  if (sides?.w !== w || sides.h !== h) sides = { w, h, across: places(w), down: places(h) }
  const { first: column, on: right } = sides.across
  const { first: row, on: below } = sides.down
  return (x: number, y: number) => {
    const u = right[x]
    const v = below[y]
    const at = row[y] * w + column[x]
    return (field[at] * (1 - u) + field[at + 1] * u) * (1 - v) + (field[at + w] * (1 - u) + field[at + w + 1] * u) * v
  }
}

/** The same at any place, on a fine pixel or not. */
const between = (field: Float32Array, w: number, h: number) => (x: number, y: number) => {
  const px = clamp((x + 0.5) / FINE - 0.5, 0, w - 1.001)
  const py = clamp((y + 0.5) / FINE - 0.5, 0, h - 1.001)
  const i = px | 0
  const j = py | 0
  const u = px - i
  const v = py - j
  const at = j * w + i
  return (field[at] * (1 - u) + field[at + 1] * u) * (1 - v) + (field[at + w] * (1 - u) + field[at + w + 1] * u) * v
}

/** How fast a field changes, a unit. */
function slope(field: Float32Array, w: number, h: number) {
  const out = new Float32Array(field.length)
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const at = y * w + x
    const dx = field[y * w + Math.min(w - 1, x + 1)] - field[y * w + Math.max(0, x - 1)]
    const dy = field[Math.min(h - 1, y + 1) * w + x] - field[Math.max(0, y - 1) * w + x]
    out[at] = Math.hypot(dx, dy) / 2
  }
  return out
}

/** Even-width lines where a field crosses whole numbers; `half` is half a line in fine pixels. */
function lines(field: Float32Array, w: number, h: number) {
  const [value, steep] = [reader(field, w, h), reader(slope(field, w, h), w, h)]
  return (x: number, y: number, half: number) => {
    const s = steep(x, y) / FINE
    if (s < 1e-5) return 0
    const v = value(x, y)
    const away = Math.abs(v - Math.round(v)) / s
    // Where the lines would run together they thin out, so a steep place stays drawn and not filled.
    return clamp(Math.min(half, 0.36 / s) - away + 0.5)
  }
}

/** A field of the picture made soft; what lies outside the picture counts for nothing, so it does not pale at its edge. */
function softened(field: Float32Array, picture: Picture, sigma: number) {
  const { w, h, there } = picture
  const sum = blur(mapped(field, (v, i) => v * there[i]), w, h, sigma)
  const share = kept(picture, 'soft there', sigma, () => blur(there, w, h, sigma))
  return mapped(sum, (v, i) => (share[i] > 1e-3 ? v / share[i] : 0))
}

/** The picture's colours made soft, so each place has one, just outside the picture too. */
const softColors = (picture: Picture, sigma: number) => kept(picture, 'colours', sigma, () => {
  const out = new Float32Array(picture.rgb.length)
  for (let c = 0; c < 3; c += 1) {
    const own = softened(mapped(picture.tone, (_, i) => picture.rgb[i * 3 + c]), picture, sigma)
    for (let i = 0; i < own.length; i += 1) out[i * 3 + c] = own[i]
  }
  return out
})

/** The unit in the middle of a cell. */
const middle = ({ w, h }: Picture, { left, top }: { left: number; top: number }, side: number) => (x: number, y: number) => {
  const at = (v: number, before: number, last: number) => clamp((Math.floor((v / FINE + before) / side) + 0.5) * side - before, 0, last) | 0
  return at(y, top, h - 1) * w + at(x, left, w - 1)
}

/** How much ink a place asks for after the weight. In the picture's own colours a full colour asks for it too, or a light orange would be mostly paper. */
function weighed({ picture, weight, coloured }: Setting, least = 0) {
  const power = 2 ** (2.6 * (0.5 - weight))
  const floor = picture.alone ? least * (0.4 + 1.2 * weight) : 0
  const { rgb, there } = picture
  return mapped(picture.tone, (t, i) => {
    if (!there[i]) return 0
    const at = i * 3
    const full = coloured ? Math.max(rgb[at], rgb[at + 1], rgb[at + 2]) - Math.min(rgb[at], rgb[at + 1], rgb[at + 2]) : 0
    // On a dark ground the light is the ink already.
    const asked = picture.onDark ? t : t + (1 - t) * Math.min(0.5, full * 0.6)
    return floor + (1 - floor) * asked ** power
  })
}

/** The mean of a field over square cells, by the share that is there. The cells are the page's: `first` is how far into one the part begins. */
function cells(field: Float32Array, { w, h, ox, oy, there }: Picture, side: number) {
  const [left, top] = [ox % side, oy % side]
  const cols = Math.ceil((w + left) / side)
  const rows = Math.ceil((h + top) / side)
  const mean = new Float32Array(cols * rows)
  const share = new Float32Array(cols * rows)
  const count = new Float32Array(cols * rows)
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const at = Math.floor((y + top) / side) * cols + Math.floor((x + left) / side)
    const a = there[y * w + x]
    mean[at] += field[y * w + x] * a
    share[at] += a
    count[at] += 1
  }
  for (let i = 0; i < mean.length; i += 1) {
    mean[i] = share[i] ? mean[i] / share[i] : 0
    share[i] /= count[i]
  }
  return { cols, mean, share, left, top }
}

/** Each of a few colours where it is the nearest, its patches rounded by `soft`, melted over a unit at their edges. */
function patches(picture: Picture, soft: number) {
  const { w, h, rgb, there, main: centres } = picture
  const label = mapped(there, (a, i) => (a ? nearest(centres, rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]) : 255))
  const shares = centres.map((_, k) => blur(mapped(label, (own) => (own === k ? 1 : 0)), w, h, soft))
  const out = new Float32Array(rgb.length)
  const light = new Float32Array(there.length)
  for (let i = 0; i < there.length; i += 1) {
    let most = 0
    for (const share of shares) most = Math.max(most, share[i])
    let sum = 0
    for (let k = 0; k < centres.length; k += 1) {
      const own = clamp((shares[k][i] - most) * soft * 1.6 + 1)
      for (let c = 0; c < 3; c += 1) out[i * 3 + c] += centres[k][c] * own
      sum += own
    }
    for (let c = 0; c < 3; c += 1) out[i * 3 + c] /= sum || 1
    light[i] = 0.3 * out[i * 3] + 0.59 * out[i * 3 + 1] + 0.11 * out[i * 3 + 2]
  }
  return { rgb: out, light }
}

/** A colour made deeper (below 0) or lighter (above). The shade grows fuller as it darkens, so a pink goes to red and not to grey. */
function tint(rgb: Float32Array, at: number, by: number) {
  if (by < 0) {
    const most = Math.max(rgb[at], rgb[at + 1], rgb[at + 2], 1e-3)
    for (let c = 0; c < 3; c += 1) rgb[at + c] = most * (rgb[at + c] / most) ** (1 - 1.2 * by) * (1 + by)
  } else for (let c = 0; c < 3; c += 1) rgb[at + c] += (1 - rgb[at + c]) * by * (0.75 + 0.25 * rgb[at + c])
}

/** Takes away what is above the line in patches smaller than `least` units: specks where a pen would draw nothing. */
function unspecked(field: Float32Array, w: number, line: number, least: number) {
  const seen = new Uint8Array(field.length)
  for (let start = 0; start < field.length; start += 1) {
    if (seen[start] || field[start] <= line) continue
    const patch = [start]
    seen[start] = 1
    for (let k = 0; k < patch.length; k += 1) {
      const at = patch[k]
      const x = at % w
      for (const next of [x ? at - 1 : -1, x < w - 1 ? at + 1 : -1, at - w, at + w]) {
        if (next < 0 || next >= field.length || seen[next] || field[next] <= line) continue
        seen[next] = 1
        patch.push(next)
      }
    }
    if (patch.length < least) for (const at of patch) field[at] = line
  }
  return field
}

/** A soft picture in whole steps, sharp between them. */
function stepped(field: Float32Array, w: number, h: number, count: number) {
  const steep = slope(field, w, h)
  return mapped(field, (value, i) => {
    const v = clamp(value, 0, 0.9999) * count
    const base = Math.floor(v)
    // The last unit before the next step runs into it.
    return Math.min(count - 1, base + clamp(1 - (base + 1 - v) / Math.max(1e-4, steep[i] * count)))
  })
}

const BAYER = (() => {
  let own = [[0]]
  for (let k = 0; k < 3; k += 1) {
    const n = own.length
    own = Array.from({ length: n * 2 }, (_, y) => Array.from({ length: n * 2 }, (_, x) => own[y % n][x % n] * 4 + [[0, 2], [3, 1]][Math.floor(y / n)][Math.floor(x / n)]))
  }
  return own.map((row) => row.map((v) => (v + 0.5) / 64))
})()

const DRAW: Record<Kind, (setting: Setting) => Texture> = {
  /** Flat colours, each with one shade and one light; the weight says how far the shade reaches. In one ink, three depths of it. */
  flat({ picture, weight, size, coloured }) {
    const { w, h, tone, there, detail, onDark } = picture
    const here = reader(there, w, h)
    const soft = 6 * size * detail
    const { level, steep } = kept(picture, 'level', soft, () => {
      const level = softened(tone, picture, soft)
      return { level, steep: slope(level, w, h) }
    })
    const over = (v: number, line: number, i: number) => clamp((v - line) / Math.max(1e-3, steep[i]) + 0.5)
    if (!coloured) {
      const [low, high] = [0.62 - 0.56 * weight, 0.98 - 0.56 * weight]
      return { ink: here, within: true, depth: mapped(level, (v, i) => 0.2 + 0.36 * over(v, low, i) + 0.44 * over(v, high, i)) }
    }
    const { rgb: flat, light } = kept(picture, 'patches', soft, () => patches(picture, soft))
    const rgb = flat.slice()
    const [low, high] = picture.ends
    // Heavier stands out more from the ground: darker on a light one, lighter on a dark one.
    const deep = onDark ? 1 - weight : weight
    for (let i = 0; i < level.length; i += 1) {
      if (!there[i]) continue
      const own = clamp((light[i] - low) / (high - low))
      const dark = onDark ? 1 - level[i] : level[i]
      const shade = over(dark, 1 - own + 0.24 - 0.46 * deep, i)
      const shine = 1 - over(dark, 1 - own - 0.14 - 0.26 * deep, i)
      tint(rgb, i * 3, -0.42 * shade + 0.5 * shine)
    }
    return { ink: here, within: true, rgb }
  },
  /** Sheets of paper cut and stacked, the darkest on top, each with its shadow on the one below. The weight lifts them. */
  cut({ picture, weight, size, coloured }) {
    const { w, h, there, tone, detail, ends, onDark } = picture
    const count = 5
    const power = 2 ** (2.2 * (0.5 - weight))
    const level = stepped(mapped(kept(picture, 'tone', size, () => softened(tone, picture, 13 * size * detail)), (v) => clamp((v - 0.06) / 0.86) ** power), w, h, count)
    const lift = (0.5 + weight) * size * detail
    const [dx, dy] = [Math.round(5 * lift), Math.round(9 * lift)]
    const lifted = new Float32Array(level.length)
    const edge = new Float32Array(level.length)
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const at = y * w + x
      lifted[at] = level[Math.max(0, y - dy) * w + Math.max(0, x - dx)]
      // The cut side of a sheet catches the light from above.
      edge[at] = clamp(level[at] - level[Math.max(0, y - 2) * w + Math.max(0, x - 1)])
    }
    const above = blur(lifted, w, h, 4.5 * lift)
    const shade = mapped(level, (own, i) => (0.3 + 0.3 * weight) * clamp(above[i] - own))
    if (!coloured) return { ink: reader(there, w, h), within: true, depth: mapped(level, (own, i) => clamp(0.1 + (0.9 * own) / (count - 1) + shade[i] * 0.7 - edge[i] * 0.16)) }
    // A sheet keeps the hue of what it covers, in the light of its height.
    const { rgb: flat, light } = kept(picture, 'patches', size, () => patches(picture, 9 * size * detail))
    const rgb = flat.slice()
    const [low, high] = ends
    for (let i = 0; i < level.length; i += 1) {
      if (!there[i]) continue
      const own = clamp((light[i] - low) / (high - low))
      const up = level[i] / (count - 1)
      tint(rgb, i * 3, clamp(((onDark ? up : 1 - up) - own) * 0.95, -0.6, 0.6))
      tint(rgb, i * 3, -shade[i])
      tint(rgb, i * 3, 0.3 * edge[i])
    }
    return { ink: reader(there, w, h), within: true, rgb }
  },
  /** A pen: the edges, then hatching round the body in the shadows, crossed in the deepest. */
  line({ picture, weight, size }) {
    const { w, h, ox, oy, body, tone, there, detail } = picture
    const near = kept(picture, 'near', size, () => softened(tone, picture, (picture.alone ? 2.4 : 3) * size * detail))
    const far = kept(picture, 'far', size, () => softened(tone, picture, (picture.alone ? 6 : 7.5) * size * detail))
    const line = 0.045 - 0.026 * weight
    const edge = reader(unspecked(mapped(near, (v, i) => (there[i] > 0.5 ? v - far[i] : 0)), w, line, 130 * size * detail ** 2), w, h)
    const rim = reader(kept(picture, 'rim', size, () => blur(there, w, h, 3 * size * detail)), w, h)
    const here = reader(there, w, h)
    const shadow = reader(kept(picture, 'shadow', size, () => softened(tone, picture, 8 * size * detail)), w, h)
    const pitch = 15 * size * detail
    const half = (0.8 + 1.9 * weight) * Math.sqrt(size) * detail * FINE
    const round = (sx: number, sy: number) => {
      const field = new Float32Array(body.length)
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) field[y * w + x] = ((x + ox) * sx + (y + oy) * sy + 0.55 * body[y * w + x]) / pitch
      return lines(field, w, h)
    }
    const [one, two] = kept(picture, 'hatching', size, () => [round(0.5, 0.75), round(-0.8, 0.45)])
    const hatch = (at: typeof one, x: number, y: number, value: number, from: number) => {
      const deep = smooth(from, from + 0.3, value)
      return deep ? at(x, y, half * (0.5 + 0.6 * deep)) : 0
    }
    return {
      within: true,
      ink: (x, y) => {
        const a = here(x, y)
        if (!a) return 0
        const pen = clamp((edge(x, y) - line - 0.004) * 40)
        const outline = picture.alone ? clamp((0.72 + 0.24 * weight - rim(x, y)) * 6) : 0
        const s = shadow(x, y)
        return a * Math.max(pen, outline, hatch(one, x, y, s, 0.8 - 0.62 * weight), hatch(two, x, y, s, 1.12 - 0.6 * weight))
      },
    }
  },
  /** A net round the subject's body, seen from a little above and aside: what flat cuts through a round body look like. */
  wire({ picture, weight, size }) {
    const { w, h, ox, oy, body, tone, there, detail } = picture
    const pitch = 40 * size * detail
    const relief = kept(picture, 'relief', 0, () => softened(tone, picture, 9 * detail))
    const [one, two] = kept(picture, 'net', size, () => {
      const across = new Float32Array(body.length)
      const down = new Float32Array(body.length)
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
        const at = y * w + x
        const z = body[at]
        across[at] = ((x + ox) * 0.88 + 0.48 * z) / pitch
        down[at] = ((y + oy) * 0.82 + 0.58 * z) / pitch
      }
      return [lines(across, w, h), lines(down, w, h)]
    })
    const [here, dark, rim] = [reader(there, w, h), reader(relief, w, h), reader(kept(picture, 'rim', 0, () => blur(there, w, h, 2.4 * detail)), w, h)]
    return {
      within: true,
      ink: (x, y) => {
        const a = here(x, y)
        if (!a) return 0
        const half = (0.5 + (0.7 + 3.4 * dark(x, y) ** 1.3) * weight * 1.5) * detail * FINE
        return a * Math.max(one(x, y, half), two(x, y, half), picture.alone ? clamp((0.68 + 0.25 * weight - rim(x, y)) * 6) : 0)
      },
    }
  },
  /** Lines of one height, over the light and the body of the picture; every fourth is heavier, as on a map. */
  contour({ picture, weight, size }) {
    const { w, h, tone, body, there, detail, alone } = picture
    const full = 260 * detail
    const [at, height] = kept(picture, 'land', size, () => {
      const land = softened(mapped(tone, (t, i) => (alone ? 0.55 * t + 0.8 * Math.min(1, body[i] / full) : t)), picture, 12 * size * detail)
      const field = mapped(land, (v) => (v * 16) / size)
      return [lines(field, w, h), reader(field, w, h)]
    })
    const [here, dark, rim] = [reader(there, w, h), reader(kept(picture, 'dark', 0, () => softened(tone, picture, 10 * detail)), w, h), reader(kept(picture, 'rim', 0, () => blur(there, w, h, 2.4 * detail)), w, h)]
    return {
      within: true,
      ink: (x, y) => {
        const a = here(x, y)
        if (!a) return 0
        const heavy = Math.round(height(x, y)) % 4 ? 1 : 2.1
        return a * Math.max(at(x, y, (0.45 + (0.7 + 1.9 * dark(x, y)) * weight * 1.3) * heavy * detail * FINE), alone ? clamp((0.68 + 0.25 * weight - rim(x, y)) * 6) : 0)
      },
    }
  },
  /** Round dots on a turned grid, large enough to be seen as dots. */
  dots(setting) {
    const { picture, size, coloured } = setting
    const { w, h, ox, oy, detail } = picture
    const pitch = 18 * size * detail * FINE
    const value = between(softened(weighed(setting, 0.12), picture, 3 * size * detail), w, h)
    const [c, s] = [Math.cos(0.42), Math.sin(0.42)]
    const [left, top] = [ox * FINE, oy * FINE]
    // Every grid point that can reach this part.
    const corners = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => [((x * FINE + left) * c + (y * FINE + top) * s) / pitch, ((y * FINE + top) * c - (x * FINE + left) * s) / pitch])
    const [i0, j0] = [0, 1].map((k) => Math.floor(Math.min(...corners.map((at) => at[k]))) - 2)
    const [cols, rows] = [0, 1].map((k) => Math.ceil(Math.max(...corners.map((at) => at[k]))) + 3 - [i0, j0][k])
    const radius = new Float32Array(cols * rows).fill(-9)
    const unit = new Int32Array(cols * rows)
    const share = between(kept(picture, 'share', 0, () => blur(picture.there, w, h, 2 * detail)), w, h)
    for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) {
      const [u, v] = [(i + i0 + 0.5) * pitch, (j + j0 + 0.5) * pitch]
      const [x, y] = [u * c - v * s - left, u * s + v * c - top]
      if (x < -pitch || y < -pitch || x > w * FINE + pitch || y > h * FINE + pitch || share(x, y) < 0.35) continue
      const t = value(x, y)
      const at = j * cols + i
      if (t >= 0.03) radius[at] = Math.sqrt(t) * (0.42 + 0.26 * setting.weight) * pitch
      unit[at] = (clamp(y / FINE, 0, h - 1) | 0) * w + (clamp(x / FINE, 0, w - 1) | 0)
    }
    let found = 0
    return {
      ink: (x, y) => {
        const u = ((x + left) * c + (y + top) * s) / pitch - i0 - 0.5
        const v = ((y + top) * c - (x + left) * s) / pitch - j0 - 0.5
        const [i, j] = [Math.floor(u), Math.floor(v)]
        const [fu, fv] = [u - i, v - j]
        const at = j * cols + i
        let most = -9
        for (let k = 0; k < 4; k += 1) {
          const dot = at + (k & 1) + (k >> 1) * cols
          if (radius[dot] < 0) continue
          const far = radius[dot] - Math.sqrt((fu - (k & 1)) ** 2 + (fv - (k >> 1)) ** 2) * pitch
          if (far > most) [most, found] = [far, dot]
        }
        return clamp(most + 0.5)
      },
      // Asked right after `ink` for the same pixel.
      from: () => unit[found],
      ...(coloured && { rgb: softColors(picture, 4 * size * detail) }),
    }
  },
  /** Sand: grains of one size, the more the darker. */
  grain(setting) {
    const { picture, size, seed } = setting
    const { w, h, ox, oy, detail } = picture
    const [left, top] = [ox * FINE, oy * FINE]
    const value = reader(blur(weighed(setting, 0.14), w, h, 1.5 * detail), w, h)
    const side = Math.max(1, 2.4 * size * detail * FINE)
    return {
      ink: (x, y) => {
        const asked = value(x, y)
        // Too little for a grain, whatever its lot.
        if (asked < 0.029) return 0
        const t = asked ** 1.25
        return t > 0.012 && speck(Math.floor((x + left) / side), Math.floor((y + top) / side), seed) < t ? 1 : 0
      },
    }
  },
  /** An old screen: every cell on or off, by a square of 64 steps. */
  dither(setting) {
    const { picture, size, coloured } = setting
    const side = Math.max(1, Math.round(6 * size * picture.detail))
    const grid = cells(weighed(setting, 0.1), picture, side)
    const { cols, mean, share, left, top } = grid
    const [first, above] = [Math.floor(picture.ox / side), Math.floor(picture.oy / side)]
    return {
      ink: (x, y) => {
        const [i, j] = [Math.floor((x / FINE + left) / side), Math.floor((y / FINE + top) / side)]
        const at = j * cols + i
        return share[at] >= 0.5 && mean[at] > BAYER[(j + above) & 7][(i + first) & 7] ? 1 : 0
      },
      from: middle(picture, grid, side),
      ...(coloured && { rgb: softColors(picture, side / 2) }),
    }
  },
  /** Large squares in a few steps of ink. */
  pixel(setting) {
    const { picture, size, coloured } = setting
    const side = Math.max(2, Math.round(28 * size * picture.detail))
    const grid = cells(weighed(setting, 0.12), picture, side)
    const { cols, mean, share, left, top } = grid
    const soft = coloured ? softColors(picture, side / 3).slice() : undefined
    if (soft) for (let i = 0; i < soft.length; i += 3) tint(soft, i, (picture.onDark ? setting.weight - 0.5 : 0.5 - setting.weight) * 0.9)
    const cell = (x: number, y: number) => Math.floor((y / FINE + top) / side) * cols + Math.floor((x / FINE + left) / side)
    return {
      ink: (x, y) => (share[cell(x, y)] >= 0.5 ? 1 : 0),
      from: middle(picture, grid, side),
      ...(soft
        ? { rgb: soft }
        : { depth: mapped(picture.tone, (_, i) => Math.min(5, 1 + Math.floor(mean[cell((i % picture.w) * FINE, Math.floor(i / picture.w) * FINE)] * 5)) / 5) }),
    }
  },
  /** The words' own characters, the ones with the most strokes where it is darkest. */
  type(setting) {
    const { picture, size, chars, font, coloured } = setting
    const side = Math.max(3, Math.round(28 * size * picture.detail))
    const fine = side * FINE
    const grid = cells(weighed(setting, 0.12), picture, side)
    const { cols, mean, share, left, top } = grid
    const stamps = chars.flatMap((char) => {
      const outline = font?.outline(char)
      if (!outline) return []
      const { x1, y1, x2, y2 } = outline.bbox
      // One scale for all, so a stroke is as thick in each; only a wide one is made to fit.
      const scale = Math.min((fine * 0.98) / font!.unitsPerEm, (fine * 0.94) / Math.max(x2 - x1, y2 - y1))
      const { coverage } = sampleCoverage(flattenPath(outline.commands), { cols: fine, rows: fine, cell: 1 / scale, originX: (x1 + x2) / 2 - fine / 2 / scale, originY: (y1 + y2) / 2 - fine / 2 / scale }, 3)
      return [{ coverage, ink: coverage.reduce((sum, v) => sum + v, 0) / coverage.length }]
    })
    stamps.sort((a, b) => a.ink - b.ink)
    const count = stamps.length
    return {
      ink: (x, y) => {
        const [px, py] = [x + left * FINE, y + top * FINE]
        const [i, j] = [Math.floor(px / fine), Math.floor(py / fine)]
        const at = j * cols + i
        if (!count || share[at] < 0.45 || mean[at] < 0.04) return 0
        return stamps[Math.min(count - 1, Math.floor(mean[at] * count))].coverage[(py - j * fine) * fine + px - i * fine]
      },
      from: middle(picture, grid, side),
      ...(coloured && { rgb: softColors(picture, side / 3) }),
    }
  },
}

export function drawKind(kind: Kind, setting: Setting) {
  const { made } = setting.picture
  // Only the fields of one texture are held.
  if (made.get('kind')?.by !== kind) made.clear()
  made.set('kind', { by: kind, value: undefined })
  return DRAW[kind](setting)
}

/** How far, in units, a texture looks past its own place: a part is drawn with this much round it. */
export const REACH = 60

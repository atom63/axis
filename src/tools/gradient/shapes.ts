import type { Rng } from '../../engine/rng'
import { lightness, linear, ramp, STEPS, type GradientColors } from './colors'
import { coarse, noiseFrom, read, type Coarse } from './field'
import { drawTube } from './tube'

/*
 * Every shape answers one question for each pixel: how far along the colours is it. The grain is added to that number
 * and not to the picture, so it is coarse where the colours change and faint where they do not.
 *
 * Places are in short sides from the middle of the page, already turned and scaled.
 */

export interface Setting {
  /** The picture in pixels, and what one short side is. */
  w: number
  h: number
  unit: number
  /** Where a pixel is, in short sides: turned by the direction, divided by the size. */
  place: { cos: number; sin: number; size: number }
  colors: GradientColors
  bend: number
  /** How far the grain moves the number, about 0 to 2. */
  grain: number
  /** The way round the loop, 0 to 1. */
  flow: number
  rng: Rng
}

/** Writes one pixel in linear light: its place, its pixel and its grain. */
export type Paint = (out: Float32Array, x: number, y: number, px: number, py: number, grain: number) => void

const TAU = Math.PI * 2
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const smooth = (a: number, b: number, v: number) => {
  const u = clamp((v - a) / (b - a))
  return u * u * (3 - 2 * u)
}
const bell = (v: number, width: number) => Math.exp(-((v / width) ** 2))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** The place in a ramp, as the index of its first number. */
const LAST = STEPS
const at = (t: number) => ((t < 0 ? 0 : t > 1 ? 1 : t) * LAST | 0) * 3

/** A field over the page, asked by place. */
const over = ({ w, h, unit, place: { cos, sin, size } }: Setting, value: (x: number, y: number) => number): Coarse =>
  coarse(w, h, (px, py) => {
    const x = (px - w / 2) / unit
    const y = (py - h / 2) / unit
    return value((x * cos + y * sin) / size, (y * cos - x * sin) / size)
  })

/** Discs far larger than the page, one over the other: the colours run in from each edge, and light lies on it. */
function arc({ colors, bend, grain, flow, rng, unit, place }: Setting): Paint {
  const body = ramp(colors.stops)
  const ground = ramp([colors.ground, colors.stops[colors.stops.length - 1]])
  const light = linear(lightness(colors.ground) > 0.6 ? '#ffffff' : '#fff8ea')
  const dark = lightness(colors.ground) < 0.6
  const nested = rng.chance(0.5)
  const side = rng.chance(0.5) ? 1 : -1
  const up = rng.chance(0.5) ? 1 : -1
  const discs = Array.from({ length: nested ? 3 : 2 }, (_, k) => {
    const jitter = [rng.next() - 0.5, rng.next() - 0.5, rng.next() - 0.5]
    // Nested: each rises further from the head of the page than the next. Facing: two that all but touch.
    const [angle, edge, r] = nested
      ? [Math.PI / 2 + side * (0.28 - 0.22 * k) + jitter[0] * 0.2, 0.24 - 0.33 * k + jitter[1] * 0.08, lerp(2.4, 0.75, bend) * (1 + jitter[2] * 0.3)]
      : [side * (k ? 2.5 : -0.62) + jitter[0] * 0.3, -0.05 - 0.04 * k + jitter[1] * 0.06, lerp(2, 0.62, bend) * (1.05 + jitter[2] * 0.3)]
    const sway = 0.035 * Math.sin(TAU * (flow + k / 3))
    const nx = Math.cos(angle)
    const ny = Math.sin(angle) * up
    // The middle lies against the way the edge looks.
    return { cx: nx * (edge + sway - r), cy: ny * (edge + sway - r), r, depth: Math.min(r * 0.95, nested ? 0.5 : 0.78), sx: -ny * side * up, sy: nx * side * up }
  })
  const edge = 1 / unit / place.size
  return (out, x, y, _px, _py, g) => {
    const n = g * grain
    const under = at(clamp(0.03 + 0.14 * (y + 0.67)) + n * 0.03)
    let r = ground[under]
    let gr = ground[under + 1]
    let b = ground[under + 2]
    for (const disc of discs) {
      const dx = x - disc.cx
      const dy = y - disc.cy
      const d = disc.r - Math.sqrt(dx * dx + dy * dy)
      if (d < -0.4) continue
      if (d < edge) {
        const shade = 1 - (dark ? 0.5 : 0.12) * Math.exp(Math.min(0, d) / 0.09)
        r *= shade
        gr *= shade
        b *= shade
      }
      const cover = smooth(-edge, edge, d + n * edge * 0.6)
      if (!cover) continue
      const depth = d < 0 ? 0 : d
      const i = at(Math.pow(Math.min(1, depth / disc.depth), 0.8) + n * 0.04)
      const wide = 0.012 + 0.05 * smooth(-0.6, 0.6, dx * disc.sx + dy * disc.sy)
      const rim = depth > 5 * wide ? 0 : clamp(Math.exp(-Math.pow(depth / wide, 1.3) + n * 0.22)) * 0.92
      r = lerp(r, lerp(body[i], light[0], rim), cover)
      gr = lerp(gr, lerp(body[i + 1], light[1], rim), cover)
      b = lerp(b, lerp(body[i + 2], light[2], rim), cover)
    }
    out[0] = r
    out[1] = gr
    out[2] = b
  }
}

/** The colours over and over across the page, in bands that bend, open and close. */
function bands(setting: Setting): Paint {
  const { colors, bend, grain, flow, rng } = setting
  const ring = [colors.ground, colors.ground, ...colors.stops, colors.ground]
  // The ground takes two shares, so there is somewhere to rest and somewhere to set type.
  const colorsRound = ramp(ring)
  const start = rng.next()
  const lean = (rng.next() - 0.5) * 1.4 - 0.6
  const noise = noiseFrom(rng)
  const warp = bend * 0.78
  const field = over(setting, (x, y) => {
    const u = x * Math.cos(lean) + y * Math.sin(lean)
    const v = y * Math.cos(lean) - x * Math.sin(lean)
    const n = noise(u * 1.5 + 7, v * 1.1 + 9)
    const m = noise(u * 2.6 + 3 + n * 0.8, v * 1.6 + 24)
    return start + 1.85 * (v + warp * (n + 0.3 * m)) * (1 + 0.24 * noise(u * 1.1 + 40, v * 1.3 + 6))
  })
  return (out, _x, _y, px, py, g) => {
    const t = read(field, px, py) + flow + g * grain * 0.018
    const i = at(t - Math.floor(t))
    out[0] = colorsRound[i]
    out[1] = colorsRound[i + 1]
    out[2] = colorsRound[i + 2]
  }
}

const ALONG = 160
const ACROSS = 1024

/** Bundles of fine threads that sway, gather and spread: light on a dark ground, ink on a light one. */
function silk({ w, h, colors, bend, grain, flow, rng }: Setting): Paint {
  const ink = lightness(colors.ground) > 0.6
  const wide = w > h
  const ground = linear(colors.ground)
  const hues = ramp(colors.stops)
  const swing = lerp(0.04, 0.4, bend)
  const pace = 2.6 + rng.next() * 0.5
  const from = rng.next() * TAU
  const side = rng.chance(0.5) ? 1 : -1
  const waist = 2.1 + rng.next() * 0.5
  const pinch = rng.next() * Math.PI
  const noise = noiseFrom(rng)
  const turn = [Math.cos(TAU * flow) * 0.22, Math.sin(TAU * flow) * 0.22]
  const REACH = 2.4 // Along, in short sides from the middle: past the corner of the longest page at half the size.
  const bundles = Array.from({ length: 5 }, (_, k) => {
    // The threads of a bundle on a table: along it and across it.
    const threads = new Float32Array((ALONG + 1) * (ACROSS + 1))
    const hue = new Float32Array((ALONG + 1) * (ACROSS + 1))
    const middle = new Float32Array(ALONG + 1)
    const width = new Float32Array(ALONG + 1)
    for (let i = 0; i <= ALONG; i += 1) {
      const u = (i / ALONG - 0.5) * 2 * REACH
      middle[i] = swing * Math.sin(u * pace + from + 0.14 * k + 0.12 * Math.sin(TAU * flow)) * side + (k - 2) * 0.03
      width[i] = 0.07 + 0.3 * Math.pow(Math.sin(u * waist + pinch - 0.1 * k + 0.1 * Math.cos(TAU * flow)) ** 2 + 0.03, 0.6)
      for (let j = 0; j <= ACROSS; j += 1) {
        const v = (j / ACROSS - 0.5) * 2.6
        const thick = Math.exp(-((Math.abs(v) * 1.15) ** 4))
        if (thick < 0.002) continue
        let s = 0
        for (const [f, share, slow] of THREADS) s += share * noise(v * f + k * 11 + 3 + turn[0], u * slow + k * 5 + turn[1])
        const cell = i * (ACROSS + 1) + j
        threads[cell] = thick * (0.1 + 0.9 * Math.pow(clamp(0.5 + s * 0.75), 2.2))
        hue[cell] = 0.5 + 0.5 * v + 0.35 * noise(v * 2.2 + k * 3 + 30, u * 0.9 + 2) + (k - 2) * 0.06
      }
    }
    return { threads, hue, middle, width }
  })
  return (out, acrossPage, downPage, _px, _py, g) => {
    // The bundles run the long way of the page.
    const [x, y] = wide ? [downPage, acrossPage] : [acrossPage, downPage]
    const n = g * grain
    const along = clamp(y / REACH / 2 + 0.5) * ALONG
    const i = Math.min(ALONG - 1, along | 0)
    const a = along - i
    let r = ink ? 1 : 0
    let gr = r
    let b = r
    for (const { threads, hue, middle, width } of bundles) {
      const v = (x - lerp(middle[i], middle[i + 1], a)) / lerp(width[i], width[i + 1], a)
      const across = (v / 2.6 + 0.5) * ACROSS
      if (across < 0 || across >= ACROSS) continue
      const j = across | 0
      const c = across - j
      const cell = i * (ACROSS + 1) + j
      const next = cell + ACROSS + 1
      const thread = lerp(lerp(threads[cell], threads[cell + 1], c), lerp(threads[next], threads[next + 1], c), a)
      if (thread < 0.002) continue
      const color = at(lerp(lerp(hue[cell], hue[cell + 1], c), lerp(hue[next], hue[next + 1], c), a) + n * 0.03)
      if (ink) {
        const cover = clamp(thread * (1.15 + n * 0.12))
        r *= 1 - cover * (1 - hues[color])
        gr *= 1 - cover * (1 - hues[color + 1])
        b *= 1 - cover * (1 - hues[color + 2])
      } else {
        const lit = thread * (1.55 + n * 0.16)
        r += hues[color] * lit
        gr += hues[color + 1] * lit
        b += hues[color + 2] * lit
      }
    }
    out[0] = ink ? ground[0] * r : 1 - (1 - ground[0]) * Math.exp(-r)
    out[1] = ink ? ground[1] * gr : 1 - (1 - ground[1]) * Math.exp(-gr)
    out[2] = ink ? ground[2] * b : 1 - (1 - ground[2]) * Math.exp(-b)
  }
}
/** How fine the threads are across, how strong, and how fast they change along. */
const THREADS = [[3, 1, 0.5], [8, 0.8, 0.85], [21, 0.55, 1.2], [55, 0.28, 1.55]] as const

/** Light over what is under it: a sheet that covers some of it, and its bright edge. */
function lit(under: number, light: number, cover: number, glow: number) {
  const sheet = under * (1 - cover * 0.55) + light * cover
  const edge = light * 1.2 + 0.25
  return 1 - (sheet > 1 ? 0 : 1 - sheet) * (1 - (edge > 1 ? 1 : edge) * glow * 0.75)
}

/** Sheets of light over each other: each has one bright edge and goes out behind it. */
function fold({ colors, bend, grain, flow, rng, unit, place }: Setting): Paint {
  const paper = lightness(colors.ground) > 0.6
  const { stops } = colors
  const ground = ramp([colors.ground, paper ? colors.ground : stops[stops.length >> 1]])
  const first = rng.int(0, stops.length - 1)
  const side = rng.chance(0.5) ? 1 : -1
  const soft = noiseFrom(rng)
  const sheets = Array.from({ length: rng.int(3, 4) }, (_, k) => {
    const color = stops[(first + k * 2) % stops.length]
    const next = stops[(first + k * 2 + 1) % stops.length]
    const angle = side * (k % 2 ? -1 : 1) * (0.3 + rng.next() * 0.45) + 0.05 * Math.sin(TAU * (flow + k / 4))
    return {
      px: (rng.next() - 0.5) * 0.4,
      py: -0.5 + k * 0.29 + (rng.next() - 0.5) * 0.14 + 0.03 * Math.cos(TAU * (flow + k / 4)),
      cos: Math.cos(angle),
      sin: Math.sin(angle),
      curve: (rng.next() < 0.5 ? -1 : 1) * lerp(0, 0.42, bend) * (0.6 + rng.next() * 0.6),
      fall: 0.4 + rng.next() * 0.16,
      open: (rng.next() - 0.5) * 0.8,
      colors: paper ? ramp([color, '#ffffff'], [0, 0.85]) : ramp([color, next, colors.ground], [0, 0.4, 1]),
      row: k * 7,
    }
  })
  const edge = 1.4 / unit / place.size
  return (out, x, y, _px, _py, g) => {
    const n = g * grain
    const under = at(paper ? 0 : 0.12 + 0.2 * (y + 0.67) + n * 0.03)
    let r = ground[under]
    let gr = ground[under + 1]
    let b = ground[under + 2]
    for (const s of sheets) {
      const dx = x - s.px
      const dy = y - s.py
      const u = dx * s.cos + dy * s.sin
      const d = dy * s.cos - dx * s.sin - s.curve * u * u
      if (d <= -edge) continue
      const inside = smooth(-edge, edge, d)
      const back = Math.max(0, d)
      const fade = Math.exp((-back / Math.max(0.1, s.fall * (1 + s.open * u))) * (1 + n * 0.1))
      const i = at(1 - fade + u * 0.2 + n * 0.05)
      const glow = back < 0.3 ? inside * (0.9 * Math.exp(-back / 0.01) + 0.35 * Math.exp(-back / 0.045)) * clamp(0.65 + 1.1 * soft(u * 2 + 4, s.row), 0.12, 1) : 0
      const cover = inside * fade * (paper ? 1 : 0.74)
      const { colors: own } = s
      if (paper) {
        r = lerp(r * (1 - cover * (1 - own[i])), 1, glow * 0.5)
        gr = lerp(gr * (1 - cover * (1 - own[i + 1])), 1, glow * 0.5)
        b = lerp(b * (1 - cover * (1 - own[i + 2])), 1, glow * 0.5)
      } else {
        r = lit(r, own[i], cover, glow)
        gr = lit(gr, own[i + 1], cover, glow)
        b = lit(b, own[i + 2], cover, glow)
      }
    }
    out[0] = r
    out[1] = gr
    out[2] = b
  }
}

/** A surface of liquid metal: its slope says which of the studio's lamps it shows. */
function metal(setting: Setting): Paint {
  const { colors, bend, grain, flow, rng } = setting
  // One colour stands apart, as the light of a window; the others are the metal, from dark to light.
  const [tint, ...rest] = [...colors.stops].sort((a, b) => hueApart(b, colors.stops) - hueApart(a, colors.stops))
  const steps = [...rest].sort((a, b) => lightness(a) - lightness(b))
  const low = lightness(steps[0]) > 0.35 ? [shade(steps[0], 0.16)] : []
  const high = lightness(steps[steps.length - 1]) < 0.93 ? ['#fffdf6'] : []
  const body = ramp([...low, ...steps, ...high])
  const window_ = ramp([shade(tint, 0.35), tint, '#ffffff'], [0, 0.6, 1])
  const noise = noiseFrom(rng)
  const [ox, oy, way] = [rng.next() * 40, rng.next() * 40, rng.next() * TAU]
  // The more it folds, the more a step moves it.
  const sway = 0.16 / (1 + 4 * bend)
  const [wx, wy] = [Math.cos(TAU * flow) * sway, Math.sin(TAU * flow) * sway]
  const warp = 0.35 + 1.3 * bend
  const deep = (x: number, y: number) => {
    const px = (x * Math.cos(way) + y * Math.sin(way)) * 1.38 + ox
    const py = (y * Math.cos(way) - x * Math.sin(way)) * 0.98 + oy
    const a = noise(px * 0.6 + wx, py * 0.6 + wy)
    const b = noise(px * 0.6 + 9 - wy, py * 0.6 + 14 + wx)
    const c = noise(px * 0.7 + warp * a, py * 0.7 + 21 + warp * b)
    const d = noise(px * 0.7 + 33 + warp * b, py * 0.7 + 8 + warp * a)
    return noise(px * 0.6 + 17 + warp * c, py * 0.6 + warp * d)
  }
  const E = 0.002
  const relief = 0.62 / (2 * E)
  const slopeX = over(setting, (x, y) => (deep(x - E, y) - deep(x + E, y)) * relief)
  const slopeY = over(setting, (x, y) => (deep(x, y - E) - deep(x, y + E)) * relief)
  return (out, _x, _y, px, py, g) => {
    const sx = read(slopeX, px, py)
    const sy = read(slopeY, px, py)
    const nz = 2 / (sx * sx + sy * sy + 1)
    const rx = sx * nz
    const ry = sy * nz
    const shine = 0.04 + 0.38 * smooth(-0.9, 0.9, ry + 0.5 * rx) + 0.95 * bell(ry + 0.62 + 0.25 * rx, 0.17) + 0.55 * bell(ry - 0.55 + 0.3 * rx, 0.1) + 0.35 * bell(rx - 0.8, 0.14)
    const i = at(shine + g * grain * 0.03)
    const j = at(shine * 0.8 + 0.2 + g * grain * 0.03)
    const seen = bell(rx + 0.55, 0.22) * bell(ry - 0.1, 0.5) * 0.85
    for (let c = 0; c < 3; c += 1) out[c] = lerp(body[i + c], window_[j + c], seen)
  }
}

const rgb = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16))
const shade = (hex: string, by: number) => `#${rgb(hex).map((c) => Math.round(c * by).toString(16).padStart(2, '0')).join('')}`
/** How far a colour's hue is from the others', stronger colours counting more. */
function hueApart(hex: string, all: string[]) {
  const tone = (color: string) => {
    const [r, g, b] = rgb(color)
    return [r - (g + b) / 2, ((g - b) * Math.sqrt(3)) / 2]
  }
  const [a, b] = tone(hex)
  return all.reduce((sum, other) => sum + Math.max(0, -(a * tone(other)[0] + b * tone(other)[1])), 0) + Math.hypot(a, b) * 0.01
}

export const SHAPES = { arc, bands, silk, tube: drawTube, fold, metal } satisfies Record<string, (setting: Setting) => Paint>
export type Shape = keyof typeof SHAPES

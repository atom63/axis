import type { Rng } from '../../engine/rng'
import { toolRng } from '../seed'
import type { ThornKind } from './kinds'
import type { Knot, Stroke, Strokes } from './solid'

/* Liquid metal: thorns that grow from a ring, a knot, a ball or a bar. Each is a set of strokes that taper to a point. */

export interface ThornNumbers {
  /** How many thorns, 0 to 1. */
  dense: number
  /** How thick, and how long, as shares of the usual. */
  weight: number
  long: number
  rng: Rng
  /** Pieces a thorn is made of: more of them for a finer grid. */
  steps: number
}

/** Points of the grid along the longer side: more for the thin ones, which take little room. */
export const THORN_CELLS: Record<ThornKind, number> = { ring: 230, knot: 220, burr: 200, flare: 300, corner: 230, crest: 240, frame: 290, vine: 300 }

const TAU = Math.PI * 2
type Point = [number, number, number]

interface Grown {
  strokes: Stroke[]
  melt: number
  /** Round through and through, where the others are flattened and ridged. */
  round?: true
}

const path = (pieces: number, at: (t: number) => Knot): Stroke => Array.from({ length: pieces + 1 }, (_, i) => at(i / pieces))

interface Horn {
  from: Point
  /** Where it heads in the plane, and how it bends on its way. */
  angle: number
  long: number
  thick: number
  bend: number
  /** Above 1 it bends late, near the tip. */
  late?: number
  /** Out of the plane. */
  lift?: number
}

/** Thick at the root, a little belly, then a point. */
function horn(steps: number, { from: [x, y, z], angle, long, thick, bend, late = 1, lift = 0 }: Horn): Stroke {
  const stroke: Stroke = []
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps
    stroke.push([x, y, z, thick * (1 - t) ** 0.9 * (0.8 + 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.5)))])
    const heading = angle + bend * t ** late
    const rise = lift * (1 - t * 0.7)
    x += (Math.cos(heading) * Math.cos(rise) * long) / steps
    y += (Math.sin(heading) * Math.cos(rise) * long) / steps
    z += (Math.sin(rise) * long) / steps
  }
  return stroke
}

/** Where a stroke is at `t`, how thick, and where it heads. */
function on(stroke: Stroke, t: number) {
  const i = Math.min(stroke.length - 2, Math.round(t * (stroke.length - 1)))
  const [a, b] = [stroke[i], stroke[i + 1]]
  return { at: [a[0], a[1], a[2]] as Point, thick: a[3], angle: Math.atan2(b[1] - a[1], b[0] - a[0]) }
}

const moved = (strokes: Stroke[], move: (x: number, y: number, z: number) => Point) => strokes.map((stroke) => stroke.map(([x, y, z, r]): Knot => [...move(x, y, z), r]))

type Grow = (numbers: ThornNumbers & { curl: number; many: (from: number, to: number) => number; grow: (horn: Horn) => Stroke }) => Grown

const GROWN: Record<ThornKind, Grow> = {
  corner: ({ rng, long, curl, many, grow }) => {
    const branches = many(1, 4)
    const strokes: Stroke[] = []
    for (const side of [0, 1]) {
      const main = grow({ from: [0, 0, 0], angle: -0.16 + rng.float(-0.06, 0.06), long: 1.7, thick: 0.1, bend: rng.float(0.3, 0.5) * curl, late: 1.6, lift: rng.float(-0.06, 0.12) })
      const own = [main, grow({ from: [0, 0, 0], angle: -1.9 + rng.float(-0.15, 0.15), long: 0.42 * long, thick: 0.07, bend: 0.9 * curl, lift: 0.3 })]
      for (let b = 0; b < branches; b += 1) {
        const root = on(main, 0.14 + (0.62 * (b + rng.float(0.1, 0.5))) / branches)
        const way = b % 2 ? -1 : 1
        own.push(grow({ from: root.at, angle: root.angle + way * 0.5, long: rng.float(0.55, 0.85) * (1 - b * 0.1) * long, thick: root.thick * 0.85, bend: way * rng.float(1, 1.7) * curl, lift: rng.float(-0.5, 0.5) }))
      }
      strokes.push(...(side ? moved(own, (x, y, z) => [y, x, z]) : own))
    }
    strokes.push(grow({ from: [0.05, 0.05, 0], angle: TAU / 8, long: 0.75 * long, thick: 0.1, bend: rng.float(-0.6, 0.6) * curl, lift: 0.35 }))
    return { strokes, melt: 0.13 }
  },
  crest: ({ rng, long, curl, many, grow }) => {
    const up = grow({ from: [0.16, 0, 0], angle: 0.95, long: 1.75, thick: 0.12, bend: -1.5 * curl, late: 0.9, lift: 0.18 })
    const low = grow({ from: [0.16, -0.03, 0], angle: -0.8, long: 1.35, thick: 0.1, bend: 1.7 * curl, late: 0.9, lift: -0.12 })
    const wing = [up, low]
    for (let i = many(1, 6) - 1; i >= 0; i -= 1) {
      const root = on(i % 2 ? low : up, 0.14 + i * 0.1)
      const way = i % 2 ? -1 : 1
      wing.push(grow({ from: root.at, angle: root.angle + way * 0.45, long: rng.float(0.55, 0.95) * long, thick: root.thick * 0.8, bend: way * rng.float(0.7, 1.5) * curl, lift: rng.float(-0.4, 0.5) }))
    }
    const tips = [1, -1].map((way) => grow({ from: [0, 0.18 * way, 0], angle: (way * TAU) / 4, long: 0.75 * long, thick: 0.085, bend: 0 }))
    const eye = path(40, (t) => [Math.cos(t * TAU) * 0.2, Math.sin(t * TAU) * 0.2, 0, 0.055])
    return { strokes: [...wing, ...moved(wing, (x, y, z) => [-x, y, z]), ...tips, eye], melt: 0.12 }
  },
  ring: ({ rng, long, curl, many, grow }) => {
    const count = Math.max(3, many(4, 13) + Math.round(rng.float(-1.4, 1.4)))
    const radius = rng.float(0.42, 0.78)
    const way = rng.chance(0.5) ? 1 : -1
    const beat = rng.pick([1, 2, 2, 3])
    const reach = rng.float(0.55, 0.9) * long
    const bend = rng.float(0.5, 1.7) * curl
    const lean = rng.float(0.3, 1.35)
    const lift = rng.float(0, 0.6)
    const inner = rng.float(0.2, 0.5) * long
    const less = rng.float(0.4, 0.75)
    const strokes = [path(72, (t) => [Math.cos(t * TAU) * radius, Math.sin(t * TAU) * radius, 0, 0.045 + 0.02 * Math.cos(t * TAU * count)])]
    for (let i = 0; i < count * beat; i += 1) {
      const a = (TAU * i) / (count * beat)
      const main = i % beat === 0
      const share = main ? 1 : less
      const up = lift * (i % 2 ? 1 : -1)
      strokes.push(grow({ from: [Math.cos(a) * radius, Math.sin(a) * radius, 0], angle: a + way * lean, long: reach * share * rng.float(0.9, 1.1), thick: 0.088 * share ** 0.6, bend: -way * bend, lift: up }))
      if (!main && beat === 3) continue
      const b = a + Math.PI / (count * beat)
      strokes.push(grow({ from: [Math.cos(b) * radius, Math.sin(b) * radius, 0], angle: b + Math.PI - way * 0.9, long: inner * (main ? 1 : 0.7), thick: 0.05, bend: way * 0.9 * curl, lift: -up }))
    }
    return { strokes, melt: 0.11 }
  },
  flare: ({ rng, dense, long, steps }) => {
    const arms = [4, 6, 8, 12][Math.min(3, Math.floor(dense * 4))]
    const less = rng.float(0.42, 0.66)
    const strokes = Array.from({ length: arms * 2 }, (_, i) => {
      const a = (TAU * i) / (arms * 2) + TAU / 4
      const main = i % 2 === 0 && (i * 2) % arms === 0
      const reach = main ? 1.25 : (i % 2 ? 0.34 : less) * long
      return path(steps, (t) => [Math.cos(a) * reach * t, Math.sin(a) * reach * t, 0, (0.3 / arms ** 0.55) * (i % 2 ? 0.55 : 1) * (1 - t) ** 1.7])
    })
    for (const way of [1, -1]) strokes.push(path(20, (t) => [0, 0, way * 0.5 * t, 0.1 * (1 - t) ** 1.6]))
    return { strokes, melt: 0.5 / arms }
  },
  knot: ({ rng, long, curl, many, grow }) => {
    const [p, q] = rng.pick([[2, 3], [3, 2], [2, 5], [3, 4]])
    const at = (t: number): Point => {
      const r = 0.62 + 0.26 * Math.cos(t * TAU * q)
      return [Math.cos(t * TAU * p) * r, Math.sin(t * TAU * p) * r, 0.26 * Math.sin(t * TAU * q)]
    }
    const strokes = [path(220, (t) => [...at(t), 0.07 + 0.018 * Math.sin(t * TAU * q * 2)])]
    const count = many(5, 20)
    for (let i = 0; i < count; i += 1) {
      const from = at((i + rng.float(-0.2, 0.2)) / count)
      strokes.push(grow({ from, angle: Math.atan2(from[1], from[0]) + rng.float(0.5, 1), long: rng.float(0.4, 0.7) * long, thick: 0.07, bend: -rng.float(0.6, 1.4) * curl, lift: (from[2] < 0 ? -1 : 1) * rng.float(0.1, 0.7) }))
    }
    return { strokes, melt: 0.07 }
  },
  burr: ({ rng, long, curl, many, steps }) => {
    const count = many(12, 46)
    const turn = rng.float(0, TAU)
    const strokes = [path(2, () => [0, 0, 0, 0.3])]
    for (let i = 0; i < count; i += 1) {
      const z = 1 - (2 * (i + 0.5)) / count
      const s = Math.sqrt(1 - z * z)
      // The golden angle lays them evenly over the ball.
      const a = i * 2.39996 + turn
      const reach = (i % 3 ? rng.float(0.35, 0.55) : rng.float(0.8, 1.05)) * long
      strokes.push(path(steps, (t) => {
        const k = 0.18 + reach * t
        const aside = 0.22 * curl * t * t * reach
        return [Math.cos(a) * s * k - Math.sin(a) * aside, Math.sin(a) * s * k + Math.cos(a) * aside, z * k, 0.105 * (1 - t) ** 1.4]
      }))
    }
    return { strokes, melt: 0.13, round: true }
  },
  frame: ({ rng, long, curl, many, grow }) => {
    const [wide, tall] = [1, 1.3]
    const count = many(1, 4)
    const quarter = [grow({ from: [wide, tall, 0], angle: TAU / 8, long: 0.5 * long, thick: 0.085, bend: rng.float(-0.6, 0.6) * curl, lift: 0.3 })]
    for (const upright of [false, true]) {
      // Drawn along x with the outside up, then laid on its own edge.
      const side = upright ? tall : wide
      const own = [path(40, (t) => [side * (1 - t), Math.sin(t * Math.PI) * 0.03, 0, 0.034 + 0.05 * (1 - t) ** 2])]
      for (let b = 0; b < count; b += 1) {
        const t = 0.06 + (0.6 * (b + rng.float(0, 0.5))) / count
        const way = b % 2 ? 1 : -1
        own.push(grow({ from: [side * (1 - t), 0, 0], angle: Math.PI + way * 0.55, long: rng.float(0.34, 0.6) * long * (1 - 0.12 * b), thick: 0.055, bend: way * rng.float(0.5, 1.1) * curl, lift: rng.float(-0.4, 0.4) }))
      }
      quarter.push(...moved(own, (x, y, z) => (upright ? [wide + y, x, z] : [x, tall + y, z])))
    }
    return { strokes: [[1, 1], [-1, 1], [1, -1], [-1, -1]].flatMap(([a, b]) => moved(quarter, (x, y, z) => [x * a, y * b, z])), melt: 0.08 }
  },
  vine: ({ rng, long, curl, many, grow }) => {
    const waves = rng.float(1.1, 1.9)
    const start = rng.float(0, TAU)
    const at = (t: number): Point => [(t * 2 - 1) * 1.7, Math.sin(t * TAU * waves + start) * 0.1, Math.cos(t * TAU * waves + start) * 0.1]
    const strokes = [path(90, (t) => [...at(t), 0.068 * Math.max(0, Math.sin(Math.PI * t)) ** 0.6])]
    const count = many(6, 20)
    for (let i = 0; i < count; i += 1) {
      const t = 0.07 + (0.86 * (i + rng.float(0.2, 0.8))) / count
      // They lean to the nearer end, in turn above and below.
      const [back, way] = t < 0.5 ? [Math.PI, i % 2 ? -1 : 1] : [0, i % 2 ? 1 : -1]
      strokes.push(grow({ from: at(t), angle: back + way * rng.float(0.6, 1), long: rng.float(0.35, 0.62) * long * (0.55 + 0.6 * Math.sin(Math.PI * t)), thick: 0.055, bend: way * rng.float(0.2, 0.9) * curl, lift: rng.float(-0.7, 0.7) }))
    }
    return { strokes, melt: 0.07 }
  },
}

export function thorns(kind: ThornKind, numbers: ThornNumbers): Strokes {
  const { rng, dense, weight, steps } = numbers
  // What the panel leaves to the seed: how much they curl, and how deep the thing is.
  const curl = rng.float(0.7, 1.35)
  const depth = rng.float(0.6, 0.95)
  const many = (from: number, to: number) => Math.round(from + (to - from) * dense)
  const { strokes, melt, round } = GROWN[kind]({ ...numbers, curl, many, grow: (one) => horn(steps, one) })
  const sink = round ? 1 : 0.35 + 0.65 * depth
  return {
    strokes: strokes.map((stroke) => stroke.map(([x, y, z, r]): Knot => [x, y, z * sink, r * weight])),
    melt,
    flat: round ? 1 : depth,
    ridge: round ? 2 : 1.74,
  }
}

/** The strokes of a seed. */
export const grown = (kind: ThornKind, { seed, seedBlend, ...numbers }: Omit<ThornNumbers, 'rng' | 'steps'> & { seed: number; seedBlend?: Parameters<typeof toolRng>[1] }): Strokes =>
  thorns(kind, { ...numbers, rng: toolRng(seed, seedBlend, (value) => value * 7433 + 29), steps: 36 })

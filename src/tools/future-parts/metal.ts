import type { Rng } from '../../engine/rng'
import { clamp, noise, smooth } from '../pieces/relief'
import { rgbaHref } from '../photo-print/png'
import { hexToRgb, mix } from '../sign-wall/colours'
import { loopsOf, many, TAU } from './draw'

/*
 * Liquid metal: thorns, stars and joints poured from a few tapering strokes that run into each other where they meet.
 * A part is first a field (how far each cell is from the nearest stroke), from which both its outline and its shine come.
 */

/** A stroke: where it goes and how thick it is there, in units of the part's short side. */
type Spine = { x: number; y: number; r: number }[]

/** One that starts thick, swells a little and ends in a point; `curl` is how far it turns on its way, `hook` how much of that comes late. */
function horn(x: number, y: number, angle: number, long: number, thick: number, curl: number, hook = 1): Spine {
  const STEPS = 22
  const spine: Spine = []
  for (let i = 0; i <= STEPS; i += 1) {
    const t = i / STEPS
    spine.push({ x, y, r: thick * (1 - t) ** 0.82 * (0.8 + 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.5))) })
    const turn = angle + curl * t ** hook
    x += (Math.cos(turn) * long) / STEPS
    y += (Math.sin(turn) * long) / STEPS
  }
  return spine
}
/** The stroke a share of the way along another, and the way it heads there. */
function along(spine: Spine, t: number) {
  const i = Math.min(spine.length - 2, Math.max(0, Math.round(t * (spine.length - 1))))
  return { ...spine[i], angle: Math.atan2(spine[i + 1].y - spine[i].y, spine[i + 1].x - spine[i].x) }
}

interface Pour {
  spines: Spine[]
  /** How far the strokes run into each other. */
  melt: number
  /** Taken out again, round: the eye of a ring. */
  holes?: { x: number; y: number; r: number }[]
  /** The left half is the right one in a mirror. */
  mirror?: true
}

export interface Casting { rng: Rng; dense: number; weight: number; run: number }

/** A thorn that grows out of a corner along both its sides. */
function corner({ rng, dense, weight, run }: Casting): Pour {
  const sway = Math.sin(run * TAU) * 0.16
  const spines: Spine[] = []
  const branches = many(1, 3, dense)
  for (const side of [0, 1]) {
    const own: Spine[] = []
    const main = horn(0.17, 0.17, -0.2 + rng.float(-0.06, 0.06), 0.86, 0.052 * weight, 0.42 + rng.float(-0.1, 0.1) + sway * 0.5, 1.6)
    own.push(main)
    for (let b = 0; b < branches; b += 1) {
      const from = along(main, 0.2 + (0.5 * (b + rng.float(0.1, 0.5))) / branches)
      const way = b % 2 ? -1 : 1
      own.push(horn(from.x, from.y, from.angle + way * 0.5, rng.float(0.26, 0.4) * (1 - b * 0.14), from.r * 0.86, way * (1 + rng.float(0, 0.6)) + sway, 1))
    }
    own.push(horn(0.17, 0.17, -1.9 + rng.float(-0.15, 0.15), 0.19, 0.036 * weight, 0.9 + sway, 1))
    spines.push(...own.map((spine) => (side ? spine.map(({ x, y, r }) => ({ x: y, y: x, r })) : spine)))
  }
  spines.push(horn(0.2, 0.2, TAU / 8, 0.36, 0.05 * weight, rng.float(-0.5, 0.5) + sway, 1))
  return { spines, melt: 0.075, holes: [{ x: 0.2, y: 0.2, r: 0.032 }] }
}

/** Two wings of thorns on either side of an eye, `wide` short sides across. */
function crest({ rng, dense, weight, run }: Casting, wide: number): Pour {
  const sway = Math.sin(run * TAU) * 0.14
  const spines: Spine[] = []
  const middle = wide / 2
  const feathers = many(2, 4, dense)
  const upper = horn(middle + 0.1, 0.5, -0.95, middle * 1.1, 0.085 * weight, 1.5 + sway, 0.9)
  const lower = horn(middle + 0.1, 0.52, 0.8, middle * 0.86, 0.072 * weight, -1.7 - sway, 0.9)
  spines.push(upper, lower)
  for (let i = 0; i < feathers; i += 1) {
    const from = along(i % 2 ? lower : upper, 0.16 + i * 0.13)
    const way = i % 2 ? 1 : -1
    spines.push(horn(from.x, from.y, from.angle + way * 0.45, rng.float(0.3, 0.46), from.r * 0.8, way * rng.float(-1.5, -0.9) + sway, 1))
  }
  spines.push(horn(middle, 0.42, -TAU / 4, 0.38, 0.05 * weight, 0, 1), horn(middle, 0.58, TAU / 4, 0.38, 0.05 * weight, 0, 1))
  // The eye: a ring the wings grow from.
  spines.push(Array.from({ length: 13 }, (_, i) => ({ x: middle + Math.sin((Math.PI * i) / 12) * 0.13, y: 0.5 - Math.cos((Math.PI * i) / 12) * 0.13, r: 0.03 * weight })))
  return { spines, melt: 0.07, holes: [{ x: middle, y: 0.5, r: 0.075 }], mirror: true }
}

/** A ring with hooks that all lean one way. */
function wreath({ rng, dense, weight, run }: Casting): Pour {
  const hooks = many(4, 9, dense)
  const r = 0.25
  const spines: Spine[] = [Array.from({ length: 41 }, (_, i) => ({ x: 0.5 + Math.cos((TAU * i) / 40) * r, y: 0.5 + Math.sin((TAU * i) / 40) * r, r: 0.022 * weight }))]
  const [long, curl] = [rng.float(0.27, 0.32), rng.float(1, 1.5)]
  for (let i = 0; i < hooks; i += 1) {
    const angle = (TAU * (i + run)) / hooks
    spines.push(horn(0.5 + Math.cos(angle) * r, 0.5 + Math.sin(angle) * r, angle + 1.25, long, 0.036 * weight, -curl, 1))
    const inner = angle + Math.PI / hooks
    spines.push(horn(0.5 + Math.cos(inner) * r, 0.5 + Math.sin(inner) * r, inner + Math.PI - 0.9, 0.15, 0.022 * weight, 0.9, 1))
  }
  return { spines, melt: 0.05 }
}

/** A star with long points and short ones between. */
function flare({ rng, dense, weight, run }: Casting): Pour {
  const long = dense > 0.66 ? 8 : dense > 0.33 ? 6 : 4
  const breath = Math.sin(run * TAU) * 0.045
  const spines: Spine[] = []
  const less = rng.float(0.4, 0.62)
  for (let i = 0; i < long * 2; i += 1) {
    const angle = (TAU * i) / (long * 2) - TAU / 4
    const upright = i % 2 === 0 && (i * 2) % long === 0
    const reach = i % 2 ? 0.49 * less * 0.62 + breath : upright ? 0.49 - Math.max(0, breath) : 0.49 * less - breath
    spines.push(Array.from({ length: 23 }, (_, k) => ({ x: 0.5 + (Math.cos(angle) * reach * k) / 22, y: 0.5 + (Math.sin(angle) * reach * k) / 22, r: (0.075 / long ** 0.7) * weight * (i % 2 ? 0.6 : 1) * (1 - k / 22) ** 1.5 })))
  }
  return { spines, melt: 0.16 / long }
}

/** Fine lines that swell where they cross, `wide` short sides across. */
function joints({ rng, dense, weight, run }: Casting, wide: number): Pour {
  const spines: Spine[] = []
  const [rows, columns] = [many(1, 3, dense), many(2, 5, dense)]
  const thin = 0.0055 * weight
  const beat = (at: number) => Math.sin(TAU * (run + at)) * 0.02 - Math.sin(TAU * at) * 0.02
  const ys = Array.from({ length: rows }, (_, i) => (i + 0.5 + rng.float(-0.16, 0.16)) / rows + beat(rng.next()))
  const xs = Array.from({ length: columns }, (_, i) => (wide * (i + 0.5 + rng.float(-0.24, 0.24))) / columns + beat(rng.next()))
  const line = (ax: number, ay: number, bx: number, by: number): Spine => Array.from({ length: 31 }, (_, i) => ({ x: ax + ((bx - ax) * i) / 30, y: ay + ((by - ay) * i) / 30, r: thin * Math.min(1, 0.5 + 6 * Math.min(i, 30 - i) / 30) }))
  for (const y of ys) spines.push(line(0.02, y, wide - 0.02, y))
  const drop = (x: number, y: number, reach: number): Spine => Array.from({ length: 17 }, (_, i) => ({ x, y: y + ((i - 8) / 8) * reach, r: 0.026 * weight * (1 - Math.abs(i - 8) / 8) ** 2.4 + thin * 0.5 }))
  const flat = (spine: Spine, x: number, y: number): Spine => spine.map((point) => ({ x: x + point.y - y, y: y + point.x - x, r: point.r }))
  for (const x of xs) {
    const [from, to] = [rng.chance(0.5) ? 0.02 : Math.max(0.02, ys[0] - 0.18), rng.chance(0.6) ? 0.98 : Math.min(0.98, ys[rows - 1] + 0.18)]
    spines.push(line(x, from, x, to))
    for (const y of ys) {
      const star = drop(x, y, rng.float(0.1, 0.19))
      spines.push(star, flat(star, x, y))
    }
  }
  return { spines, melt: 0.02 }
}

/** Blades round an open middle, like a saw on fire. */
function blaze({ rng, dense, weight, run }: Casting): Pour {
  const blades = many(6, 13, dense)
  const spines: Spine[] = []
  const curl = rng.float(1, 1.7)
  const fork = rng.float(0.35, 0.5)
  const thick = Math.min(0.045, 0.3 / blades) * weight
  const r = 0.13
  spines.push(Array.from({ length: 31 }, (_, i) => ({ x: 0.5 + Math.cos((TAU * i) / 30) * r, y: 0.5 + Math.sin((TAU * i) / 30) * r, r: 0.018 * weight })))
  for (let i = 0; i < blades; i += 1) {
    const angle = (TAU * (i + run)) / blades
    const main = horn(0.5 + Math.cos(angle) * r, 0.5 + Math.sin(angle) * r, angle - 0.6, 0.39, thick, curl, 1)
    const from = along(main, fork)
    spines.push(main, horn(from.x, from.y, from.angle - 0.8, 0.17, from.r * 0.75, 1.3, 1))
  }
  return { spines, melt: 0.045 }
}

/** Moved and sized so that its points end just inside the sheet and none is cut; `start` keeps it in the corner it grows from. */
function fitted(pour: Pour, wide: number, start = false): Pour {
  const EDGE = 0.012
  const points = pour.spines.flat()
  const [left, right] = pour.mirror ? [0, Math.max(...points.map(({ x, r }) => x + r))] : [Math.min(...points.map(({ x, r }) => x - r)), Math.max(...points.map(({ x, r }) => x + r))]
  const [top, foot] = [Math.min(...points.map(({ y, r }) => y - r)), Math.max(...points.map(({ y, r }) => y + r))]
  const from = pour.mirror ? wide / 2 : 0
  const size = Math.min((wide - from - EDGE - (from ? 0 : EDGE)) / (right - (from || left)), (1 - 2 * EDGE) / (foot - top))
  const [dx, dy] = from ? [from - from * size, 0.5 - ((top + foot) / 2) * size] : start ? [EDGE - left * size, EDGE - top * size] : [wide / 2 - ((left + right) / 2) * size, 0.5 - ((top + foot) / 2) * size]
  const moved = ({ x, y, r }: { x: number; y: number; r: number }) => ({ x: dx + x * size, y: dy + y * size, r: r * size })
  return { ...pour, melt: pour.melt * size, spines: pour.spines.map((spine) => spine.map(moved)), holes: pour.holes?.map(moved) }
}

export const METALS = { corner: { wide: 1, pour: (own: Casting) => fitted(corner(own), 1, true) }, crest: { wide: 2.1, pour: (own: Casting) => fitted(crest(own, 2.1), 2.1) }, wreath: { wide: 1, pour: (own: Casting) => wreath(own) }, flare: { wide: 1, pour: flare }, joints: { wide: 1.6, pour: (own: Casting) => joints(own, 1.6) }, blaze: { wide: 1, pour: blaze } } satisfies Record<string, { wide: number; pour: (own: Casting) => Pour }>
export type Metal = keyof typeof METALS

interface Field { width: number; height: number; cell: number; /** How deep inside a cell is, in cells; below nought outside. */ deep: Float32Array }

/** Cells along the short side: enough that the thinnest line is over one of them. */
const FINE = { corner: 460, crest: 340, wreath: 460, flare: 420, joints: 430, blaze: 420 } satisfies Record<Metal, number>

function fieldOf({ spines, melt, holes, mirror }: Pour, wide: number, fine: number): Field {
  const [width, height] = [Math.round(fine * wide), fine]
  const far = new Float32Array(width * height).fill(1)
  const from = mirror ? width >> 1 : 0
  for (const spine of spines) {
    // One stroke at a time and only round itself; further off than `melt` it changes nothing.
    const [left, top, right, foot] = spine.reduce(([a, b, c, d], { x, y, r }) => [Math.min(a, x - r), Math.min(b, y - r), Math.max(c, x + r), Math.max(d, y + r)], [Infinity, Infinity, -Infinity, -Infinity])
    for (let j = Math.max(0, Math.floor((top - melt) * fine)); j < Math.min(height, (foot + melt) * fine); j += 1) {
      for (let i = Math.max(from, Math.floor((left - melt) * fine)); i < Math.min(width, (right + melt) * fine); i += 1) {
        const [x, y] = [(i + 0.5) / fine, (j + 0.5) / fine]
        let near = Infinity
        for (let k = 1; k < spine.length; k += 1) {
          const [a, b] = [spine[k - 1], spine[k]]
          const [dx, dy] = [b.x - a.x, b.y - a.y]
          const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))
          const [ex, ey] = [x - a.x - t * dx, y - a.y - t * dy]
          const away = Math.sqrt(ex * ex + ey * ey) - a.r - t * (b.r - a.r)
          if (away < near) near = away
        }
        const at = j * width + i
        const old = far[at]
        const both = Math.max(0, 1 - Math.abs(old - near) / melt)
        far[at] = Math.min(old, near) - both * both * both * melt * (1 / 6)
      }
    }
  }
  const deep = new Float32Array(far.length)
  for (let j = 0; j < height; j += 1) {
    for (let i = 0; i < width; i += 1) {
      const own = mirror && i < from ? width - 1 - i : i
      let away = far[j * width + own]
      for (const { x, y, r } of holes ?? []) away = Math.max(away, r - Math.hypot((own + 0.5) / fine - x, (j + 0.5) / fine - y))
      deep[j * width + i] = -away * fine
    }
  }
  return { width, height, cell: 1 / fine, deep }
}

/** How high the metal stands over each cell: as a drop would, flat nowhere. */
function swell({ width, height, deep }: Field): Float32Array {
  const high = new Float32Array(width * height)
  const inside: number[] = []
  for (let at = 0; at < deep.length; at += 1) {
    const x = at % width
    if (deep[at] > 0 && x && x < width - 1 && at >= width && at < deep.length - width) inside.push(at)
  }
  // Steps that overshoot, so it settles in a few score rounds.
  for (let round = 0; round < 130; round += 1) for (const at of inside) high[at] += 1.86 * ((high[at - 1] + high[at + 1] + high[at - width] + high[at + width] + 1) / 4 - high[at])
  return high.map((value) => Math.sqrt(Math.max(0, value) * 2))
}

/** What the metal mirrors, dark to light: a bright sky, a hard horizon, a floor that catches light again. `up` and `side` are where it looks, -1 to 1. */
function room(up: number, side: number, wobble: number): number {
  const level = up + wobble * 0.22 + side * 0.18
  const sky = 0.96 - 0.62 * smooth(0.1, 0.44, level) + 0.5 * smooth(0.5, 0.74, level) - 0.72 * smooth(0.8, 1, level)
  const floor = 0.02 + 0.5 * smooth(-0.16, -0.6, level) - 0.46 * smooth(-0.66, -0.9, level)
  const strip = 0.55 * smooth(0.07, 0, Math.abs(level + 0.5 - side * 0.3))
  return clamp((level > 0 ? sky * smooth(-0.01, 0.05, level) + floor * (1 - smooth(-0.01, 0.05, level)) : floor) + strip)
}

/** The shine as pixels in three tones of the palette, `run` of a round on. */
function shineOf(field: Field, [dark, middle, light]: string[], run: number, salt: number): string {
  const { width, height, deep } = field
  const high = swell(field)
  const TIMES = 2
  const RIM = 2.6
  const [w, h] = [width * TIMES, height * TIMES]
  const data = new Uint8Array(w * h * 4)
  const tones = [dark, middle, light].map(hexToRgb)
  const between = (high: Float32Array, x: number, y: number) => {
    const [i, j] = [clamp(Math.floor(x), 0, width - 2), clamp(Math.floor(y), 0, height - 2)]
    const [u, v] = [clamp(x - i), clamp(y - j)]
    const at = j * width + i
    return (high[at] * (1 - u) + high[at + 1] * u) * (1 - v) + (high[at + width] * (1 - u) + high[at + width + 1] * u) * v
  }
  const read = (x: number, y: number) => between(high, x, y)
  // The highest the metal stands near each block of cells, read smoothly between them.
  const BLOCK = 6
  const [bw, bh] = [Math.ceil(width / BLOCK) + 1, Math.ceil(height / BLOCK) + 1]
  const peaks = new Float32Array(bw * bh)
  for (let at = 0; at < high.length; at += 1) {
    const own = Math.round(Math.floor(at / width) / BLOCK) * bw + Math.round((at % width) / BLOCK)
    if (high[at] > peaks[own]) peaks[own] = high[at]
  }
  const peakAt = (x: number, y: number) => {
    const [i, j] = [clamp(Math.floor(x / BLOCK), 0, bw - 2), clamp(Math.floor(y / BLOCK), 0, bh - 2)]
    const [u, v] = [clamp(x / BLOCK - i), clamp(y / BLOCK - j)]
    const at = j * bw + i
    return (peaks[at] * (1 - u) + peaks[at + 1] * u) * (1 - v) + (peaks[at + bw] * (1 - u) + peaks[at + bw + 1] * u) * v
  }
  const [c, s] = [Math.cos(run * TAU), Math.sin(run * TAU)]
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let [gx, gy] = [(x + 0.5) / TIMES - 0.5, (y + 0.5) / TIMES - 0.5]
      const near = between(deep, gx, gy)
      // A little past the outline too, which is cut by the path.
      if (near < -2.5) continue
      // The height ends in steps at the outline, so the last cells take the shine from a little further in.
      const rim = Math.min(RIM, peakAt(gx, gy) * 0.4)
      if (near < rim) {
        const [dx, dy] = [between(deep, gx + 1, gy) - between(deep, gx - 1, gy), between(deep, gx, gy + 1) - between(deep, gx, gy - 1)]
        const reach = (rim - near) / Math.max(0.5, Math.hypot(dx, dy))
        gx += dx * reach
        gy += dy * reach
      }
      const nx = read(gx - 1, gy) - read(gx + 1, gy)
      const ny = read(gx, gy - 1) - read(gx, gy + 1)
      const long = Math.sqrt(nx * nx + ny * ny + 0.7)
      const [a, b, z] = [nx / long, ny / long, Math.sqrt(0.7) / long]
      const wobble = noise(gx / 34 + a * 1.5, gy / 34, salt)
      // A point a cell or two wide has no room for a mirror: it is one light tone.
      const fine = smooth(2.4, 5, peakAt(gx, gy))
      const mirrored = room(-2 * z * b * c + 2 * z * a * s + 0.16, 2 * z * a * c + 2 * z * b * s, wobble)
      const shade = 0.82 + (mirrored - 0.82) * fine
      // The edge itself always catches some light, so that it stands off from a dark page.
      const tone = shade + (0.72 - shade) * 0.55 * smooth(1.8, 0, near)
      const [p, q, t] = tone < 0.5 ? [tones[0], tones[1], tone * 2] : [tones[1], tones[2], tone * 2 - 1]
      const at = (y * w + x) * 4
      for (let k = 0; k < 3; k += 1) data[at + k] = Math.round(p[k] + (q[k] - p[k]) * t)
      data[at + 3] = 255
    }
  }
  return rgbaHref({ width: w, height: h, data })
}

/** The last few castings, for a change of colour or of shine needs no new one. */
const kept = new Map<string, { field: Field; d: string }>()

/** The outline of a casting in units of its short side, and its shine in the colours asked for. */
export function cast(metal: Metal, key: string, own: Casting): { d: string; shine: (tones: string[], run: number, salt: number) => string } {
  let made = kept.get(key)
  if (!made) {
    const { wide, pour } = METALS[metal]
    const field = fieldOf(pour(own), wide, FINE[metal])
    made = { field, d: loopsOf(field.deep.map((value) => value + 0.5), field.width, field.height, 1000 * field.cell) }
    if (kept.size > 11) kept.delete(kept.keys().next().value!)
    kept.set(key, made)
  }
  const { field, d } = made
  return { d, shine: (tones, run, salt) => shineOf(field, tones, run, salt) }
}

/** Dark, middle and light of the metal: the ink's own hue, from nearly black to nearly white. */
export const metalTones = (ink: string) => [mix(ink, '#050608', 0.86), mix(ink, '#7f858c', 0.35), mix(ink, '#ffffff', 0.9)]

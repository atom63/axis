import type { ThingKind } from './kinds'
import { surface, type Field, type Solid } from './solid'

/*
 * Simple things as distances: negative inside, in units where a thing is about 2 across. A thing has one to four parts; the
 * first is its body, and each part takes its own colour and material. No model files: a thing is these few lines.
 */

type Distance = (x: number, y: number, z: number) => number
type V3 = readonly [number, number, number]
type V2 = readonly [number, number]

interface Shape {
  /** Half the size of the box it fits in. */
  size: V3
  parts: Distance[]
}

const { min, max, abs, cos, sin, atan2, PI } = Math
/** Math.hypot guards against overflow, which takes most of the time here. */
const hypot = (a: number, b: number, c = 0) => Math.sqrt(a * a + b * b + c * c)
const clamp = (v: number, a: number, b: number) => max(a, min(b, v))
/** Two shapes that melt into each other over the width k. */
const melt = (a: number, b: number, k: number) => {
  const h = max(k - abs(a - b), 0) / k
  return min(a, b) - (h * h * k) / 4
}
/** One shape less another, with the edge rounded over k. */
const carve = (a: number, b: number, k: number) => -melt(-a, b, k)
const rod = (x: number, y: number, z: number, a: V3, b: V3) => {
  const vx = b[0] - a[0]
  const vy = b[1] - a[1]
  const vz = b[2] - a[2]
  const t = clamp(((x - a[0]) * vx + (y - a[1]) * vy + (z - a[2]) * vz) / (vx * vx + vy * vy + vz * vz), 0, 1)
  return hypot(x - a[0] - vx * t, y - a[1] - vy * t, z - a[2] - vz * t)
}
const outline = (x: number, y: number, points: readonly V2[]) => {
  let d = 1e9
  let s = 1
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const ay = points[i][1]
    const by = points[j][1]
    const ex = points[j][0] - points[i][0]
    const ey = by - ay
    const wx = x - points[i][0]
    const wy = y - ay
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1)
    d = min(d, hypot(wx - ex * t, wy - ey * t))
    const a = y >= ay
    if (a === y < by && a === ex * wy > ey * wx) s = -s
  }
  return s * d
}
/** A flat shape blown up like a cushion: d2 is the distance to its outline, r how round its edge is. */
const puff = (d2: number, z: number, r: number, flat = 0) => hypot(max(d2 + r, 0), max(abs(z) - flat, 0)) - r
const box2 = (x: number, y: number, w: number, h: number, r: number) => {
  const a = abs(x) - w + r
  const b = abs(y) - h + r
  return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - r
}
const box3 = (x: number, y: number, z: number, w: number, h: number, d: number, r: number) => {
  const [a, b, c] = [abs(x) - w + r, abs(y) - h + r, abs(z) - d + r]
  return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(max(a, b, c), 0) - r
}
const ball = (x: number, y: number, z: number, r: number) => hypot(x, y, z) - r
const torus = (x: number, y: number, z: number, big: number, small: number) => hypot(hypot(x, y) - big, z) - small
/** Points of a smooth line through the given ones. */
const smooth = (points: readonly V2[], steps = 7): V2[] =>
  points.slice(0, -1).flatMap((b, i) => {
    const [a, c, d] = [points[max(0, i - 1)], points[i + 1], points[min(points.length - 1, i + 2)]]
    return Array.from({ length: steps }, (_, n): V2 => {
      const t = n / steps
      return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)) as unknown as V2
    })
  }).concat([points[points.length - 1]])
/** A lathe: a smooth line down half a section, (radius, height), closed along the axis, its edge rounded. */
const lathe = (points: readonly V2[], round: number): Distance => {
  const line = [...smooth(points).map(([r, h]): V2 => [max(r, 0), h]), [-0.3, points[points.length - 1][1]] as V2, [-0.3, points[0][1]] as V2]
  // The section, read from a table: its line has some eighty pieces.
  const step = 1 / 160
  const wide = 240
  const table = new Float32Array(wide * 420)
  for (let j = 0, i = 0; j < 420; j += 1) for (let n = 0; n < wide; n += 1, i += 1) table[i] = outline(n * step, (j - 209) * step, line) - round
  return (x, y, z) => {
    const a = min(hypot(x, z) / step, wide - 1.001)
    const b = clamp(y / step + 209, 0, 418.999)
    const n = Math.floor(a)
    const j = Math.floor(b)
    const at = j * wide + n
    const [u, v] = [a - n, b - j]
    return (table[at] * (1 - u) + table[at + 1] * u) * (1 - v) + (table[at + wide] * (1 - u) + table[at + wide + 1] * u) * v
  }
}
const path = (n: number, at: (t: number) => V3) => Array.from({ length: n + 1 }, (_, i) => at(i / n))
const tube = (points: readonly V3[], r: number): Distance => (x, y, z) => {
  let d = 1e9
  for (let i = 1; i < points.length; i++) d = min(d, rod(x, y, z, points[i - 1], points[i]))
  return d - r
}
const curve = (t: number, a: V3, b: V3, c: V3, d: V3): V3 => {
  const u = 1 - t
  return [0, 1, 2].map((i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]) as unknown as V3
}

const ARROW = ([[0, 0], [0, -17], [4, -13.3], [6.7, -19.6], [9.7, -18.3], [7, -12.2], [12.2, -12.2]] as V2[]).map(([x, y]): V2 => [(x - 5.2) * 0.098, (y + 9.4) * 0.098])
const arrow = (x: number, y: number) => outline(x, y, ARROW)

const ARCH = path(48, (t) => (t < 0.5 ? curve(2 * t, [-0.82, -0.62, 0], [-0.82, 0.05, 0], [-0.52, 0.42, 0], [0, 0.42, 0]) : curve(2 * t - 1, [0, 0.42, 0], [0.52, 0.42, 0], [0.82, 0.05, 0], [0.82, -0.62, 0])))

const TURNS = 4.5
const RISE = 1.66
const coil: Distance = (x, y, z) => {
  const W = TURNS * 2 * PI
  const a = atan2(z, x)
  let d = 1e9
  for (let m = -1; m < 6; m++) {
    let t = clamp((a + 2 * PI * m) / W, 0, 1)
    for (let n = 0; n < 3; n++) {
      const c = cos(t * W) * 0.5
      const s = sin(t * W) * 0.5
      t = clamp(t + ((x - c) * -s * W + (y - (t - 0.5) * RISE) * RISE + (z - s) * c * W) / (0.25 * W * W + RISE * RISE), 0, 1)
    }
    d = min(d, hypot(x - cos(t * W) * 0.5, y - (t - 0.5) * RISE, z - sin(t * W) * 0.5))
  }
  return d - 0.13
}

const link = (x: number, y: number, z: number, at: number, tilt: number) => {
  const c = Math.SQRT1_2
  const [v, w] = [y * c + z * c * tilt, -y * c * tilt + z * c]
  return hypot(box2(x - at, v, 0.5, 0.33, 0.33), w) - 0.135
}

/** The pips of a die, one list a face: 1 front, 2 top, 3 right, and the far sides to match. */
const PIPS: V3[] = (() => {
  const k = 0.36
  const spots: Record<number, V2[]> = { 1: [[0, 0]], 2: [[-k, k], [k, -k]], 3: [[-k, k], [0, 0], [k, -k]], 4: [[-k, k], [k, k], [-k, -k], [k, -k]], 5: [[-k, k], [k, k], [0, 0], [-k, -k], [k, -k]], 6: [[-k, k], [-k, 0], [-k, -k], [k, k], [k, 0], [k, -k]] }
  const faces: [number, (a: number, b: number) => V3][] = [[5, (a, b) => [a, b, 1]], [2, (a, b) => [-a, b, -1]], [1, (a, b) => [a, 1, -b]], [6, (a, b) => [a, -1, b]], [3, (a, b) => [1, b, -a]], [4, (a, b) => [-1, b, a]]]
  return faces.flatMap(([n, at]) => spots[n].map(([a, b]) => at(a, b).map((v) => (abs(v) === 1 ? v * 0.8 : v)) as unknown as V3))
})()
const pips = (x: number, y: number, z: number, r: number) => {
  let d = 1e9
  for (const at of PIPS) d = min(d, (x - at[0]) ** 2 + (y - at[1]) ** 2 + (z - at[2]) ** 2)
  return Math.sqrt(d) - r
}

const STEM_A = path(20, (t) => curve(t, [-0.5, -0.12, 0.06], [-0.42, 0.4, 0.04], [-0.1, 0.8, 0], [0.2, 0.98, -0.02]))
const STEM_B = path(20, (t) => curve(t, [0.46, -0.3, 0.1], [0.5, 0.2, 0.06], [0.38, 0.7, 0], [0.2, 0.98, -0.02]))
const cherry = (x: number, y: number, z: number, r: number) => {
  const q = hypot(x, z)
  return melt(hypot(q, y * 1.04) - r, 1, 0.01) + 0.17 * Math.exp(-(q * q) / 0.02) * clamp(y / r, 0, 1)
}
const leaf: Distance = (x, y, z) => {
  const a = 0.5
  const [px, py] = [(x - 0.56) * cos(a) + (y - 0.9) * sin(a) * -1, (x - 0.56) * sin(a) + (y - 0.9) * cos(a)]
  const R = 0.52
  const lens = max(hypot(px, py - 0.34) - R, hypot(px, py + 0.34) - R)
  const bend = z + 0.35 * px * px - 0.1 * abs(py) + 0.02
  return puff(lens, bend, 0.05, 0.012) * 0.85
}

const BELL: V2[] = [[0, 0.78], [0.16, 0.77], [0.3, 0.7], [0.41, 0.55], [0.46, 0.34], [0.49, 0.05], [0.56, -0.2], [0.7, -0.42], [0.82, -0.55], [0.82, -0.62], [0.72, -0.62], [0.6, -0.5], [0, -0.5]]
const BULB: V2[] = [[0, 1.0], [0.16, 0.985], [0.34, 0.92], [0.5, 0.8], [0.61, 0.62], [0.645, 0.42], [0.61, 0.2], [0.5, 0], [0.38, -0.18], [0.315, -0.34], [0.3, -0.46], [0, -0.46]]
const ZIGZAG = path(24, (t): V3 => [(t - 0.5) * 0.46, 0.36 + (t > 0.02 && t < 0.98 ? 0.07 * sin(t * 2 * PI * 4) : 0), 0.07 * cos(t * 2 * PI * 4)])

const SHAPES: { [Kind in ThingKind]: () => Shape } = {
  cursor: () => ({ size: [1.0, 1.32, 0.42], parts: [(x, y, z) => puff(arrow(x, y) - 0.1, z, 0.27, 0.04), (x, y, z) => puff(arrow(x, y) - 0.25, z, 0.13, 0.03)] }),
  star: () => ({ size: [1.02, 1.04, 0.5], parts: [
    (x, y, z) => { let d = 1e9; for (let i = 0; i < 3; i++) { const a = PI / 2 + (i * PI) / 3; const c: V3 = [cos(a) * 0.8, sin(a) * 0.8, 0]; d = melt(d, rod(x, y, z, c, [-c[0], -c[1], 0]) - 0.22, 0.05) } return d },
    (x, y, z) => puff(hypot(x, y) - 0.46, z, 0.09, 0.24),
    (x, y, z) => puff(hypot(x, y) - 0.22, z, 0.07, 0.34),
  ] }),
  pen: () => ({ size: [1.16, 0.88, 0.26], parts: [
    tube(ARCH, 0.12),
    (x, y, z) => min(box3(x, y - 0.42, z, 0.22, 0.22, 0.22, 0.05), box3(x + 0.82, y + 0.62, z, 0.22, 0.22, 0.22, 0.05), box3(x - 0.82, y + 0.62, z, 0.22, 0.22, 0.22, 0.05)),
    (x, y, z) => min(rod(x, y, z, [-0.95, 0.42, 0], [0.95, 0.42, 0]) - 0.045, ball(x + 0.98, y - 0.42, z, 0.15), ball(x - 0.98, y - 0.42, z, 0.15)),
  ] }),
  spring: () => ({ size: [0.72, 1.12, 0.72], parts: [coil, (x, y, z) => puff(hypot(x, z) - 0.68, abs(y) - 1.0, 0.07, 0.03)] }),
  bubble: () => ({ size: [1.06, 0.92, 0.5], parts: [
    (x, y, z) => puff(melt(box2(x, y - 0.14, 0.98, 0.62, 0.36), outline(x, y, [[-0.62, -0.3], [-0.02, -0.3], [-0.58, -0.82]]) - 0.04, 0.08), z, 0.3, 0.05),
    (x, y, z) => min(ball(x + 0.45, y - 0.14, z - 0.32, 0.155), ball(x, y - 0.14, z - 0.32, 0.155), ball(x - 0.45, y - 0.14, z - 0.32, 0.155)),
  ] }),
  link: () => ({ size: [1.1, 0.6, 0.6], parts: [(x, y, z) => link(x, y, z, -0.42, 1), (x, y, z) => link(x, y, z, 0.42, -1)] }),
  die: () => ({ size: [0.84, 0.84, 0.84], parts: [(x, y, z) => carve(box3(x, y, z, 0.8, 0.8, 0.8, 0.2), pips(x, y, z, 0.15), 0.03), (x, y, z) => max(pips(x, y, z, 0.15), box3(x, y, z, 0.745, 0.745, 0.745, 0.17))] }),
  cherry: () => ({ size: [1.06, 1.16, 0.56], parts: [(x, y, z) => min(cherry(x + 0.5, y + 0.5, z - 0.06, 0.45), cherry(x - 0.46, y + 0.64, z - 0.1, 0.42)), (x, y, z) => min(tube(STEM_A, 0.032)(x, y, z), tube(STEM_B, 0.032)(x, y, z), rod(x, y, z, [0.17, 1.0, -0.02], [0.24, 1.03, -0.02]) - 0.065), leaf] }),
  lock: () => ({ size: [0.8, 1.14, 0.38], parts: [
    (x, y, z) => carve(puff(box2(x, y + 0.38, 0.76, 0.66, 0.26), z, 0.12, 0.2), max(min(hypot(x, y + 0.28) - 0.14, box2(x, y + 0.5, 0.06 + 0.16 * clamp(-0.34 - y, 0, 0.4), 0.2, 0.03)), 0.12 - z), 0.03),
    (x, y, z) => hypot(y > 0.52 ? hypot(x, y - 0.52) - 0.45 : abs(x) - 0.45, z, max(0, -y)) - 0.125,
    (x, y, z) => box3(x, y + 0.4, z - 0.02, 0.3, 0.36, 0.14, 0.03),
  ] }),
  bell: () => ({ size: [0.88, 1.12, 0.88], parts: [lathe(BELL, 0.05), (x, y, z) => ball(x, y + 0.72, z, 0.2), (x, y, z) => min(torus(x, y - 0.93, z, 0.11, 0.05), puff(hypot(x, z) - 0.57, y - 0.02, 0.03, 0.01))] }),
  bulb: () => ({ size: [0.72, 1.16, 0.72], parts: [
    lathe(BULB, 0.03),
    (x, y, z) => { const r = hypot(x, z); return max(r - 0.325 - 0.028 * sin((y * 2 * PI) / 0.115 + atan2(z, x)), abs(y + 0.66) - 0.2) * 0.75 },
    (x, y, z) => min(tube(ZIGZAG, 0.022)(x, y, z), rod(x, y, z, [-0.23, 0.36, 0.07], [-0.08, -0.4, 0]) - 0.02, rod(x, y, z, [0.23, 0.36, 0.07], [0.08, -0.4, 0]) - 0.02),
    (x, y, z) => min(melt(puff(hypot(x, z) - 0.25, y + 0.9, 0.04, 0.03), ball(x, y + 0.96, z, 0.12), 0.06), 1),
  ] }),
  pin: () => ({ size: [0.62, 1.2, 0.62], parts: [lathe([[0, 1.02], [0.42, 1.02], [0.44, 0.96], [0.4, 0.88], [0.25, 0.78], [0.22, 0.4], [0.27, 0.2], [0.5, 0.06], [0.53, -0.02], [0.5, -0.08], [0.3, -0.09], [0, -0.09]], 0.045), (x, y, z) => { const t = clamp((-0.1 - y) / 1.02, 0, 1); return (hypot(hypot(x, z), max(0, -1.12 - y, y + 0.1)) - 0.05 * (1 - t * t) ** 0.5 - 0.004) * 0.9 }] }),
}

/** Points of the grid along the longer side. */
export const THING_CELLS = 176
/** What is further off than this many cells is read from a coarser grid: a ray only uses it to get near. */
const NEAR = 4
const COARSE = 4

/** The parts of a thing, each a solid of its own. */
export const thing = (kind: ThingKind, cells: number): Solid[] => thingFields(kind, cells).map((field) => ({ ...surface(field), field }))

/** The distances to the parts of a thing, on one grid. */
export function thingFields(kind: ThingKind, cells: number): Field[] {
  const { size, parts } = SHAPES[kind]()
  const cell = (2 * max(...size)) / cells
  const dim = size.map((half) => Math.ceil((2 * half) / cell / COARSE) * COARSE + 9) as Field['dim']
  const from = dim.map((n) => (-(n - 1) * cell) / 2) as Field['from']
  const [nx, ny, nz] = dim
  const [fx, fy, fz] = dim.map((n) => (n - 1) / COARSE + 1)
  const rough = new Float32Array(fx * fy * fz)
  const at = (axis: 0 | 1 | 2, index: number) => from[axis] + index * cell
  return parts.map((part) => {
    for (let l = 0, i = 0; l < fz; l += 1) for (let j = 0; j < fy; j += 1) for (let n = 0; n < fx; n += 1, i += 1) rough[i] = part(at(0, n * COARSE), at(1, j * COARSE), at(2, l * COARSE))
    const data = new Float32Array(nx * ny * nz)
    const layer = fx * fy
    for (let l = 0, i = 0; l < nz; l += 1) {
      const c = min(fz - 2, Math.floor(l / COARSE))
      const w = l / COARSE - c
      for (let j = 0; j < ny; j += 1) {
        const b = min(fy - 2, Math.floor(j / COARSE))
        const v = j / COARSE - b
        for (let n = 0; n < nx; n += 1, i += 1) {
          const a = min(fx - 2, Math.floor(n / COARSE))
          const u = n / COARSE - a
          const q = a + b * fx + c * layer
          const low = (rough[q] * (1 - u) + rough[q + 1] * u) * (1 - v) + (rough[q + fx] * (1 - u) + rough[q + fx + 1] * u) * v
          const up = (rough[q + layer] * (1 - u) + rough[q + layer + 1] * u) * (1 - v) + (rough[q + layer + fx] * (1 - u) + rough[q + layer + fx + 1] * u) * v
          const d = low * (1 - w) + up * w
          data[i] = abs(d) > cell * NEAR ? d : part(at(0, n), at(1, j), at(2, l))
        }
      }
    }
    return { data, dim, from, cell, band: cell * NEAR }
  })
}

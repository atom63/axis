import { clamp, smooth, type Pixels } from '../pieces/relief'
import type { Light, Stuff } from './finishes'
import { reader, type Field, type Solid } from './solid'
import { seen, type View } from './view'

/*
 * Things to pixels, without a graphics card: each part in its own material, under lamps with a size, so that shadows and
 * shine have soft edges. Nothing is left to chance, so a picture has no noise and is the same every time.
 */

type V3 = [number, number, number]

const linear = (hex: string): V3 => [1, 3, 5].map((at) => {
  const v = parseInt(hex.slice(at, at + 2), 16) / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}) as V3
const unit = ([x, y, z]: V3): V3 => {
  const long = Math.sqrt(x * x + y * y + z * z) || 1
  return [x / long, y / long, z / long]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/* Patterns that fill space, so that a material is cut out of a block and needs no wrapping. */

const fract = (v: number) => v - Math.floor(v)
function hash(x: number, y: number, z: number) {
  const [a, b, c] = [fract(x * 0.1031), fract(y * 0.103), fract(z * 0.0973)]
  const d = a * (b + 33.33) + b * (a + 33.33) + c * (c + 33.33)
  return fract((a + b + 2 * d) * (c + d))
}
function hashes(x: number, y: number, z: number): V3 {
  let [a, b, c] = [fract(x * 0.1031), fract(y * 0.103), fract(z * 0.0973)]
  const d = a * (b + 33.33) + b * (a + 33.33) + c * (c + 33.33)
  a += d
  b += d
  c += d
  return [fract((a + b) * c), fract((a + a) * b), fract((b + a) * a)]
}
function noise(x: number, y: number, z: number) {
  const [i, j, l] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  let [u, v, w] = [x - i, y - j, z - l]
  u *= u * (3 - 2 * u)
  v *= v * (3 - 2 * v)
  w *= w * (3 - 2 * w)
  const low = mix(mix(hash(i, j, l), hash(i + 1, j, l), u), mix(hash(i, j + 1, l), hash(i + 1, j + 1, l), u), v)
  const up = mix(mix(hash(i, j, l + 1), hash(i + 1, j, l + 1), u), mix(hash(i, j + 1, l + 1), hash(i + 1, j + 1, l + 1), u), v)
  return mix(low, up, w)
}

/** What lies in each cell of space, worked out once: `make` gives a cell its numbers, `side` is how many cells there are along each axis. */
function scattered(side: number, size: number, make: (a: number, b: number, c: number) => number[]) {
  const half = side >> 1
  const held = new Float32Array(side ** 3 * size)
  const known = new Uint8Array(side ** 3)
  const numbers = (a: number, b: number, c: number) => {
    const cell = ((c + half) * side + b + half) * side + a + half
    if (!known[cell]) {
      held.set(make(a, b, c), cell * size)
      known[cell] = 1
    }
    return cell * size
  }
  return { held, numbers }
}

/** A thing reaches less than 1.4 from its middle. */
const CHIPS = scattered(18, 7, (a, b, c) => [...hashes(a, b, c), ...hashes(a + 3, b + 3, c + 3).map((v) => 0.8 + 0.5 * v), 0.55 + 0.75 * hash(a + 5, b + 5, c + 5)])
/** Stone chips in a ground: how much of a chip is at a place, and which chip. */
function chips(x: number, y: number, z: number): [number, number] {
  const [qx, qy, qz] = [x * 4.6, y * 4.6, z * 4.6]
  const [i, j, l] = [Math.floor(qx), Math.floor(qy), Math.floor(qz)]
  const { held, numbers } = CHIPS
  let [first, second, which] = [9, 9, 0]
  for (let a = i - 1; a <= i + 1; a += 1) for (let b = j - 1; b <= j + 1; b += 1) for (let c = l - 1; c <= l + 1; c += 1) {
    const at = numbers(a, b, c)
    const vx = (qx - a - held[at]) * held[at + 3]
    const vy = (qy - b - held[at + 1]) * held[at + 4]
    const vz = (qz - c - held[at + 2]) * held[at + 5]
    const far = Math.max(Math.sqrt(vx * vx + vy * vy + vz * vz), 0.9 * Math.max(Math.abs(vx + 0.4 * vy), Math.abs(vy - 0.3 * vz), Math.abs(vz)))
    const d = far / held[at + 6]
    if (d < first) [second, first, which] = [first, d, held[at]]
    else if (d < second) second = d
  }
  return [smooth(0.02, 0.06, second - first) * (1 - smooth(0.53, 0.57, first)), which]
}

const SPECKS = scattered(42, 4, (a, b, c) => {
  const r = hashes(a, b, c)
  return r[0] + r[1] < 1.04 ? [0, 0, 0, -1] : [...hashes(a + 9, b + 9, c + 9).map((v) => 0.2 + 0.6 * v), r[2] * r[2]]
})
/** Iron specks in a glaze. */
function specks(x: number, y: number, z: number) {
  const [qx, qy, qz] = [x * 13, y * 13, z * 13]
  const [i, j, l] = [Math.floor(qx), Math.floor(qy), Math.floor(qz)]
  const { held, numbers } = SPECKS
  let most = 0
  for (let a = i - 1; a <= i + 1; a += 1) for (let b = j - 1; b <= j + 1; b += 1) for (let c = l - 1; c <= l + 1; c += 1) {
    const at = numbers(a, b, c)
    const size = held[at + 3]
    if (size < 0) continue
    const d = Math.sqrt((qx - a - held[at]) ** 2 + (qy - b - held[at + 1]) ** 2 + (qz - c - held[at + 2]) ** 2)
    most = Math.max(most, 1 - smooth(0.1 * size + 0.02, 0.22 * size + 0.07, d))
  }
  return most
}

/** How high the surface stands at a place, for the materials that are not smooth: the reach of a look, and how strong it is. */
const RELIEF: Partial<Record<Stuff, { reach: number; strong: number; high: (x: number, y: number, z: number) => number }>> = {
  rubber: { reach: 0.0045, strong: 0.0011, high: (x, y, z) => 0.6 * noise(x * 150, y * 150, z * 150) + 0.4 * noise(x * 70, y * 70, z * 70) },
  glaze: { reach: 0.02, strong: 0.006, high: (x, y, z) => noise(x * 5, y * 5, z * 5) },
  cord: { reach: 0.008, strong: 0.016, high: (x, y, z) => Math.abs(Math.sin(y * 34 + 0.25 * noise(x * 3, y * 3, z * 3))) ** 0.7 + 0.12 * noise(x * 90, y * 90, z * 90) },
}

interface Skin {
  /** How blurred what it mirrors is. */
  rough: number
  /** Mirrors in its own colour, and has none of its own. */
  metal?: boolean
  /** Light that catches in the nap at the rim. */
  sheen?: number
  /** What it mirrors straight on; 0.045 is plastic. */
  mirror?: number
}
const SKINS: Record<Stuff, Skin> = {
  gloss: { rough: 0.02 },
  rubber: { rough: 0.5, sheen: 0.1 },
  glaze: { rough: 0.03 },
  resin: { rough: 0.01 },
  metal: { rough: 0.03, metal: true },
  satin: { rough: 0.26, metal: true },
  cord: { rough: 0.9, sheen: 0.6, mirror: 0.01 },
  terrazzo: { rough: 0.05 },
  stripe: { rough: 0.02 },
  oil: { rough: 0.03, metal: true },
}

export interface Shot extends View {
  /** What each part is made of. */
  stuff: readonly Stuff[]
  /** Five colours, the body's first. */
  five: readonly string[]
  light: Light
}

/** The nearest of some fields on one grid. */
function nearest(fields: Field[]): Field {
  if (fields.length === 1) return fields[0]
  const data = Float32Array.from(fields[0].data)
  for (const { data: other } of fields.slice(1)) for (let i = 0; i < data.length; i += 1) if (other[i] < data[i]) data[i] = other[i]
  return { ...fields[0], data }
}

/** Colours stay as they were picked, and what is brighter than white rolls off to it: Khronos' neutral tone curve. */
function developed(r: number, g: number, b: number): V3 {
  const least = Math.min(r, g, b)
  const off = least < 0.08 ? least - 6.25 * least * least : 0.04
  let c: V3 = [r - off, g - off, b - off]
  const peak = Math.max(...c)
  if (peak >= 0.76) {
    const now = 1 - 0.0576 / (peak + 0.24 - 0.76)
    const pale = 1 - 1 / (0.15 * (peak - now) + 1)
    c = c.map((v) => mix((v * now) / peak, now, pale)) as V3
  }
  return c.map((v) => {
    const held = clamp(v)
    return held <= 0.0031308 ? 12.92 * held : 1.055 * held ** (1 / 2.4) - 0.055
  }) as V3
}

/** The thing on clear ground. */
export function painted(solids: Solid[], { stuff, five, light, ...view }: Shot): Pixels {
  const { width, height, fine } = view
  const { W, m, faces, owners, meet } = seen(solids, view)
  const colours = five.map(linear)
  const fields = solids.map(({ field }) => field)
  const { from, cell } = fields[0]
  const [ex, ey, ez] = [-from[0], -from[1], -from[2]]
  // The body can be clear; the parts in it and on it are not.
  const clear = stuff[0] === 'resin' && solids.length > 1
  const body = reader(fields[0])
  const hard = reader(nearest(clear ? fields.slice(1) : fields))
  const each = fields.map(reader)

  const [top, low] = [light.top, light.low].map((hex) => linear(hex).map((v) => v * light.fill))
  // The lamps hang round the viewer's picture; the light is worked out where the thing stands.
  const own = ([x, y, z]: V3): V3 => [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z]
  const up = own([0, 1, 0])
  const front = own([0, 0, 1])
  const lamps = light.lamps.map(({ at, w, h, colour, power }) => {
    const d = unit([...at])
    const r = unit(cross([0, 1, 0.001], d))
    const [D, R, U] = [d, r, cross(d, r)].map(own)
    const glow = linear(colour).map((v) => v * power) as V3
    // A large lamp lights from several places, so that its light bends round the thing.
    const points = [w > 0.25 ? [-0.5, 0.5] : [0], h > 0.25 ? [-0.5, 0.5] : [0]]
    const many = points[0].length * points[1].length
    const spots = points[0].flatMap((a) => points[1].map((b) => {
      const l: V3 = [0, 1, 2].map((k) => D[k] + R[k] * a * w + U[k] * b * h) as V3
      const long = Math.sqrt(l[0] ** 2 + l[1] ** 2 + l[2] ** 2)
      return { to: unit(l), much: (4 * w * h) / (Math.PI * long ** 3 * many) }
    }))
    return { D, R, U, w, h, glow, spots, wide: Math.sqrt(w * h) }
  })

  /** What a mirror sees in a direction, more or less blurred: dark at the horizon and brightest high up, and the lamps. */
  const room = (x: number, y: number, z: number, rough: number, out: V3) => {
    const high = x * up[0] + y * up[1] + z * up[2]
    const soft = rough * 0.5
    const above = smooth(-0.16 - soft, soft, high)
    const bright = mix(0.55, 1.75, smooth(0.02 - soft, 0.75 + soft, high))
    const below = mix(0.4, 1.25, smooth(0.1 - soft, 0.8 + soft, -high))
    for (let k = 0; k < 3; k += 1) out[k] = mix(low[k] * below, top[k] * (high > 0 ? bright : 0.55), above)
    const edge = 0.012 + rough * 0.9
    for (const { D, R, U, w, h, glow } of lamps) {
      const f = x * D[0] + y * D[1] + z * D[2]
      if (f <= 0.02) continue
      const a = Math.abs((x * R[0] + y * R[1] + z * R[2]) / f)
      const b = Math.abs((x * U[0] + y * U[1] + z * U[2]) / f)
      if (a > w + edge || b > h + edge) continue
      const much = (1 - smooth(w - edge, w + edge, a)) * (1 - smooth(h - edge, h + edge, b)) * Math.min(1, w / edge) * Math.min(1, h / edge)
      for (let k = 0; k < 3; k += 1) out[k] += glow[k] * much
    }
  }

  /** How much of a lamp comes past the thing: a cone to it, and how deep the nearest edge cuts into the cone. */
  const past = (x: number, y: number, z: number, d: V3, wide: number) => {
    let open = 1
    for (let step = 0, gone = cell * 2; step < 26; step += 1) {
      const hx = x + d[0] * gone
      const hy = y + d[1] * gone
      const hz = z + d[2] * gone
      if (Math.abs(hx) > ex || Math.abs(hy) > ey || Math.abs(hz) > ez) break
      const near = hard(hx, hy, hz)
      open = Math.min(open, 0.5 + (0.5 * near) / (wide * gone))
      if (open <= 0) return 0
      gone += clamp(near, cell * 1.2, 0.25)
    }
    return open * open * (3 - 2 * open)
  }

  /** From a place along a direction to the next hard part, or -1. */
  const hits = (x: number, y: number, z: number, dx: number, dy: number, dz: number, start: number) => {
    for (let step = 0, gone = start; step < 48; step += 1) {
      const hx = x + dx * gone
      const hy = y + dy * gone
      const hz = z + dz * gone
      if (Math.abs(hx) > ex || Math.abs(hy) > ey || Math.abs(hz) > ez) return -1
      const near = hard(hx, hy, hz)
      if (near < cell * 0.15) return gone
      gone += Math.max(near * 0.92, cell * 0.3)
    }
    return -1
  }
  const nearestPart = (x: number, y: number, z: number) => {
    let [part, least] = [clear ? 1 : 0, Infinity]
    for (let k = part; k < each.length; k += 1) {
      const d = each[k](x, y, z)
      if (d < least) [part, least] = [k, d]
    }
    return part
  }
  const normal = (away: ReturnType<typeof reader>, x: number, y: number, z: number): V3 => {
    const e = cell * 1.5
    return unit([away(x + e, y, z) - away(x - e, y, z), away(x, y + e, z) - away(x, y - e, z), away(x, y, z + e) - away(x, y, z - e)])
  }

  /** The colour of a material at a place, before light. */
  const pigment = (part: number, x: number, y: number, z: number, facing: number): V3 => {
    const c = colours[part]
    const [pale, peak] = [[0.95, 0.9], Math.max(...c)]
    switch (stuff[part]) {
      case 'metal': return c.map((v) => mix(v, pale[0], 0.12 + 0.5 * (1 - peak) ** 2)) as V3
      case 'satin': return c.map((v) => mix(v, pale[1], 0.15)) as V3
      case 'oil': {
        const t = facing * 1.05 + 0.35 * noise(x * 1.6, y * 1.6, z * 1.6) + 0.1 * y
        return [0, 0.33, 0.62].map((at) => mix(0.5 + 0.5 * Math.cos(Math.PI * 2 * (at + t * 1.3)), 0.9, 0.22)) as V3
      }
      case 'glaze': {
        const pool = mix(0.86, 1.06, noise(x * 3.1 + 7, y * 3.1 + 7, z * 3.1 + 7))
        const speck = specks(x, y, z) * 0.85
        const dark = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1 < 0.05
        return c.map((v, k) => mix(v * pool, dark ? [0.8, 0.72, 0.58][k] : [0.06, 0.035, 0.02][k], speck)) as V3
      }
      case 'terrazzo': {
        const [much, which] = chips(x, y, z)
        const chip = which < 0.42 ? colours[(part + 1) % 5] : which < 0.72 ? colours[2] : c.map((v) => mix(v, 1, 0.5) * 0.8)
        return c.map((v, k) => mix(v, chip[k], much)) as V3
      }
      case 'stripe': {
        const much = smooth(0.46, 0.5, Math.abs(fract((x * 0.62 + y * 0.78) * 4.6) - 0.5) * 2)
        return c.map((v, k) => mix(v, colours[2][k], much)) as V3
      }
      default: return c
    }
  }

  const seenThere: V3 = [0, 0, 0]
  /** What a mirrored ray brings back: the room, or another part in plain light. */
  const mirrored = (x: number, y: number, z: number, dx: number, dy: number, dz: number, rough: number): V3 => {
    const gone = hits(x, y, z, dx, dy, dz, cell * 2)
    if (gone < 0) {
      room(dx, dy, dz, rough, seenThere)
      return [...seenThere]
    }
    const [hx, hy, hz] = [x + dx * gone, y + dy * gone, z + dz * gone]
    const part = nearestPart(hx, hy, hz)
    const n = normal(each[part], hx, hy, hz)
    const c = pigment(part, hx, hy, hz, 0.6)
    if (SKINS[stuff[part]].metal) {
      const turn = 2 * (dx * n[0] + dy * n[1] + dz * n[2])
      room(dx - turn * n[0], dy - turn * n[1], dz - turn * n[2], Math.max(rough, 0.12), seenThere)
      return c.map((v, k) => v * seenThere[k] * 0.8) as V3
    }
    const lit = lightOn(hx, hy, hz, n, 0.75, false)
    return c.map((v, k) => v * lit[k]) as V3
  }

  /** The light that falls on a place: the air, as far as the place is open, and every lamp. */
  function lightOn(x: number, y: number, z: number, n: V3, open: number, shadows: boolean): V3 {
    const high = 0.5 + 0.5 * (n[0] * up[0] + n[1] * up[1] + n[2] * up[2])
    const out: V3 = [0, 1, 2].map((k) => mix(low[k] * 0.8, top[k] * 1.15, high) * open) as V3
    for (const { D, glow, spots, wide } of lamps) {
      let much = 0
      for (const { to, much: share } of spots) much += Math.max(0, n[0] * to[0] + n[1] * to[1] + n[2] * to[2]) * share
      if (much <= 0) continue
      if (shadows) much *= past(x + n[0] * cell, y + n[1] * cell, z + n[2] * cell, D, wide)
      else much *= 0.7
      for (let k = 0; k < 3; k += 1) out[k] += glow[k] * much
    }
    return out
  }

  /** The light a hard part sends to the eye. */
  const solid = (part: number, x: number, y: number, z: number, n: V3, vx: number, vy: number, vz: number): V3 => {
    const kind = stuff[part]
    const { rough, metal, sheen = 0, mirror = 0.045 } = SKINS[kind]
    const relief = RELIEF[kind]
    let way = n
    if (relief) {
      const { reach, strong, high } = relief
      const here = high(x, y, z)
      const g = [high(x + reach, y, z) - here, high(x, y + reach, z) - here, high(x, y, z + reach) - here].map((v) => (v * strong) / reach)
      const along = g[0] * n[0] + g[1] * n[1] + g[2] * n[2]
      way = unit([n[0] - g[0] + n[0] * along, n[1] - g[1] + n[1] * along, n[2] - g[2] + n[2] * along])
    }
    let facing = -(way[0] * vx + way[1] * vy + way[2] * vz)
    if (facing < 0.03) {
      way = unit([way[0] - vx * (0.03 - facing), way[1] - vy * (0.03 - facing), way[2] - vz * (0.03 - facing)])
      facing = 0.03
    }
    const c = pigment(part, x, y, z, facing)
    // Darker in the crooks; a light colour passes more of its light on, so less dark there.
    const nook = 0.5 * clamp(hard(x + n[0] * 0.07, y + n[1] * 0.07, z + n[2] * 0.07) / 0.07) + 0.5 * clamp(hard(x + n[0] * 0.24, y + n[1] * 0.24, z + n[2] * 0.24) / 0.24)
    const [rx, ry, rz] = [vx + 2 * facing * way[0], vy + 2 * facing * way[1], vz + 2 * facing * way[2]]
    const rim = (1 - facing) ** 5
    const back = rough > 0.6 ? null : mirrored(x + n[0] * cell, y + n[1] * cell, z + n[2] * cell, rx, ry, rz, rough)
    if (metal && rough < 0.1) return c.map((v, k) => mix(v, 1, rim) * back![k] * mix(0.45, 1, nook)) as V3
    const lit = lightOn(x, y, z, way, 1, true)
    // Brushed metal throws a good part of a lamp wide.
    if (metal) return c.map((v, k) => mix(v, 1, rim) * (back![k] * 0.9 + lit[k] * 0.17) * mix(0.45, 1, nook)) as V3
    const shine = (mirror + (1 - mirror) * rim) * (rough > 0.3 ? 0.55 : 1)
    const nap = sheen * (1 - facing) ** 3
    return c.map((v, k) => {
      const open = nook ** (1 - 0.55 * v)
      return (v * (1 - shine) + nap * mix(v, 1, 0.35)) * lit[k] * mix(0.42, 1, open) + (back ? back[k] * shine * mix(0.5, 1, nook) : 0)
    }) as V3
  }

  const soak = colours[0].map((v) => -Math.log(mix(v, 1, 0.05)) / 0.95)
  const white = linear(light.top).map((v) => v * 0.75)
  /** The light through the clear body: bent at its face, coloured on the way, off the parts inside or out at the back. */
  const through = (x: number, y: number, z: number, n: V3, vx: number, vy: number, vz: number): V3 => {
    const facing = Math.max(0.01, -(n[0] * vx + n[1] * vy + n[2] * vz))
    const rim = 0.04 + 0.96 * (1 - facing) ** 5
    const shine = mirrored(x + n[0] * cell, y + n[1] * cell, z + n[2] * cell, vx + 2 * facing * n[0], vy + 2 * facing * n[1], vz + 2 * facing * n[2], 0.01)
    const bend = 1 / 1.48
    const inner = Math.sqrt(1 - bend * bend * (1 - facing * facing))
    let d = unit([bend * vx + (bend * facing - inner) * n[0], bend * vy + (bend * facing - inner) * n[1], bend * vz + (bend * facing - inner) * n[2]])
    let [px, py, pz] = [x - n[0] * cell * 0.5, y - n[1] * cell * 0.5, z - n[2] * cell * 0.5]
    let [gone, inside] = [0, true]
    let seenLast: V3 | null = null
    for (let bounce = 0; bounce < 4 && !seenLast; bounce += 1) {
      let met = false
      for (let step = 0; step < 70; step += 1) {
        const near = hard(px, py, pz)
        if (near < cell * 0.15) {
          const part = nearestPart(px, py, pz)
          seenLast = solid(part, px, py, pz, normal(each[part], px, py, pz), ...d)
          break
        }
        const wall = inside ? -body(px, py, pz) : 9
        if (wall < cell * 0.1 || Math.abs(px) > ex || Math.abs(py) > ey || Math.abs(pz) > ez) {
          met = inside
          break
        }
        const go = Math.max(Math.min(near, wall) * 0.92, cell * 0.25)
        px += d[0] * go
        py += d[1] * go
        pz += d[2] * go
        if (inside) gone += go
      }
      if (seenLast || !met) break
      // At the back wall: out, or back in where it meets the wall too flat.
      const wall = normal(body, px, py, pz)
      const along = d[0] * wall[0] + d[1] * wall[1] + d[2] * wall[2]
      const out = 1 - 1.48 * 1.48 * (1 - along * along)
      if (out > 0 || bounce === 3) {
        const lean = Math.sqrt(Math.max(0, out)) - 1.48 * along
        d = unit([1.48 * d[0] + lean * wall[0], 1.48 * d[1] + lean * wall[1], 1.48 * d[2] + lean * wall[2]])
        inside = false
        px += wall[0] * cell
        py += wall[1] * cell
        pz += wall[2] * cell
      } else {
        d = [d[0] - 2 * along * wall[0], d[1] - 2 * along * wall[1], d[2] - 2 * along * wall[2]]
        px -= wall[0] * cell * 0.6
        py -= wall[1] * cell * 0.6
        pz -= wall[2] * cell * 0.6
      }
    }
    if (!seenLast) {
      // Behind a clear thing hangs a white sheet, or it would show the dark of the room.
      room(...d, 0.15, seenThere)
      const sheet = 1 - smooth(-0.5, 0.1, d[0] * front[0] + d[1] * front[1] + d[2] * front[2])
      seenLast = seenThere.map((v, k) => Math.min(6, v) + white[k] * sheet) as V3
    }
    return seenLast.map((v, k) => v * Math.exp(-soak[k] * gone) * (1 - rim) + shine[k] * rim) as V3
  }

  const met = new Float64Array(9)
  const shade = (at: number, sx: number, sy: number): V3 => {
    const part = owners[at]
    meet(part, faces[at], sx + 0.5, sy + 0.5, met)
    const [x, y, z, nx, ny, nz, vx, vy, vz] = met
    const color = stuff[part] === 'resin' ? through(x, y, z, [nx, ny, nz], vx, vy, vz) : solid(part, x, y, z, [nx, ny, nz], vx, vy, vz)
    return developed(...color)
  }

  const out = new Uint8Array(width * height * 4)
  /** What a pixel shows, from its first samples, `most` of them at most. */
  const mark = (x: number, y: number, most: number) => {
    let [red, green, blue, cover, lit] = [0, 0, 0, 0, 0]
    for (let k = 0; k < fine * fine; k += 1) {
      const [i, j] = [k % fine, Math.floor(k / fine)]
      const at = (y * fine + j) * W + x * fine + i
      if (faces[at] < 0) continue
      cover += 1
      if (lit >= most) continue
      const color = shade(at, x * fine + i, y * fine + j)
      red += color[0]
      green += color[1]
      blue += color[2]
      lit += 1
    }
    if (!cover) return
    const at = (y * width + x) * 4
    out[at] = Math.round((255 * red) / lit)
    out[at + 1] = Math.round((255 * green) / lit)
    out[at + 2] = Math.round((255 * blue) / lit)
    out[at + 3] = Math.round((255 * cover) / (fine * fine))
  }
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) mark(x, y, 1)
  // Again with every sample where a pixel is unlike one beside it: at edges, in patterns and where something sharp is mirrored.
  const rough = new Uint8Array(width * height)
  const unlike = (a: number, b: number) => [0, 1, 2, 3].some((k) => Math.abs(out[a * 4 + k] - out[b * 4 + k]) > 9)
  for (let y = 0, at = 0; y < height; y += 1) for (let x = 0; x < width; x += 1, at += 1) {
    if (x + 1 < width && unlike(at, at + 1)) rough[at] = rough[at + 1] = 1
    if (y + 1 < height && unlike(at, at + width)) rough[at] = rough[at + width] = 1
  }
  for (let y = 0, at = 0; y < height; y += 1) for (let x = 0; x < width; x += 1, at += 1) if (rough[at]) mark(x, y, fine * fine)
  return { width, height, data: out }
}

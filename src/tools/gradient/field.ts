import { createRng, type Rng } from '../../engine/rng'

const SIDE = 64
const eased = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

export type Noise = (x: number, y: number) => number

/** Smooth noise, about -1 to 1, from slopes the generator draws; it repeats after 64. */
export function noiseFrom(rng: Rng): Noise {
  const gx = new Float32Array(SIDE * SIDE)
  const gy = new Float32Array(SIDE * SIDE)
  for (let i = 0; i < SIDE * SIDE; i += 1) {
    const angle = rng.next() * Math.PI * 2
    gx[i] = Math.cos(angle)
    gy[i] = Math.sin(angle)
  }
  return (x, y) => {
    const i = Math.floor(x)
    const j = Math.floor(y)
    const u = x - i
    const v = y - j
    const i0 = i & 63
    const i1 = (i + 1) & 63
    const j0 = (j & 63) * SIDE
    const j1 = ((j + 1) & 63) * SIDE
    const U = eased(u)
    const top = (gx[j0 + i0] * u + gy[j0 + i0] * v) * (1 - U) + (gx[j0 + i1] * (u - 1) + gy[j0 + i1] * v) * U
    const foot = (gx[j1 + i0] * u + gy[j1 + i0] * (v - 1)) * (1 - U) + (gx[j1 + i1] * (u - 1) + gy[j1 + i1] * (v - 1)) * U
    return (top + (foot - top) * eased(v)) * 1.5
  }
}

/** A field that changes slowly, worked out on every `STEP`th pixel and read between them. */
const STEP = 4

export function coarse(w: number, h: number, at: (x: number, y: number) => number) {
  const cols = Math.ceil(w / STEP) + 2
  const rows = Math.ceil(h / STEP) + 2
  const values = new Float32Array(cols * rows)
  for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) values[j * cols + i] = at(i * STEP, j * STEP)
  return { cols, rows, values }
}
export type Coarse = ReturnType<typeof coarse>

export function read({ cols, values }: Coarse, x: number, y: number) {
  const i = (x / STEP) | 0
  const j = (y / STEP) | 0
  const u = x / STEP - i
  const v = y / STEP - j
  const at = j * cols + i
  const top = values[at] + (values[at + 1] - values[at]) * u
  const foot = values[at + cols] + (values[at + cols + 1] - values[at + cols]) * u
  return top + (foot - top) * v
}

/** A coarse field blurred, `radius` in pixels of the picture: three box blurs, which come near a bell. */
export function blurred(field: Coarse, radius: number): Coarse {
  const { cols, rows } = field
  const r = Math.max(1, Math.round(radius / STEP))
  let from = field.values
  const pass = (length: number, lines: number, step: number, line: number) => {
    const to = new Float32Array(from.length)
    for (let l = 0; l < lines; l += 1) {
      const start = l * line
      const get = (k: number) => from[start + Math.min(length - 1, Math.max(0, k)) * step]
      let sum = 0
      for (let k = -r; k <= r; k += 1) sum += get(k)
      for (let k = 0; k < length; k += 1) {
        to[start + k * step] = sum / (2 * r + 1)
        sum += get(k + r + 1) - get(k - r)
      }
    }
    from = to
  }
  for (let time = 0; time < 3; time += 1) {
    pass(cols, rows, 1, cols)
    pass(rows, cols, cols, 1)
  }
  return { cols, rows, values: from }
}

/** The side of the tile of grain. */
export const GRAIN = 512
let tile: Float32Array | undefined

/** Grain of about two pixels, spread like a bell round 0 with a width of 1. The same tile for every picture; it joins itself at the edges. */
export function grainTile(): Float32Array {
  if (tile) return tile
  const rng = createRng(90210)
  const bell = () => Array.from({ length: GRAIN * GRAIN }, () => (rng.next() + rng.next() + rng.next() + rng.next() - 2) * Math.sqrt(3))
  const [soft, fine] = [bell(), bell()]
  const out = new Float32Array(GRAIN * GRAIN)
  let square = 0
  for (let y = 0; y < GRAIN; y += 1) {
    for (let x = 0; x < GRAIN; x += 1) {
      let sum = 0
      for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) sum += soft[((y + j) & (GRAIN - 1)) * GRAIN + ((x + i) & (GRAIN - 1))] / (1 + Math.abs(i)) / (1 + Math.abs(j))
      const value = 0.5 * sum + 0.5 * fine[y * GRAIN + x]
      out[y * GRAIN + x] = value
      square += value * value
    }
  }
  const width = Math.sqrt(square / out.length)
  tile = out.map((value) => value / width)
  return tile
}

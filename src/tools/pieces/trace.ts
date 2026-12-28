import { createRng, type Rng } from '../../engine/rng'
import { clamp, hash, noise, shading, smooth, tiled, type Pixels } from './relief'
import { fmt, type Box } from './draw'

/* Tracing paper laid over a page: its milk, which is never even, and what handling left on it. */

/** The picture of the milk is smooth, so it is this many times smaller than the sheet. */
const FINE = 0.4

export interface TraceSettings {
  /** The sheet, page px. */
  w: number
  h: number
  /** How much it hides, 0 to 1. */
  milk: number
  /** How uneven it is, 0 to 1. */
  cloud: number
}

/** Noise in several sizes, −1 to 1, the largest `size` px across. */
function clouds(x: number, y: number, size: number, salt: number) {
  let [sum, weight] = [0, 0]
  for (let k = 0; k < 4; k++) {
    const share = 0.55 ** k
    sum += share * noise((x * 2 ** k) / size, (y * 2 ** k) / size, salt + k)
    weight += share
  }
  return sum / weight
}

/** The milk in its own colour: `salt` picks the sheet, no two of which are clouded alike. */
export function traceMilk({ w, h, milk, cloud }: TraceSettings, tone: [number, number, number], salt: number): Pixels {
  const [width, height] = [Math.max(2, Math.round(w * FINE)), Math.max(2, Math.round(h * FINE))]
  const data = new Uint8Array(width * height * 4)
  for (let at = 0; at < width * height; at++) {
    const [x, y] = [((at % width) + 0.5) / FINE, (Math.floor(at / width) + 0.5) / FINE]
    // Wide waves where the sheet lies closer or further off, their edges bent by a second noise, and the pulp's own mottle.
    const bent = 260 * noise(x / 700, y / 700, salt + 11)
    const wave = clouds(x + bent, y - bent, 900, salt)
    const mottle = clouds(x, y, 90, salt + 20)
    const share = milk * (1 + cloud * (1.05 * wave + 0.2 * mottle))
    // The light on it is as slow as its waves.
    const lit = cloud * 60 * clouds(x - bent, y + bent, 1100, salt + 40)
    // Half a step of noise, or a slow change of so little would show as bands.
    const grain = hash(at % width, Math.floor(at / width), salt + 60) - 0.5
    // Old paper is not one grey: it goes to brown in some places and to green in others.
    const aged = cloud * 11 * clouds(x + 500, y + bent, 700, salt + 80)
    for (let c = 0; c < 3; c++) data[at * 4 + c] = Math.round(clamp(tone[c] + lit + [aged, 0, -aged][c] + 5 * cloud * grain, 0, 255))
    data[at * 4 + 3] = Math.round(clamp(clamp(share, 0, 0.96) * 255 + grain * 4, 0, 255))
  }
  return { width, height, data }
}

/** The side of a tile of grain or of wear, px. */
export const TILE = 512

/** The grain of the sheet, as it lets light through: flecks and clots of pulp, flat and without a side the light comes from. */
export function traceGrain(): Pixels {
  const wrapped = tiled(TILE)
  const tones = new Float32Array(TILE * TILE)
  for (let at = 0; at < tones.length; at++) {
    const [x, y] = [at % TILE, Math.floor(at / TILE)]
    const clots = 0.6 * wrapped(x, y, TILE / 16, 71) + 0.4 * wrapped(x, y, TILE / 8, 72)
    tones[at] = 0.075 * (hash(x, y, 73) * 2 - 1) + 0.045 * wrapped(x, y, TILE / 2, 74) + 0.022 * clots
  }
  return shading(tones, TILE, TILE)
}

/**
 * Where ink has come off a sheet that was handled, in one colour: pinholes that crowd together in places and leave others
 * whole. `amount` is 0 to 1.
 */
export function traceWear(amount: number, color: [number, number, number]): Pixels {
  const wrapped = tiled(TILE)
  const data = new Uint8Array(TILE * TILE * 4)
  for (let at = 0; at < TILE * TILE; at++) {
    const [x, y] = [at % TILE, Math.floor(at / TILE)]
    const crowd = 0.65 * wrapped(x, y, 8, 81) + 0.35 * wrapped(x, y, 32, 82)
    const hole = 0.5 * wrapped(x, y, TILE / 2, 83) + 0.32 * wrapped(x, y, TILE / 4, 84) + 0.18 * (hash(x, y, 85) * 2 - 1)
    const from = 0.62 - 0.42 * amount - 0.3 * crowd
    for (let c = 0; c < 3; c++) data[at * 4 + c] = color[c]
    data[at * 4 + 3] = Math.round(255 * (0.75 * smooth(from, from + 0.3, hole) + 0.1 * amount))
  }
  return { width: TILE, height: TILE, data }
}

/**
 * Scratches, loose fibres and dust as SVG in the sheet's own px. They break the surface, so they are white, and they lie
 * over what shows through. `amount` is 0 to 1.
 */
export function traceMarks(w: number, h: number, amount: number, rng: Rng): string {
  if (amount <= 0) return ''
  // Each kind has a chance of its own, so a higher setting adds marks to the ones that are there.
  const [scratched, pulp, dust, salt] = Array.from({ length: 4 }, () => Math.floor(rng.next() * 1e6))
  let chance = createRng(scratched)
  const between = (from: number, to: number) => from + (to - from) * chance.next()
  const size = (w * h) / (1600 * 2000)
  const count = (most: number) => Math.round(most * amount * size)
  const parts: string[] = []
  const line = (d: string, wide: number, shows: number) => parts.push(`<path d="${d}" stroke-width="${fmt(wide)}" stroke-opacity="${fmt(shows)}" />`)

  // Scratches come in bundles: something was drawn over the sheet once, and left a few lines the same way.
  for (let k = count(9); k > 0; k--) {
    const [x, y, turn] = [between(0, w), between(0, h), between(0, Math.PI)]
    const long = between(160, 900) * Math.sqrt(size)
    for (let i = Math.round(between(1, 4)); i > 0; i--) {
      const lean = turn + between(-0.05, 0.05)
      const [px, py] = [x + between(-46, 46), y + between(-46, 46)]
      const own = long * between(0.35, 1)
      const [dx, dy, bow] = [own * Math.cos(lean), own * Math.sin(lean), between(-0.03, 0.03) * own]
      line(`M${fmt(px)} ${fmt(py)}q${fmt(dx / 2 - bow * Math.sin(lean))} ${fmt(dy / 2 + bow * Math.cos(lean))} ${fmt(dx)} ${fmt(dy)}`, between(0.5, 1.5), between(0.1, 0.34))
    }
  }
  // Fibres of the pulp.
  chance = createRng(pulp)
  for (let k = count(80); k > 0; k--) {
    const [turn, long] = [between(0, 2 * Math.PI), between(8, 34)]
    const [dx, dy] = [long * Math.cos(turn), long * Math.sin(turn)]
    const bow = between(-0.16, 0.16)
    line(`M${fmt(between(0, w))} ${fmt(between(0, h))}q${fmt(dx / 2 - dy * bow)} ${fmt(dy / 2 + dx * bow)} ${fmt(dx)} ${fmt(dy)}`, between(0.5, 1), between(0.06, 0.18))
  }
  // Dust gathers in places.
  chance = createRng(dust)
  for (let k = count(900); k > 0; k--) {
    const [x, y] = [between(0, w), between(0, h)]
    const lies = smooth(-0.1, 0.7, noise(x / 420, y / 420, salt))
    const [r, shows] = [between(0.5, 1.7), between(0.15, 0.5)]
    if (lies > 0.05) line(`M${fmt(x)} ${fmt(y)}h0.01`, 2 * r, shows * lies)
  }
  return `<g fill="none" stroke="#fff" stroke-linecap="round">${parts.join('')}</g>`
}

/** The outline of a sheet cut by hand: straight to the eye, and never outside its box, by at most three times `off`. */
export function traceEdge({ x, y, w, h }: Box, off: number, rng: Rng): string {
  const [least, right, foot] = [1.5 * off, x + w - 1.5 * off, y + h - 1.5 * off]
  const corners = [[x + least, y + least], [right, y + least], [right, foot], [x + least, foot]].map(([a, b]) => [a + rng.float(-off, off), b + rng.float(-off, off)])
  const points = corners.flatMap((from, i) => {
    const to = corners[(i + 1) % 4]
    // A few long, shallow bows on each side, across it.
    return [0, 1, 2, 3, 4].map((step) => {
      const by = step ? rng.float(-off, off) / 2 : 0
      return [from[0] + ((to[0] - from[0]) * step) / 5 + (i % 2 ? by : 0), from[1] + ((to[1] - from[1]) * step) / 5 + (i % 2 ? 0 : by)]
    })
  })
  return `M${points.map(([a, b]) => `${fmt(a)} ${fmt(b)}`).join('L')}Z`
}

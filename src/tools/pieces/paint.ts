import { clamp, hash, noise, smooth, type Pixels } from './relief'
import { PAINTS, type PaintKind } from './places'

/*
 * Paint and ink that landed on a page: a spray can's lines and ink that was thrown. Each is how much paint covers each
 * pixel, in one colour. Lengths are px of a page 1600 wide, whatever number of pixels the picture is made of.
 */

export interface PaintSettings {
  /** How thick a line is, or how large a blot, 1 as it is made. */
  weight: number
  /** How much paint flew off it. */
  loose: number
  /** How much of it ran down. */
  drips: number
}

type Point = [number, number]

/** Numbers 0 to 1 one after the other, the same for the same seed. Every run and every ray has its own (`salt`), so one setting never moves what another one made. */
function dice(seed: number, salt = 977) {
  let count = 0
  const next = () => hash(count++, seed, salt)
  /** A number about 0, spread by 1. */
  const bell = () => Math.sqrt(-2 * Math.log(Math.max(next(), 1e-6))) * Math.cos(2 * Math.PI * next())
  return { next, bell, among: (from: number, to: number) => from + (to - from) * next(), far: () => -Math.log(Math.max(next(), 1e-6)) }
}
type Dice = ReturnType<typeof dice>

/** A cover of paint under way. */
class Cover {
  readonly data: Float32Array
  readonly width: number
  readonly height: number
  /** Pixels to a px of the page. */
  readonly fine: number
  constructor(width: number, height: number, fine: number) {
    this.width = width
    this.height = height
    this.fine = fine
    this.data = new Float32Array(width * height)
  }

  /** A disc; `edge` is how soft its rim is. One that would be cut at the picture's side is left out. */
  disc(x: number, y: number, r: number, edge = 1.2) {
    const { data, width, height, fine } = this
    const [cx, cy, radius] = [x * fine, y * fine, r * fine]
    const room = radius + edge
    if (cx < room || cy < room || cx > width - room || cy > height - room) return
    for (let j = Math.floor(cy - room); j <= cy + room; j++) for (let i = Math.floor(cx - room); i <= cx + room; i++) {
      const on = clamp((radius - Math.hypot(i + 0.5 - cx, j + 0.5 - cy)) / edge + 0.5)
      const at = j * width + i
      if (on > data[at]) data[at] = on
    }
  }

  /** A run of paint down the page, thinner as it goes, with a bead at its end. */
  run(x: number, y: number, long: number, wide: number, sway: number) {
    const step = 1 / this.fine
    const end = Math.min(y + long, this.height / this.fine - 1.4 * wide - 2)
    const at = (down: number) => x + 2.4 * Math.sin(down / 68 + sway)
    for (let down = y; down < end; down += step * 1.5) this.disc(at(down), down, (wide * (1 - 0.35 * ((down - y) / long))) / 2)
    if (end > y) this.disc(at(end), end, wide * 0.62)
  }
}

/** The middle lines of what is sprayed, as points close to each other, in the order the hand went. */
function strokes(kind: PaintKind, { next, among }: Dice): Point[][] {
  const { w, h } = PAINTS[kind]
  const line = ([ax, ay]: Point, [bx, by]: Point, bow: number): Point[] => {
    const long = Math.hypot(bx - ax, by - ay)
    const count = Math.ceil(long / 6)
    return Array.from({ length: count + 1 }, (_, i) => {
      const t = i / count
      const off = bow * Math.sin(Math.PI * t) + 5 * Math.sin(7 * t + 6 * bow)
      return [ax + (bx - ax) * t - ((by - ay) / long) * off, ay + (by - ay) * t + ((bx - ax) / long) * off]
    })
  }
  if (kind === 'ring') {
    // The hand goes round a little more than once and does not meet where it began.
    const [from, more, drift] = [among(-2.2, -0.8), among(0.35, 0.8), among(0.03, 0.08)]
    return [Array.from({ length: 420 }, (_, i) => {
      const t = i / 419
      const turn = from + t * (2 * Math.PI + more)
      return [w / 2 + 0.36 * w * Math.cos(turn) * (1 + drift * (t - 0.5)), 0.44 * h + 0.32 * h * Math.sin(turn) + 26 * (t - 0.5)] as Point
    })]
  }
  const shake = (size: number) => (next() - 0.5) * size
  if (kind === 'line') return [line([0.1 * w, 0.34 * h + shake(30)], [0.9 * w, 0.3 * h + shake(40)], shake(40))]
  if (kind === 'cross') return [line([0.17 * w, 0.14 * h + shake(30)], [0.82 * w, 0.72 * h + shake(40)], shake(50)), line([0.84 * w + shake(20), 0.13 * h], [0.15 * w, 0.74 * h + shake(40)], shake(50))]
  const tip: Point = [0.89 * w, 0.42 * h + shake(24)]
  return [line([0.1 * w, 0.44 * h + shake(40)], tip, shake(70)), line([0.69 * w, 0.14 * h + shake(20)], tip, shake(24)), line(tip, [0.67 * w, 0.74 * h + shake(24)], shake(24))]
}

/** How many runs a sprayed mark has. */
const RUNS = 8

/** Spray: thick in the middle of the stroke, coming apart into dots at its sides, with fat dots from a cap that spits, and runs. */
function spray(cover: Cover, kind: PaintKind, seed: number, { weight, loose, drips }: PaintSettings) {
  const { width, height, fine, data } = cover
  const luck = dice(seed)
  const { w, h } = PAINTS[kind]
  const cloud = kind === 'cloud'
  const paths = cloud
    ? [Array.from({ length: 150 }, (): Point => [w / 2 + 0.13 * w * luck.bell(), 0.42 * h + 0.10 * h * luck.bell()])]
    : strokes(kind, luck)
  const wide = (cloud ? 44 : 23) * weight
  // How thick the mist lies changes slowly, so it is added up on a coarse grid.
  const GRID = 6
  const [columns, rows] = [Math.ceil(w / GRID) + 2, Math.ceil(h / GRID) + 2]
  const mist = new Float32Array(columns * rows)
  const points = paths.flat()
  const far = 3.4 * 2.4 * wide
  const [core, veil] = cloud ? [0.11, 0.02] : [(0.15 * 6) / (0.26 * wide), 0.05 * (6 / (0.26 * wide)) * loose]
  for (const [x, y] of points)
    for (let j = Math.max(0, Math.floor((y - far) / GRID)); j <= Math.min(rows - 1, (y + far) / GRID); j++) for (let i = Math.max(0, Math.floor((x - far) / GRID)); i <= Math.min(columns - 1, (x + far) / GRID); i++) {
      const square = (i * GRID - x) ** 2 + (j * GRID - y) ** 2
      mist[j * columns + i] += core * Math.exp(-square / (2 * wide * wide)) + 0.24 * veil * Math.exp(-square / (11.5 * wide * wide))
    }
  for (let py = 0; py < height; py++) for (let px = 0; px < width; px++) {
    const [x, y] = [(px + 0.5) / fine, (py + 0.5) / fine]
    const [u, v] = [x / GRID, y / GRID]
    const [i, j] = [Math.floor(u), Math.floor(v)]
    const [fx, fy] = [u - i, v - j]
    const at = j * columns + i
    const thick = (mist[at] * (1 - fx) + mist[at + 1] * fx) * (1 - fy) + (mist[at + columns] * (1 - fx) + mist[at + columns + 1] * fx) * fy
    if (thick < 0.01) continue
    // It thins out to nothing before the picture ends.
    const side = smooth(0, 36, Math.min(x, y, w - x, h - y))
    const dots = 1.5 * noise(x / 1.7, y / 1.7, seed + 11) + 0.9 * noise(x / 3.4, y / 3.4, seed + 12)
    data[py * width + px] = smooth(-0.5, 0.7, dots + ((1 - Math.exp(-1.5 * thick)) * side - 0.5) * 6.2) * smooth(0.01, 0.06, thick * side)
  }
  const flown = dice(seed, 31)
  const dots = Math.round(Math.min(5200, (cloud ? 2600 : 1.5 * points.length * 6)) * loose)
  for (let k = 0; k < dots; k++) {
    const [x, y] = points[Math.floor(flown.next() * points.length)]
    const out = Math.abs(flown.bell()) * 3.3 * wide + 0.7 * wide
    const turn = 2 * Math.PI * flown.next()
    const [size, spat, fat] = [flown.next(), flown.next(), flown.next()]
    cover.disc(x + out * Math.cos(turn), y + out * Math.sin(turn), 0.7 + 2.2 * size ** 5 + (spat < 0.014 ? 2 + 4 * fat : 0))
  }
  // They run further as there are more drips, so keys on it let the paint run.
  for (let k = 0; k < RUNS && drips > 0; k++) {
    const own = dice(seed, 101 + k)
    const [x, y] = points[Math.floor(own.next() * points.length)]
    // A cloud is thin at its sides, and nothing runs from there.
    const [fromX, fromY] = cloud ? [w / 2 + 0.5 * (x - w / 2), 0.42 * h + 0.5 * (y - 0.42 * h)] : [x, y]
    cover.run(fromX + 0.3 * wide * own.bell(), fromY + 0.4 * wide, drips * (0.6 * wide + 0.48 * h * own.next() * Math.sqrt(own.next())), own.among(5.5, 9.5) * Math.sqrt(weight), 6 * own.next())
  }
}

/** One blot: round, with a rim pushed out where drops left it, and those drops on their way. `lean` is the side it was thrown to. */
function blot(cover: Cover, seed: number, salt: number, x: number, y: number, r: number, loose: number, lean: number, push: number) {
  const AROUND = 720
  const luck = dice(seed, salt)
  const rim = new Float32Array(AROUND)
  for (let k = 2; k < 22; k++) {
    const [size, phase] = [(0.06 / k ** 0.6) * luck.bell(), 2 * Math.PI * luck.next()]
    for (let i = 0; i < AROUND; i++) rim[i] += size * Math.cos((k * i * 2 * Math.PI) / AROUND + phase)
  }
  const rays = Math.round(luck.among(26, 40) * Math.min(1, 0.35 + 0.65 * loose) * Math.min(1, r / 70))
  for (let k = 0; k < rays; k++) {
    const luck = dice(seed, salt + 1 + k)
    const turn = push > 0 ? lean + ((0.9 + 2.2 * luck.next()) * luck.bell()) / (1 + push) : 2 * Math.PI * luck.next()
    const ahead = 1 + push * Math.max(-0.6, Math.cos(turn - lean))
    const out = Math.min(0.7, 0.11 * luck.far() * ahead)
    const spread = luck.among(2, 5)
    const middle = (((turn / (2 * Math.PI)) % 1) + 1) * AROUND
    for (let i = Math.floor(middle - 4 * spread); i <= middle + 4 * spread; i++) rim[((i % AROUND) + AROUND) % AROUND] += out * Math.exp(-(((i - middle) / spread) ** 2))
    let gone = r * (1 + out + 0.05)
    cover.disc(x + gone * Math.cos(turn), y + gone * Math.sin(turn), r * (0.022 + 0.05 * luck.next() ** 2))
    for (let j = 0; j < Math.round(luck.among(1, 7) * ahead * loose); j++) {
      gone += r * (0.16 * luck.far() + 0.03)
      const way = turn + 0.03 * luck.bell()
      const size = Math.max(0.9, r * 0.055 * luck.next() ** 2.2)
      // A drop that lands aslant leaves a short tail.
      for (let e = 0; e < 1 + Math.floor(3 * luck.next()); e++) cover.disc(x + (gone + e * size * 0.8) * Math.cos(way), y + (gone + e * size * 0.8) * Math.sin(way), size * (1 - 0.16 * e))
    }
  }
  const { data, width, height, fine } = cover
  const room = r * 2.2
  for (let py = Math.max(0, Math.floor((y - room) * fine)); py < Math.min(height, (y + room) * fine); py++) for (let px = Math.max(0, Math.floor((x - room) * fine)); px < Math.min(width, (x + room) * fine); px++) {
    const [dx, dy] = [(px + 0.5) / fine - x, (py + 0.5) / fine - y]
    const around = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) * AROUND
    const i = Math.floor(around)
    const edge = rim[i % AROUND] * (1 - around + i) + rim[(i + 1) % AROUND] * (around - i)
    const on = clamp(((r * (1 + edge) - Math.hypot(dx, dy)) * fine) / 1.3 + 0.5)
    if (on > data[py * width + px]) data[py * width + px] = on
  }
}

function thrown(cover: Cover, kind: PaintKind, seed: number, { weight, loose, drips }: PaintSettings) {
  const luck = dice(seed)
  const { w, h } = PAINTS[kind]
  const big: [number, number, number][] = []
  const lean = 2 * Math.PI * luck.next()
  if (kind === 'blot') big.push([w / 2, 0.47 * h, 0.2 * w * weight])
  if (kind === 'splash') {
    big.push([luck.among(0.34, 0.46) * w, luck.among(0.36, 0.48) * h, 0.125 * w * weight], [luck.among(0.66, 0.78) * w, luck.among(0.54, 0.68) * h, 0.07 * w * weight])
    for (let k = 0; k < 5; k++) big.push([luck.among(0.14, 0.86) * w, luck.among(0.16, 0.82) * h, luck.among(0.008, 0.026) * w * weight])
  }
  if (kind === 'streak') {
    // Flicked off a brush: the drops leave it one behind the other, smaller as the brush runs out.
    const [from, to] = [luck.among(0.56, 0.68) * h, luck.among(0.26, 0.38) * h]
    let x = 0.14 * w
    while (x < 0.94 * w) {
      const t = (x / w - 0.14) / 0.8
      const r = 0.056 * w * weight * (1 - 0.82 * t) * (0.3 + 0.9 * luck.next() ** 1.4)
      big.push([x, from + (to - from) * t - 0.1 * h * Math.sin(Math.PI * t) + 0.035 * h * luck.bell(), Math.max(3, r)])
      x += 1.5 * r + w * 0.016 * (1 + 2.5 * luck.next())
    }
  }
  const along = kind === 'streak' ? Math.atan2(-0.28 * h, 0.8 * w) : lean
  big.forEach(([x, y, r], index) => {
    const own = dice(seed, 5000 + 100 * index)
    // What is flicked lands flat and is dragged on by its own speed.
    if (kind === 'streak') {
      const tail = r * own.among(1.6, 4.2)
      for (let gone = 0; gone < tail; gone += 0.8) cover.disc(x + gone * Math.cos(along), y + gone * Math.sin(along) + 0.05 * r * Math.sin(gone / r), r * (1 - gone / tail) ** 0.8 * (0.9 + 0.1 * Math.cos(gone / (0.3 * r + 2))))
    }
    blot(cover, seed, 5001 + 100 * index, x, y, r, loose, along, kind === 'streak' ? 1.6 : kind === 'splash' ? 0.7 : 0)
    if (r > 0.03 * w || (kind === 'streak' && r > 20))
      for (let k = Math.floor(2.99 * own.next()); k > 0 && drips > 0; k--) cover.run(x + 0.7 * r * (2 * own.next() - 1), y + 0.5 * r, drips * (0.6 * r + (0.3 * h + r) * own.next()), own.among(6, 11), 6 * own.next())
  })
  const flown = dice(seed, 31)
  for (let k = 0; k < Math.round(190 * loose); k++) {
    const [x, y, r] = big[Math.floor(flown.next() * Math.min(big.length, kind === 'streak' ? big.length : 2))]
    const turn = 2 * Math.PI * flown.next()
    const out = 1.1 * r + 0.13 * w * flown.far()
    cover.disc(x + out * Math.cos(turn), y + out * Math.sin(turn), 0.8 + 4.5 * flown.next() ** 4)
  }
}

const SPRAYED: readonly PaintKind[] = ['ring', 'line', 'cross', 'arrow', 'cloud']
export const isSprayed = (kind: PaintKind) => SPRAYED.includes(kind)

/** A mark of paint in one colour (#rrggbb), `fine` pixels to a px of the page. */
export function paintPixels(kind: PaintKind, seed: number, settings: PaintSettings, color: string, fine: number): Pixels {
  const { w, h } = PAINTS[kind]
  const cover = new Cover(Math.round(w * fine), Math.round(h * fine), fine)
  const sprayed = isSprayed(kind)
  ;(sprayed ? spray : thrown)(cover, kind, seed, settings)
  const own = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
  const { width, height, data } = cover
  const pixels = new Uint8Array(width * height * 4)
  for (let at = 0; at < data.length; at++) {
    for (let channel = 0; channel < 3; channel++) pixels[at * 4 + channel] = own[channel]
    if (!data[at]) continue
    const [x, y] = [(at % width) / fine, Math.floor(at / width) / fine]
    // Thrown ink dries paler where it stood thin; spray lies even.
    const lies = sprayed ? 0.97 : 0.965 + 0.035 * noise(x / 90, y / 90, seed + 31)
    pixels[at * 4 + 3] = Math.round(255 * clamp(data[at] * lies))
  }
  return { width, height, data: pixels }
}

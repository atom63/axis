import { noise } from '../pieces/relief'
import { block, disc, fill, many, open, polar, px, shut, stroke, TAU, whereOver, within, type Sheet } from './draw'

/* Instruments and data: what measures, records or carries a signal. None of them says anything true. */

/** The lit part of a moon; `phase` 0 is new, a half is full, 1 is new again. */
function moon(cx: number, cy: number, r: number, phase: number): string {
  const lit = ((phase % 1) + 1) % 1
  const bulge = Math.cos(TAU * lit) * r
  const waxing = lit < 0.5
  const [out, back] = waxing ? [1, bulge > 0 ? 0 : 1] : [0, bulge > 0 ? 1 : 0]
  return `M${px(cx)} ${px(cy - r)}A${px(r)} ${px(r)} 0 0 ${out} ${px(cx)} ${px(cy + r)}A${px(Math.max(0.01, Math.abs(bulge)))} ${px(r)} 0 0 ${back} ${px(cx)} ${px(cy - r)}Z`
}

/** Moons that go round a striped body, each in its own light. */
export function orbit(sheet: Sheet): string {
  const { w, h, line, dense, run, rng } = sheet
  const [cx, cy] = [w / 2, h / 2]
  const full = Math.min(w, h) / 2
  const body = full * 0.2
  const moons = [many(3, 6, dense), many(5, 11, dense)]
  const sizes = [full * 0.062, full * 0.078]
  const tracks = [full * 0.48, full - sizes[1] - line * 1.5]
  const from = rng.float(0, TAU)
  const gaps: string[] = []
  const bright: string[] = []
  const rims: string[] = []
  moons.forEach((count, ring) => {
    for (let i = 0; i < count; i += 1) {
      const angle = from + (TAU * (i + (ring ? -run : run))) / count
      const [x, y] = polar(cx, cy, tracks[ring], angle)
      gaps.push(disc(x, y, sizes[ring] + line * 1.5))
      rims.push(disc(x, y, sizes[ring]))
      bright.push(moon(x, y, sizes[ring], (Math.cos(angle) + 1) / 4 + 0.25))
    }
  })
  const ticks = Array.from({ length: 72 }, (_, i) => open([polar(cx, cy, full * (i % 6 ? 0.7 : 0.665), (TAU * i) / 72), polar(cx, cy, full * 0.73, (TAU * i) / 72)]))
  const slats = Array.from({ length: 5 }, (_, i) => block(cx - body, cy - body * 0.1 + body * i * 0.24, body * 2, body * (0.05 + 0.03 * i)))
  return `<mask id="tracks"><rect width="${px(w)}" height="${px(h)}" fill="#fff" /><path d="${gaps.join('')}" fill="#000" /></mask><g mask="url(#tracks)">${stroke(tracks.map((r) => disc(cx, cy, r)).join(''), sheet)}</g>${stroke(ticks.join(''), sheet, 0.8)}${stroke(rims.join(''), sheet, 0.7)}${fill(bright.join(''), sheet)}
<mask id="slats"><rect width="${px(w)}" height="${px(h)}" fill="#fff" /><path d="${slats.join('')}" fill="#000" /></mask><g mask="url(#slats)">${fill(disc(cx, cy, body), sheet)}</g>${stroke(disc(cx, cy, body + line * 3), sheet, 0.7)}`
}

/** A month of moons in a row. */
export function phases(sheet: Sheet): string {
  const { w, h, line, dense, run } = sheet
  const upright = h > w
  const [long, deep] = upright ? [h, w] : [w, h]
  const count = Math.max(3, Math.min(2 * many(2, 7, dense) + 1, Math.floor(long / (deep * 0.5))))
  const pitch = long / count
  const r = Math.min(deep / 2, pitch * 0.38) - line / 2
  const spot = (i: number): [number, number] => (upright ? [w / 2, pitch * (i + 0.5)] : [pitch * (i + 0.5), h / 2])
  const moons = Array.from({ length: count }, (_, i) => moon(...spot(i), r, (i + 0.5) / count + run))
  const dots = Array.from({ length: count - 1 }, (_, i) => disc(...spot(i + 0.5), Math.max(line * 0.9, pitch * 0.025)))
  return fill(moons.join('') + dots.join(''), sheet) + stroke(Array.from({ length: count }, (_, i) => disc(...spot(i), r)).join(''), sheet, 0.6)
}

/** Waves on squared paper. */
export function scope(sheet: Sheet): string {
  const { w, h, line, dense, run, rng } = sheet
  const rows = many(4, 9, dense)
  const columns = Math.max(4, Math.round((w / h) * rows))
  const [cw, ch] = [(w - line) / columns, (h - line) / rows]
  const grid = Array.from({ length: columns + 1 }, (_, i) => `M${px(line / 2 + i * cw)} ${px(line / 2)}V${px(h - line / 2)}`).join('') + Array.from({ length: rows + 1 }, (_, i) => `M${px(line / 2)} ${px(line / 2 + i * ch)}H${px(w - line / 2)}`).join('')
  const turns = Math.max(1, Math.round(w / h))
  const wave = (beats: number, tall: number, shift: number, way: number) => open(Array.from({ length: 241 }, (_, i) => [(w * i) / 240, h / 2 - Math.sin(TAU * ((beats * i) / 240 + shift - way * run)) * h * tall] as const))
  const waves = [wave(turns + rng.int(0, 2), 0.36, rng.next(), 1), wave(turns + rng.int(2, 4), 0.24, rng.next(), -1), wave(turns, 0.14, rng.next(), 2)]
  return stroke(grid, sheet, 0.5) + within(block(line / 2, line / 2, w - line, h - line), stroke(waves[0], sheet, 2.6) + stroke(waves[1] + waves[2], sheet, 1.3))
}

/** A scale with two pointers that go to and fro. */
export function ruler(sheet: Sheet): string {
  const { w, h, line, dense, run, rng } = sheet
  // Never so many that the ticks run together.
  const groups = Math.max(1, Math.min(Math.round((w / h) * (0.5 + 0.9 * dense)), Math.floor(w / (line * 26))))
  const ticks = groups * 10
  const top = h * 0.42
  // Flush with its box; only on a short one the pointers need room at the ends.
  const half = Math.min(h * 0.17, w * 0.05)
  const tip = top - line * 2
  const tall = Math.min(tip, half * 2.4)
  const inset = Math.max(line / 2, half - w * 0.015)
  const x = (t: number) => inset + (w - inset * 2) * t
  const marks = Array.from({ length: ticks + 1 }, (_, i) => `M${px(x(i / ticks))} ${px(top)}V${px(top + (h - top) * (i % 10 ? (i % 5 ? 0.34 : 0.6) : 1))}`)
  const sway = (by: number, beat: number) => Math.sin(TAU * (run + beat)) * by - Math.sin(TAU * beat) * by
  const pointer = (t: number) => shut([[x(t) - half, tip - tall], [x(t) + half, tip - tall], [x(t), tip]])
  return stroke(marks.join('') + `M${px(x(0))} ${px(top)}H${px(x(1))}`, sheet) + fill(pointer(rng.float(0.16, 0.34) + sway(0.07, 0.1)) + pointer(rng.float(0.62, 0.84) + sway(0.07, 0.45)), sheet)
}

const SLANT = Math.SQRT2 - 1

/** A bundle of traces that leaves a chip and fans out to its pads, with a signal on the way. */
export function circuit(sheet: Sheet): string {
  const { w, h, line, dense, run, rng } = sheet
  const half = Math.max(2, Math.min(many(3, 9, dense), Math.floor(h / (line * 12))))
  const gap = Math.min((h * 0.44) / (half * 2), line * 5)
  const pad = Math.min(gap * 0.5, line * 2.4)
  const chip = Math.min(w * 0.24, h * 0.62)
  const fan = Math.min(h / 2 - gap * half - pad - line, w * 0.3)
  const bend = chip + (w - chip) * rng.float(0.16, 0.26)
  const paths: [number, number][][] = []
  const pads: string[] = []
  const signals: string[] = []
  for (const side of [-1, 1]) {
    for (let k = 0; k < half; k += 1) {
      const y = h / 2 + side * gap * (k + 0.5)
      // Traces that run side by side keep their distance round a bend only when the outer one turns a little later.
      const turn = bend - SLANT * gap * k + gap * half * SLANT
      const short = ((k * 2 + (side > 0 ? 1 : 0)) % 4) * (w - chip) * 0.06
      const end = Math.max(turn + fan + pad * 3, w - pad - line - short)
      const points: [number, number][] = [[chip, y], [turn, y], [turn + fan, y + side * fan], [end - pad, y + side * fan]]
      paths.push(points)
      pads.push(disc(end, y + side * fan, pad))
      const lengths = points.slice(1).map(([x2, y2], i) => Math.hypot(x2 - points[i][0], y2 - points[i][1]))
      let left = (((k * 0.37 + (side > 0 ? 0.5 : 0) + run) % 1) + 1) % 1 * lengths.reduce((a, b) => a + b, 0)
      const leg = lengths.findIndex((length) => (left <= length ? true : ((left -= length), false)))
      const [a, b] = [points[Math.max(0, leg)], points[Math.max(0, leg) + 1]]
      signals.push(disc(a[0] + ((b[0] - a[0]) * left) / lengths[Math.max(0, leg)], a[1] + ((b[1] - a[1]) * left) / lengths[Math.max(0, leg)], line * 1.7))
    }
  }
  const tall = gap * (half * 2 + 1)
  const [x, y] = [line, h / 2 - tall / 2]
  const die = Math.min(chip * 0.3, tall * 0.4)
  const pins = Array.from({ length: half * 2 }, (_, i) => block(chip - line * 3, h / 2 + gap * (i - half + 0.5) - line, line * 3, line * 2))
  return stroke(paths.map(open).join('') + pads.join(''), sheet) + fill(signals.join(''), sheet) + fill(pins.join('') + `${block(x, y, chip - line * 4, tall)}${block(x + die * 0.6, h / 2 - die * 0.9, die * 1.1, die * 1.8)}`, sheet) + fill(disc(x + die * 1.15, h / 2, die * 0.28), sheet)
}

/** The print of a finger no one has. */
export function finger(sheet: Sheet): string {
  const { w, h, dense, run, rng } = sheet
  const salt = rng.int(1, 9999)
  const ridges = many(9, 19, dense)
  const [ex, ey] = [rng.float(-0.1, 0.1), rng.float(-0.16, 0.02)]
  const d = whereOver(w, h, Math.sqrt(w * h) / 330, (x, y) => {
    const [u, v] = [(x / w) * 2 - 1, (y / h) * 2 - 1]
    const rim = 1 - Math.hypot(u, v) ** 2.4
    const [a, b] = [u - ex, v - ey]
    // A whorl at the heart, loops round it, and lines that lie nearly flat under it.
    const loop = Math.hypot(a * 1.02, b * (b > 0 ? 0.72 : 0.98)) + Math.atan2(b, a) / TAU / ridges
    const low = Math.max(0, b - 0.3)
    const ridge = loop + low * 0.5 * (1 - Math.min(1, Math.sqrt(a * a + 0.02) * 1.3)) + noise(u * 2.2, v * 2.6, salt) * 0.055
    const broken = Math.max(0, noise(u * 9, v * 11, salt + 3) - 0.42) * 6
    return Math.min(2.6 * Math.sin(TAU * (ridge * ridges - run)) + 0.35 - broken, rim * 40)
  })
  return fill(d, sheet)
}

/** A strip of lamps, some lit and some not, the same from both ends. */
export function matrix(sheet: Sheet): string {
  const { w, h, line, dense, run, rng } = sheet
  const rows = many(3, 8, dense)
  const pitch = h / rows
  const columns = Math.max(2, Math.round(w / pitch))
  const wide = w / columns
  const period = Math.max(4, Math.ceil(columns / 2))
  const lamps = Array.from({ length: period * rows }, () => rng.next())
  const beat = Array.from({ length: period * rows }, () => rng.int(1, 3))
  const size = Math.min(pitch, wide) * 0.72
  let [lit, dark] = ['', '']
  for (let c = 0; c < columns; c += 1) {
    const own = Math.min(c, columns - 1 - c) % period
    for (let r = 0; r < rows; r += 1) {
      const at = own * rows + r
      const on = lamps[at] + 0.22 * Math.sin(TAU * (run * beat[at] + lamps[at] * 5)) - 0.22 * Math.sin(TAU * lamps[at] * 5) > 0.46
      const [x, y] = [wide * (c + 0.5) - size / 2, pitch * (r + 0.5) - size / 2]
      if (on) lit += block(x, y, size, size)
      else dark += block(x + line * 0.35, y + line * 0.35, size - line * 0.7, size - line * 0.7)
    }
  }
  return fill(lit, sheet) + stroke(dark, sheet, Math.min(0.7, (size * 0.16) / line))
}

/** A disc whose shine is cut in rays, as an engraver would. */
export function platter(sheet: Sheet): string {
  const { w, h, line, dense, run, rng } = sheet
  const [cx, cy] = [w / 2, h / 2]
  const r = Math.min(w, h) / 2 - line / 2
  const inner = r * 0.37
  const rays = 2 * many(44, 104, dense)
  const beats = [rng.int(1, 2), rng.int(2, 3) * 2]
  const shift = rng.float(0, TAU)
  const shine = Array.from({ length: rays }, (_, i) => {
    const angle = (TAU * i) / rays
    // The same at both ends of every line through the middle, so half a turn is a whole round.
    const light = 0.5 + 0.34 * Math.sin(2 * beats[0] * (angle - Math.PI * run) + shift) + 0.22 * Math.sin(beats[1] * 2 * (angle - Math.PI * run) + 2 * shift)
    const wide = (TAU / rays) * 0.5 * Math.min(0.97, Math.max(0.04, light))
    return shut([polar(cx, cy, inner, angle - wide), polar(cx, cy, r - line * 2.5, angle - wide), polar(cx, cy, r - line * 2.5, angle + wide), polar(cx, cy, inner, angle + wide)])
  })
  const groove = [0.72, 0.735, 0.9].map((share) => disc(cx, cy, r * share)).join('')
  const mask = `<mask id="grooves"><rect width="${px(w)}" height="${px(h)}" fill="#fff" /><path d="${groove}" fill="none" stroke="#000" stroke-width="${px(line)}" /></mask>`
  const teeth = Array.from({ length: 36 }, (_, i) => open([polar(cx, cy, r * 0.27, (TAU * (i + run * 18)) / 36), polar(cx, cy, r * 0.3, (TAU * (i + run * 18)) / 36)]))
  return `${mask}<g mask="url(#grooves)">${fill(shine.join(''), sheet)}</g>${stroke([1, 0.37, 0.34, 0.235].map((share) => disc(cx, cy, r * share)).join('') + teeth.join(''), sheet)}${fill(disc(cx, cy, r * 0.2) + disc(cx, cy, r * 0.11), sheet)}`
}

/** Dots that fly apart and grow as they go. */
export function burst(sheet: Sheet): string {
  const { w, h, dense, run, rng } = sheet
  const r = Math.min(w, h) / 2
  const spokes = many(12, 30, dense)
  const rings = many(4, 8, dense)
  const curl = rng.float(-0.5, 0.5)
  let d = ''
  for (let k = 0; k < rings; k += 1) {
    const t = (k + run) / rings
    const far = r * (0.2 + 0.72 * t)
    const most = Math.min(r * 0.08, (far * Math.PI * 0.8) / spokes, (r * 0.29) / rings)
    const size = most * Math.min(1, t * 5) * (t > 0.82 ? (1 - t) / 0.18 : 1) * (0.5 + 0.5 * t)
    if (size < 0.3) continue
    for (let i = 0; i < spokes; i += 1) d += disc(...polar(w / 2, h / 2, far, (TAU * (i + curl * t * 2)) / spokes), size)
  }
  return fill(d, sheet)
}

/** Slanted bars that close up into a solid. */
export function speed(sheet: Sheet): string {
  const { w, h, dense, run } = sheet
  const slant = h * 0.55
  const bars = Math.max(6, Math.round((w / h) * many(2, 5, dense)))
  const long = w - slant
  const pitch = long / bars
  let d = ''
  for (let i = -1; i < bars; i += 1) {
    const t = Math.max(0, (i + run) / (bars - 1))
    const from = Math.max(0, pitch * (i + run))
    const to = Math.min(long, pitch * (i + run) + pitch * (0.08 + 0.95 * t ** 1.3))
    if (to > from) d += shut([[from + slant, 0], [to + slant, 0], [to, h], [from, h]])
  }
  return `<path d="${d}" fill="${sheet.ink}" />`
}

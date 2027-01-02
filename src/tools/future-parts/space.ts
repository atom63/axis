import { noise } from '../pieces/relief'
import { block, disc, fill, many, open, polar, px, shut, stroke, TAU, whereOver, within, type Sheet } from './draw'

/* Depth and optics: rooms, ground and balls made of lines, and rings and bands that swim before the eye. */

const at = (from: number, to: number, t: number) => from + (to - from) * t

/** A corridor that runs to a point a little off the middle. */
export function tunnel(sheet: Sheet): string {
  const { w, h, line, dense, run, rng } = sheet
  const edge = line / 2
  const [vx, vy] = [w * rng.float(0.36, 0.64), h * rng.float(0.38, 0.62)]
  // Thick lines get fewer walls and an end that is nearer, so that they never run together.
  const pace = Math.max(4.2 / many(5, 13, dense), (44 * line) / Math.min(w, h))
  const END = Math.max(0.09, Math.sqrt((2.6 * line) / (Math.min(w, h) * pace)))
  const wall = (s: number): [number, number][] => [[edge, edge], [w - edge, edge], [w - edge, h - edge], [edge, h - edge]].map(([x, y]) => [at(vx, x, s), at(vy, y, s)])
  const each = Math.min(many(3, 9, dense), Math.max(3, Math.floor((Math.min(w, h) * END) / (line * 2.2))))
  const spokes = wall(1).flatMap(([x, y], i, corners) => {
    const [nx, ny] = corners[(i + 1) % 4]
    return Array.from({ length: each }, (_, k): [number, number] => [at(x, nx, k / each), at(y, ny, k / each)])
  })
  const rings: number[] = []
  for (let i = 1; i < 60; i += 1) {
    const s = 1 / (1 + (i - run) * pace)
    if (s < END) break
    if (s < 1) rings.push(s)
  }
  return stroke(spokes.map(([x, y]) => open([[x, y], [at(vx, x, END), at(vy, y, END)]])).join('') + [1, ...rings].map((s) => shut(wall(s))).join(''), sheet) + fill(shut(wall(END)), sheet)
}

/** Ground that runs to the horizon, with a sun behind it that sinks in slits. */
export function horizon(sheet: Sheet): string {
  const { w, h, line, dense, run, rng } = sheet
  const level = h * 0.56
  const left = rng.chance(0.5)
  const r = Math.min(level - line, w * 0.3)
  const sun = w * (left ? 0.36 : 0.64)
  const slits = many(3, 7, dense)
  const bars = Array.from({ length: slits }, (_, i) => {
    const t = (i + run) / slits
    return block(0, level - r * 0.86 * (1 - t), w, r * 0.13 * t)
  })
  const small = r * rng.float(0.24, 0.34)
  const side = sun + (left ? 1 : -1) * r * 1.5
  // The sky in the slits is the page itself, so they are cut out of the sun, not painted over it.
  const sky = `<mask id="sky"><rect width="${px(w)}" height="${px(level)}" fill="#fff" /><path d="${bars.join('')}" fill="#000" /></mask><g mask="url(#sky)">${fill(disc(sun, level, r), sheet)}</g>${within(block(0, 0, w, level), fill(disc(side, level - small * 0.5, small), sheet), 'above')}`
  const rows = Math.min(many(6, 13, dense), Math.max(3, Math.floor((h * 0.44) / (line * 3.4))))
  const floor = h - line / 2
  const across = Array.from({ length: rows }, (_, i) => level + (floor - level) * ((i + run) / rows) ** 2.1)
  const lanes = Math.min(many(7, 16, dense), Math.max(4, Math.floor(w / (line * 7))))
  const vx = w / 2
  const along = Array.from({ length: lanes * 2 + 1 }, (_, i) => {
    const k = (i - lanes) / lanes
    return open([[vx + k * w * 0.5, level], [vx + k * w * 2.1, floor]])
  })
  return sky + within(block(0, level - line / 2, w, h - level + line / 2), stroke([...across, level, floor].map((y) => open([[0, y], [w, y]])).join('') + along.join(''), sheet))
}

/** A mountain as a net of lines; what stands behind a slope is hidden. */
export function terrain(sheet: Sheet): string {
  const { w, h, dense, run, rng, line } = sheet
  const FINE = 96
  const cells = Math.min(many(14, 33, dense), Math.max(8, Math.floor(w / (line * 6.5))))
  const step = Math.round(FINE / cells)
  const size = cells * step
  const hills = Array.from({ length: 5 }, (_, i) => ({ x: i ? rng.float(0.16, 0.84) : rng.float(0.4, 0.6), y: i ? rng.float(0.15, 0.85) : rng.float(0.42, 0.58), r: i ? rng.float(0.07, 0.15) : rng.float(0.12, 0.17), tall: i ? rng.float(0.16, 0.5) : 1, beat: rng.float(0, TAU) }))
  const ground = (u: number, v: number) => hills.reduce((sum, hill) => sum + hill.tall * (1 + 0.16 * Math.sin(run * TAU + hill.beat) - 0.16 * Math.sin(hill.beat)) * Math.exp(-((u - hill.x) ** 2 + (v - hill.y) ** 2) / (2 * hill.r ** 2)), 0)
  // Seen from one corner, a little from above.
  const flat = (u: number, v: number) => h * 0.99 - h * 0.36 * (2 - u - v) * 0.5 * 1.15 - line
  // Hills that stand one on the other are set lower, so that they stay on the sheet at their highest.
  let lift = h * 0.56
  for (let i = 0; i <= 24; i += 1) for (let j = 0; j <= 24; j += 1) {
    const [u, v] = [i / 24, j / 24]
    const most = hills.reduce((sum, hill) => sum + hill.tall * (1 + 0.16 - 0.16 * Math.sin(hill.beat)) * Math.exp(-((u - hill.x) ** 2 + (v - hill.y) ** 2) / (2 * hill.r ** 2)), 0)
    if (most > 0.01) lift = Math.min(lift, (flat(u, v) - line) / most)
  }
  const spot = (u: number, v: number): [number, number] => [line + (w - 2 * line) * (0.5 + (u - v) * 0.5), flat(u, v) - ground(u, v) * lift]
  const points = Array.from({ length: (size + 1) ** 2 }, (_, i) => spot((i % (size + 1)) / size, Math.floor(i / (size + 1)) / size))
  const point = (i: number, j: number) => points[j * (size + 1) + i]
  // From the far corner to the near one, each cell covers what it stands in front of.
  let net = ''
  for (let sum = 0; sum <= 2 * (cells - 1); sum += 1) {
    for (let c = Math.max(0, sum - cells + 1); c <= Math.min(cells - 1, sum); c += 1) {
      const [i, j] = [c * step, (sum - c) * step]
      const side = Array.from({ length: step }, (_, k) => k)
      net += `<path d="${shut([...side.map((k) => point(i + k, j)), ...side.map((k) => point(i + step, j + k)), ...side.map((k) => point(i + step - k, j + step)), ...side.map((k) => point(i, j + step - k))])}" />`
    }
  }
  return `<mask id="ground"><g fill="#000" stroke="#fff" stroke-width="${px(line)}" stroke-linejoin="round">${net}</g></mask><g mask="url(#ground)">${fill(block(0, 0, w, h), sheet)}</g>`
}

/** A ball wound with bands. */
export function ball(sheet: Sheet): string {
  const { w, h, dense, run, rng } = sheet
  const r = Math.min(w, h) / 2
  const bands = many(8, 26, dense)
  const [tilt, lean, twist] = [rng.float(0.5, 1), rng.float(0, TAU), rng.float(0.25, 0.6)]
  const [c, s] = [Math.cos(lean), Math.sin(lean)]
  const d = whereOver(r * 2, r * 2, r / 190, (x, y) => {
    const [u, v] = [x / r - 1, y / r - 1]
    const far = u * u + v * v
    if (far >= 1) return -1
    const z = Math.sqrt(1 - far)
    const [a, b] = [u * c - v * s, u * s + v * c]
    const pole = b * Math.cos(tilt) + z * Math.sin(tilt)
    const depth = z * Math.cos(tilt) - b * Math.sin(tilt)
    const wave = Math.sin(TAU * ((bands / 2) * (Math.asin(Math.max(-1, Math.min(1, pole))) / Math.PI + 0.5 + twist * 0.3 * (1 - pole * pole) * Math.sin(2 * Math.atan2(a, depth) + 1)) - run))
    return Math.min(wave * 3, (1 - Math.sqrt(far)) * 190)
  }, 1.6)
  return `<g transform="translate(${px(w / 2 - r)} ${px(h / 2 - r)})">${fill(d, sheet)}</g>`
}

/** Rings cut across and slipped by half a ring. */
export function ripple(sheet: Sheet): string {
  const { w, h, dense, run, rng } = sheet
  const r = Math.min(w, h) / 2
  const rings = many(5, 14, dense)
  const pitch = r / rings
  const cuts = 2 * rng.int(1, 3)
  const from = rng.float(0, TAU / 4)
  let d = ''
  for (let c = 0; c < cuts; c += 1) {
    const [a, b] = [from + (TAU * c) / cuts, from + (TAU * (c + 1)) / cuts]
    for (let i = -1; i <= rings; i += 1) {
      const inner = Math.min(r, Math.max(0, pitch * (i + run + (c % 2 ? 0.5 : 0))))
      const outer = Math.min(r, Math.max(0, pitch * (i + run + (c % 2 ? 1 : 0.5))))
      if (outer - inner < 0.05) continue
      const wide = b - a > Math.PI - 1e-6 ? 1 : 0
      const [p, q, s, t] = [polar(w / 2, h / 2, outer, a), polar(w / 2, h / 2, outer, b), polar(w / 2, h / 2, inner, b), polar(w / 2, h / 2, inner, a)]
      d += `M${px(p[0])} ${px(p[1])}A${px(outer)} ${px(outer)} 0 ${wide} 1 ${px(q[0])} ${px(q[1])}L${px(s[0])} ${px(s[1])}${inner > 0.05 ? `A${px(inner)} ${px(inner)} 0 ${wide} 0 ${px(t[0])} ${px(t[1])}` : ''}Z`
    }
  }
  return fill(d, sheet)
}

/** A globe of lines that leans and turns. */
export function globe(sheet: Sheet): string {
  const { w, h, line, dense, run, rng } = sheet
  const r = Math.min(w, h) / 2 - line / 2
  const [tip, lean] = [rng.float(0.3, 0.62), rng.float(-0.5, 0.5)]
  const [meridians, circles] = [many(8, 24, dense), many(5, 13, dense)]
  const shown = (lat: number, lon: number): [number, number] | undefined => {
    const [x, y, z] = [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)]
    const [up, near] = [y * Math.cos(tip) - z * Math.sin(tip), y * Math.sin(tip) + z * Math.cos(tip)]
    return near < 0 ? undefined : [w / 2 + r * (x * Math.cos(lean) + up * Math.sin(lean)), h / 2 - r * (up * Math.cos(lean) - x * Math.sin(lean))]
  }
  const trail = (point: (t: number) => [number, number] | undefined) => {
    let d = ''
    let down = false
    for (let i = 0; i <= 72; i += 1) {
      const here = point(i / 72)
      if (here) d += `${down ? 'L' : 'M'}${px(here[0])} ${px(here[1])}`
      down = !!here
    }
    return d
  }
  const pole = Math.PI / 2 - Math.PI / (circles + 1)
  const long = Array.from({ length: meridians }, (_, i) => trail((t) => shown(at(-pole, pole, t), (TAU * (i + run)) / meridians)))
  const flat = Array.from({ length: circles }, (_, i) => trail((t) => shown(-Math.PI / 2 + (Math.PI * (i + 1)) / (circles + 1), TAU * t)))
  return stroke(long.join('') + flat.join(''), sheet) + stroke(disc(w / 2, h / 2, r), sheet)
}

/** One shape inside another, each a little turned, down to a point. */
export function twist(sheet: Sheet): string {
  const { w, h, line, dense, run, rng } = sheet
  const sides = rng.int(3, 6)
  const r = Math.min(w, h) / 2 - line
  // Each one's corners lie on the sides of the one round it.
  const lessOf = (turn: number) => Math.cos(Math.PI / sides) / Math.cos(Math.PI / sides - turn)
  let turn = (TAU / sides) * (0.34 - 0.24 * dense)
  while (r * (1 - lessOf(turn)) < line * 3.4 && turn < (TAU / sides) * 0.4) turn += TAU / sides / 50
  const less = lessOf(turn)
  let d = ''
  for (let i = 0, own = r; !i || own > Math.max((line * 0.9) / (1 - less), r * 0.035); i += 1, own *= less) d += shut(Array.from({ length: sides }, (_, k) => polar(w / 2, h / 2, own, i * turn - Math.PI / 2 + (TAU * (k + run)) / sides)))
  return stroke(d, sheet)
}

/** A row of rings that open and close one after another, as a coil does. */
export function chain(sheet: Sheet): string {
  const { w, h, line, dense, run } = sheet
  const upright = h > w
  const [long, deep] = upright ? [h, w] : [w, h]
  const r = deep / 2 - line / 2
  const links = Math.max(5, Math.round(Math.min((long / deep) * (2.2 + 5 * dense), long / (line * 3.4))))
  const waves = Math.max(1, Math.round(long / deep / 4))
  const d = Array.from({ length: links }, (_, i) => {
    const t = i / (links - 1)
    const along = at(r + line / 2, long - r - line / 2, t)
    const wide = r * (0.56 - 0.44 * Math.cos(TAU * (waves * t + run)))
    const [cx, cy, rx, ry] = upright ? [deep / 2, along, r, wide] : [along, deep / 2, wide, r]
    return `M${px(cx - rx)} ${px(cy)}a${px(rx)} ${px(ry)} 0 1 0 ${px(rx * 2)} 0a${px(rx)} ${px(ry)} 0 1 0 ${px(-rx * 2)} 0Z`
  })
  return stroke(d.join(''), sheet)
}

/** Bands that flow like the grain of wood or oil on water. */
export function flow(sheet: Sheet): string {
  const { w, h, dense, run, rng } = sheet
  const salt = rng.int(1, 9999)
  const m = Math.min(w, h)
  const bands = many(4, 11, dense)
  const d = whereOver(w, h, Math.max(1.6, Math.sqrt(w * h) / 330), (x, y) => {
    const [u, v] = [x / m, y / m]
    const swell = noise(u * 1.1, v * 1.5, salt) * 0.34 + noise(u * 2.3 + 7, v * 2.6, salt + 1) * 0.1
    return 2.4 * Math.sin(TAU * (bands * (v + swell) * 0.62 + run)) + 0.5 * noise(u * 1.7, v * 1.7, salt + 2)
  })
  return within(block(0, 0, w, h), fill(d, sheet))
}

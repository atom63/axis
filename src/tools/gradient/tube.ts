import { lightness, ramp, STEPS } from './colors'
import { blurred, coarse, read } from './field'
import type { Paint, Setting } from './shapes'

/** A place on the tube's middle line: across, down, and towards the eye. */
type Point = [x: number, y: number, z: number]

/** How the tube lies, as points it is drawn to; `round` closes it. */
const LOOP: Point[] = [[-1.9, -0.1, 0], [-1.1, -0.3, 0], [-0.75, -0.42, 0], [-0.3, -0.62, 0], [0.3, -0.55, 0], [0.46, -0.02, 0], [0.16, 0.4, 0], [-0.34, 0.3, 0], [-0.42, -0.12, 0.05], [0, -0.26, 0.22], [0.34, 0.16, 0.36], [0.5, 0.62, 0.36], [0.62, 1, 0.36], [0.75, 1.5, 0.36], [0.9, 2.2, 0.36]]
const WAVE: Point[] = [[-1.6, -1.5, 0], [-0.9, -0.85, 0], [-0.1, -0.68, 0], [0.42, -0.5, 0], [0.36, -0.16, 0], [-0.1, -0.08, 0], [-0.44, 0.1, 0], [-0.36, 0.42, 0], [0.1, 0.52, 0], [0.7, 0.72, 0], [1.4, 1.2, 0], [2, 1.8, 0]]
const KNOT = Array.from({ length: 36 }, (_, i): Point => {
  const a = (i / 36) * Math.PI * 2 + 0.3
  return [0.182 * (Math.sin(a) + 2 * Math.sin(2 * a)), 0.19 * (Math.cos(a) - 2 * Math.cos(2 * a)) + 0.03, -0.17 * Math.sin(3 * a)]
})
const WAYS = [{ points: LOOP, r: 0.135 }, { points: KNOT, r: 0.112, round: true }, { points: WAVE, r: 0.13 }]

/** A smooth line drawn to the points (a cubic B-spline), `per` steps for each. */
function line(points: Point[], per: number, round = false): Point[] {
  const own = round ? [...points, ...points.slice(0, 3)] : points
  const out: Point[] = []
  for (let i = 0; i + 3 < own.length; i += 1) {
    for (let k = 0; k < per; k += 1) {
      const t = k / per
      const b = [(1 - t) ** 3, 3 * t ** 3 - 6 * t * t + 4, -3 * t ** 3 + 3 * t * t + 3 * t + 1, t ** 3]
      out.push([0, 1, 2].map((c) => b.reduce((sum, share, j) => sum + (share * own[i + j][c]) / 6, 0)) as Point)
    }
  }
  if (round) out.push(out[0])
  return out
}

/**
 * The line with every turn made `slack` as strong, and none tighter than `limit` (turn for each length). Pulling the points
 * towards a straight line instead would close a loop to nothing on the way, tighter than the tube is thick.
 */
function eased(line: Point[], slack: number, limit: number): Point[] {
  const steps = line.slice(1).map(([x, y], i) => [x - line[i][0], y - line[i][1]])
  const long = steps.map(([x, y]) => Math.hypot(x, y))
  const turns = steps.map(([x, y], i) => {
    if (!i) return 0
    const [a, b] = steps[i - 1]
    return Math.atan2(a * y - b * x, a * x + b * y) * slack
  })
  // A turn too tight is handed on to the places beside it, so the line still goes round as far.
  for (let pass = 0; pass < 400; pass += 1) {
    const over = turns.map((turn, i) => {
      const most = i ? (limit * (long[i - 1] + long[i])) / 2 : 0
      return Math.sign(turn) * Math.max(0, Math.abs(turn) - most)
    })
    if (!over.some(Boolean)) break
    for (let i = 1; i < turns.length; i += 1) {
      turns[i] -= over[i]
      if (i > 1) turns[i - 1] += over[i] / 2
      if (i + 1 < turns.length) turns[i + 1] += over[i] / 2
    }
  }
  let way = 0
  const out: Point[] = [[0, 0, line[0][2]]]
  steps.forEach((_, i) => {
    way += turns[i]
    out.push([out[i][0] + long[i] * Math.cos(way), out[i][1] + long[i] * Math.sin(way), line[i + 1][2]])
  })
  // Its ends point the way they did, and the part on the page stays where it was.
  const end = line.length - 1
  const angle = Math.atan2(line[end][1] - line[0][1], line[end][0] - line[0][0]) - Math.atan2(out[end][1], out[end][0])
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const turned = out.map(([x, y, z]): Point => [x * cos - y * sin, x * sin + y * cos, z])
  let [dx, dy, sum] = [0, 0, 0]
  line.forEach(([x, y], i) => {
    const share = Math.max(0, 1 - Math.hypot(x, y))
    dx += (x - turned[i][0]) * share
    dy += (y - turned[i][1]) * share
    sum += share
  })
  return turned.map(([x, y, z]) => [x + dx / (sum || 1), y + dy / (sum || 1), z])
}

function put(plate: Float32Array, cell: number, side: number, high: number, along: number, cover: number) {
  plate[cell] = side
  plate[cell + 1] = high
  plate[cell + 2] = along
  plate[cell + 3] = cover > 1 ? 1 : cover
}

/** The middle line of the tube a seed picks, in short sides from the middle of the page, and how thick the tube is. */
export function tubeLine({ bend, flow, rng }: Pick<Setting, 'bend' | 'flow' | 'rng'>) {
  const { points, r: thick, round } = WAYS[rng.int(0, WAYS.length - 1)]
  const mirror = rng.chance(0.5) ? -1 : 1
  const phase = rng.next()
  const flip = !round && rng.chance(0.5) ? -1 : 1
  // A knot is stretched as a whole, as a dent in one place would kink it.
  const stretch = [0, 1].map(() => 1 + (rng.next() - 0.5) * (round ? 0.06 : 0.16))
  const slack = 0.2 + 0.8 * Math.min(1, bend / 0.5)
  const moved = points.map(([x, y, z], i): Point => {
    const push = [rng.next() - 0.5, rng.next() - 0.5].map((v) => (round ? 0 : v * 0.1 * slack))
    const sway = Math.PI * 2 * (flow + (round ? (3 * i) / points.length : i * 0.21))
    const curl = (round ? 0.95 + 0.05 * slack : 1) * (1 + 0.3 * Math.max(0, bend - 0.5))
    return [mirror * (x * curl * stretch[0] + push[0] + 0.014 * Math.sin(sway)), flip * (y * curl * stretch[1] + push[1]) + 0.014 * Math.cos(sway), z]
  })
  // Both ends go on straight, off the page however small the tube is drawn.
  if (!round) {
    const on = ([ax, ay]: Point, [bx, by, bz]: Point, far: number): Point => [bx + ((bx - ax) / Math.hypot(bx - ax, by - ay)) * far, by + ((by - ay) / Math.hypot(bx - ax, by - ay)) * far, bz]
    const [first, second] = moved
    const [last, before] = [moved[moved.length - 1], moved[moved.length - 2]]
    moved.unshift(...[3, 2, 1].map((far) => on(second, first, far)))
    moved.push(...[1, 2, 3].map((far) => on(before, last, far)))
  }
  // Less bend undoes the turns; a knot only gets smaller loops.
  const drawn = line(moved, round ? 14 : 40, round)
  const mid = round ? drawn : eased(drawn, slack, 0.85 / thick)
  return { mid, thick, round, phase, hand: mirror * flip }
}

/** One tube through the page, over and under itself: the colours run across it. */
export function drawTube(setting: Setting): Paint {
  const { w, h, unit, place: { cos, sin, size }, colors, grain, flow } = setting
  const { mid, thick, round, phase, hand } = tubeLine(setting)
  const R = thick * size * unit
  const px = mid.map(([x, y]) => [w / 2 + (x * cos - y * sin) * size * unit, h / 2 + (x * sin + y * cos) * size * unit])

  // For each pixel the piece of tube on top of it and the one below: across it (-1 to 1), how high, how far along, how much it covers.
  const top = new Float32Array(w * h * 4)
  const below = new Float32Array(w * h * 4)
  const last = mid.length - 1
  const dir = px.map((_, i) => {
    const [a, b] = round && (i === 0 || i === last) ? [px[last - 1], px[1]] : [px[Math.max(0, i - 1)], px[Math.min(last, i + 1)]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  })
  for (let i = 0; i < last; i += 1) {
    const [ax, ay] = px[i]
    const [bx, by] = px[i + 1]
    const [ux, uy] = dir[i]
    const [vx, vy] = dir[i + 1]
    const pad = R + 1
    const x0 = Math.max(0, Math.floor(Math.min(ax - Math.abs(uy) * pad, bx - Math.abs(vy) * pad)) - 1)
    const x1 = Math.min(w - 1, Math.ceil(Math.max(ax + Math.abs(uy) * pad, bx + Math.abs(vy) * pad)) + 1)
    const y0 = Math.max(0, Math.floor(Math.min(ay - Math.abs(ux) * pad, by - Math.abs(vx) * pad)) - 1)
    const y1 = Math.min(h - 1, Math.ceil(Math.max(ay + Math.abs(ux) * pad, by + Math.abs(vx) * pad)) + 1)
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const past = (x - ax) * ux + (y - ay) * uy
        const left = (bx - x) * vx + (by - y) * vy
        // Between the two cuts across the tube; a hair over, so no pixel falls between two pieces.
        if (past < -0.01 || left < -0.01) continue
        const t = past + left > 0 ? past / (past + left) : 0
        const nx = -(uy + (vy - uy) * t)
        const ny = ux + (vx - ux) * t
        const off = (x - ax - (bx - ax) * t) * nx + (y - ay - (by - ay) * t) * ny
        const cover = R + 0.5 - Math.abs(off)
        if (cover <= 0) continue
        const side = Math.max(-1, Math.min(1, off / R))
        const high = mid[i][2] + (mid[i + 1][2] - mid[i][2]) * t + thick * Math.sqrt(1 - side * side) + 9
        const along = (i + t) / last
        const cell = (y * w + x) * 4
        const apart = Math.abs(top[cell + 2] - along)
        if (top[cell + 1] > 0 && (apart < 0.02 || (round && apart > 0.98))) {
          if (cover > top[cell + 3]) put(top, cell, side * hand, high, along, cover)
        } else if (high > top[cell + 1]) {
          for (let c = 0; c < 4; c += 1) below[cell + c] = top[cell + c]
          put(top, cell, side * hand, high, along, cover)
        } else if (high > below[cell + 1]) put(below, cell, side * hand, high, along, cover)
      }
    }
  }

  // What lies near and higher takes the light away: a soft copy of the heights against the heights.
  const heights = blurred(coarse(w, h, (x, y) => (top[(Math.min(h - 1, y) * w + Math.min(w - 1, x)) * 4 + 1] || 8.75) - 9), unit * 0.045 * size)
  const near = blurred(coarse(w, h, (x, y) => (top[(Math.min(h - 1, y) * w + Math.min(w - 1, x)) * 4 + 1] ? 1 : 0)), unit * 0.055 * size)

  const across = ramp(colors.stops)
  const light = lightness(colors.ground) > 0.6
  const ground = ramp([colors.ground, light ? '#f4eee6' : colors.stops[0]])
  const twist = round ? 0 : 0.1
  /** Where in the colours a pixel of the tube is, as the index of its first number. */
  const place = (plate: Float32Array, cell: number, n: number) => {
    const along = plate[cell + 2]
    const t = Math.asin(plate[cell]) / Math.PI + 0.5 + twist * Math.sin((along + phase) * 7) + 0.07 * Math.sin(Math.PI * 2 * (flow + (round ? 3 : 1) * along)) + n * 0.036
    return ((t < 0 ? 0 : t > 1 ? 1 : t) * STEPS | 0) * 3
  }
  const onlyTop = [top]
  return (out, _x, _y, x, y, g) => {
    const n = g * grain
    const cell = (y * w + x) * 4
    const cover = top[cell + 3]
    const page = ((light ? y / h : 0.12 * (1 - y / h)) + n * 0.02) * STEPS
    const under = Math.min(STEPS, Math.max(0, page | 0)) * 3
    const shadow = 1 - read(near, x, y) * (light ? 0.38 : 0.6)
    for (let c = 0; c < 3; c += 1) out[c] = ground[under + c] * shadow
    if (!cover) return
    const soft = read(heights, x, y)
    for (const plate of cover < 1 ? [below, top] : onlyTop) {
      const share = plate[cell + 3]
      if (!share) continue
      const i = place(plate, cell, n)
      const dim = 1 - Math.min(0.75, Math.max(0, (soft - (plate[cell + 1] - 9)) * 3.2))
      for (let c = 0; c < 3; c += 1) out[c] += (across[i + c] * dim - out[c]) * share
    }
  }
}

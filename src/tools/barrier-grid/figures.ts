import type { PathPoint } from '../../shape/path'

/*
 * What the grid sets moving when it is given no picture: each figure answers with its outline at `t`, 0 to 1, from one end
 * of its movement to the other. Lengths are its own; whoever draws it fits all of its poses into one box.
 */

export type Loop = PathPoint[]
/** `loops` are filled wherever one is; of `nested` each is cut out of the one round it. */
export interface Pose { loops: Loop[]; nested?: Loop[] }

const TAU = Math.PI * 2
const at = (x: number, y: number): PathPoint => ({ x, y })
const steps = <T>(count: number, each: (share: number) => T) => Array.from({ length: count + 1 }, (_, i) => each(i / count))
const round = (x: number, y: number, rx: number, ry = rx) => steps(35, (share) => at(x + rx * Math.cos(share * TAU), y + ry * Math.sin(share * TAU)))

/** A limb: as wide as `a` at one end and `b` at the other, with round ends. */
function limb(from: PathPoint, to: PathPoint, a: number, b = a): Loop {
  const along = Math.atan2(to.y - from.y, to.x - from.x)
  const end = (point: PathPoint, wide: number, turn: number) => steps(10, (share) => at(point.x + wide * Math.cos(along + turn + share * Math.PI), point.y + wide * Math.sin(along + turn + share * Math.PI)))
  return [...end(from, a, Math.PI / 2), ...end(to, b, -Math.PI / 2)]
}

/** One bird from the front; its wings go from all the way up to all the way down. */
function bird(cx: number, cy: number, size: number, phase: number, tilt: number, reach: number): Loop[] {
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)]
  const lift = cy - 0.05 * size * Math.cos(phase)
  const put = ({ x, y }: PathPoint) => at(cx + (x * cos - y * sin) * size, lift + (x * sin + y * cos) * size)
  const wing = (side: 1 | -1) => {
    const near = (0.63 * Math.cos(phase)) * reach + 0.07
    const far = near + 0.59 * Math.cos(phase - 0.9) * reach - 0.28
    const [ex, ey] = [0.42 * Math.cos(near), -0.42 * Math.sin(near)]
    const [tx, ty] = [ex + 0.62 * Math.cos(far), ey - 0.62 * Math.sin(far)]
    const bones = steps(24, (t) => {
      const wide = (0.36 * (1 - t) ** 0.62 * (1 - 0.25 * Math.sin(Math.PI * t)) + 0.004) * (Math.round(t * 24) % 4 < 2 && t > 0.35 ? 1.1 : 1)
      const [x, y] = [2 * t * (1 - t) * ex * 1.12 + t * t * tx, 2 * t * (1 - t) * ey * 1.35 + t * t * ty]
      return [at(side * x, y - wide * 0.25), at(side * x, y + wide)]
    })
    return [...bones.map(([top]) => top), ...bones.map(([, foot]) => foot).reverse()].map(put)
  }
  const tail = [at(-0.05, 0.26), at(0.05, 0.26), at(0.12, 0.55), at(0, 0.42), at(-0.12, 0.55)].map(put)
  return [wing(1), wing(-1), round(0, 0.1, 0.075, 0.23).map(put), tail]
}

function birds(t: number, amount: number): Pose {
  const phase = t * Math.PI
  return { loops: [...bird(0, 0, 1, phase, -0.1, amount), ...bird(-0.66, 0.6, 0.4, Math.PI - phase, -0.16, amount), ...bird(0.5, 0.64, 0.34, phase, 0.12, amount)] }
}

/** An eye that shuts, all the way at the most. */
function eye(t: number, amount: number): Pose {
  const open = 1 - t * Math.min(1, amount)
  const lid = (x: number) => (1 - x * x) ** 0.8
  const [top, foot] = [(x: number) => 0.3 - (0.92 * open) * lid(x), (x: number) => 0.3 + 0.3 * lid(x) * (0.35 + 0.65 * open)]
  const rim = 0.075
  const across = steps(60, (share) => share * 2 - 1)
  const outside = [...across.map((x) => at(x * 1.12, top(x) - rim * 1.7)), ...across.toReversed().map((x) => at(x * 1.12, foot(x) + rim))]
  const inside = [...across.map((x) => at(x, Math.min(top(x), foot(x)))), ...across.toReversed().map((x) => at(x, foot(x)))]
  const held = (loop: Loop) => loop.map(({ x, y }) => at(x, Math.max(top(x), Math.min(foot(x), y))))
  // The lashes stand on the upper lid and go down with it.
  const lashes = [-0.78, -0.47, -0.16, 0.16, 0.47, 0.78].map((x) => {
    const turn = x * 0.75
    const root = at(x * 1.06, top(x) - rim)
    const up = 0.34 * (open * 2 - 1)
    return limb(root, at(root.x + 0.34 * Math.sin(turn), root.y - (Math.abs(up) < 0.12 ? 0.12 * Math.sign(up || 1) : up) * Math.cos(turn)), 0.055, 0.03)
  })
  // Shut, there is no white left to cut out.
  if (open < 0.06) return { loops: [outside, ...lashes] }
  return { loops: lashes, nested: [outside, inside, held(round(0, 0.02, 0.4)), held(round(0.13, -0.12, 0.1))] }
}

/** Someone who walks past: from a long step to where one leg passes the other. There and back, that is a whole step. */
function walker(t: number, amount: number): Pose {
  const swing = Math.cos((t * Math.PI) / 2) * Math.min(1.15, amount)
  const hip = at(0, 0.05 - 0.06 * (1 - Math.abs(swing)))
  const neck = at(0.09, hip.y - 0.72)
  const joint = (from: PathPoint, turn: number, long: number) => at(from.x + long * Math.sin(turn), from.y + long * Math.cos(turn))
  const leg = (way: number) => {
    // The leg that comes forward bends as it passes.
    const thigh = 0.62 * way + 0.12 * (1 - Math.abs(way))
    const knee = joint(hip, thigh, 0.5)
    const shin = way > 0 ? thigh - 0.18 : thigh - 0.5 * (1 - Math.abs(way)) - 0.32 * Math.abs(way)
    const foot = joint(knee, shin, 0.52)
    const toe = shin + Math.PI / 2 + (way > 0 ? 0.12 : -0.35)
    return [limb(hip, knee, 0.15, 0.11), limb(knee, foot, 0.11, 0.08), limb(foot, at(foot.x + 0.24 * Math.sin(toe), foot.y + 0.24 * Math.cos(toe)), 0.085, 0.065)]
  }
  const arm = (way: number) => {
    const shoulder = at(neck.x - 0.01, neck.y + 0.12)
    const elbow = joint(shoulder, 0.75 * way, 0.36)
    return [limb(shoulder, elbow, 0.09, 0.075), limb(elbow, joint(elbow, 0.75 * way + 0.75, 0.34), 0.075, 0.06)]
  }
  return { loops: [round(neck.x + 0.05, neck.y - 0.24, 0.185, 0.2), limb(at(neck.x, neck.y + 0.1), hip, 0.19, 0.16), ...leg(swing), ...leg(-swing), ...arm(-swing), ...arm(swing)] }
}

export const FIGURES: Record<string, (t: number, amount: number) => Pose> = { birds, eye, walker }

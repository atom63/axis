import { COLUMNS, sequence, type Place } from './scatter'

/*
 * The shapes the posters stand in. A shape says where a poster is for the eye, which stays at the origin and looks
 * along -z, given how far the canvas has been moved. One unit is the width of a poster.
 */

export const CANVAS_SHAPES = ['wall', 'globe', 'tunnel', 'drift'] as const
export type CanvasShape = (typeof CANVAS_SHAPES)[number]
export const isCanvasShape = (value: unknown): value is CanvasShape => CANVAS_SHAPES.includes(value as CanvasShape)

export const POSTER_HEIGHT = 1.25
/** From one poster to the next, the gap included. */
const STEP_X = 1.1
const STEP_Y = 1.35
/** Half of the angle the eye sees from top to bottom, as a tangent. */
export const EYE = Math.tan((20 * Math.PI) / 180)

/** Where a poster is: its middle, its turn (a quaternion), how it bends across and along, how far it has gone into the ground's colour and how solid it is. */
export interface Pose {
  x: number
  y: number
  z: number
  qx: number
  qy: number
  qz: number
  qw: number
  bendX: number
  bendY: number
  fog: number
  alpha: number
}
export const newPose = (): Pose => ({ x: 0, y: 0, z: -1, qx: 0, qy: 0, qz: 0, qw: 1, bendX: 0, bendY: 0, fog: 0, alpha: 1 })

/** How far the canvas has been moved: across, along, and in depth. What each means is the shape's. */
export interface View {
  x: number
  y: number
  z: number
}

export interface Shape {
  /** Where it opens, for a window this wide for its height. */
  start(aspect: number): View
  /** Keeps a view where there is something to see. */
  clamp(view: View, aspect: number): void
  /** What moving the hand by one height of the window does. */
  drag: (view: View) => View
  /** What scrolling by one height of the window does. */
  scroll: (view: View) => View
  /** Comes closer (`by` above 0) or goes back; around a point of the window, from its middle, in half heights. */
  zoom(view: View, by: number, x: number, y: number): void
  /** What a second at rest does. */
  rest: View
  /** What an arrow key does. */
  step: View
  pose(at: number, view: View, pose: Pose): void
}

const wrap = (value: number, length: number) => ((((value + length / 2) % length) + length) % length) - length / 2
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
const mixed = (from: number, to: number, value: number) => clamp((value - from) / (to - from), 0, 1)

/** An endless wall of posters, bent back towards its edges like a lens. */
function wall(places: readonly Place[], rows: number): Shape {
  const width = COLUMNS * STEP_X
  const height = rows * STEP_Y
  const drag = ({ z }: View): View => ({ x: -2 * EYE * z, y: 2 * EYE * z, z: 0 })
  /** How strongly it bends back. A very wide window sees so far to the sides that the wall must be flatter to fill it. */
  let curve = 0.22
  return {
    start: () => ({ x: 0, y: 0, z: 9 }),
    // No further back than the block of posters fills.
    clamp: (view, aspect) => {
      curve = Math.min(0.22, 1 / (2.4 * EYE * aspect) ** 2)
      view.z = clamp(view.z, 2.2, Math.max(4, Math.min(15, (width * 0.36) / (EYE * Math.max(1, aspect)), (height * 0.4) / EYE)))
    },
    drag,
    scroll: (view) => {
      const { x, y } = drag(view)
      return { x: -x, y: -y, z: 0 }
    },
    zoom(view, by, x, y) {
      const before = view.z
      view.z *= Math.exp(-by)
      // The point under the hand stays under it.
      view.x += x * EYE * (before - view.z)
      view.y += y * EYE * (before - view.z)
    },
    rest: { x: 0.16, y: -0.09, z: 0 },
    step: { x: STEP_X, y: STEP_Y, z: 0 },
    pose(at, view, pose) {
      const { column, row } = places[at]
      const x = wrap(column * STEP_X - view.x, width)
      const y = wrap(-(row + (column % 2) / 2) * STEP_Y - view.y, height)
      const lens = curve / view.z
      const off = Math.hypot(x, y) / view.z
      pose.x = x
      pose.y = y
      pose.z = -view.z - lens * (x * x + y * y)
      turnTo(pose, 2 * lens * x, 2 * lens * y, 1)
      pose.bendX = pose.bendY = 2 * lens
      pose.fog = mixed(0.9, 2.6, off) * 0.6
      // Past here it has bent so far that it would come back into sight behind itself.
      pose.alpha = off * off * curve < 0.96 ? 1 : 0
    },
  }
}

/** Turns a poster to face along `x, y, z` by the shortest way. */
function turnTo(pose: Pose, x: number, y: number, z: number) {
  const length = Math.hypot(x, y, z)
  setTurn(pose, -y / length, x / length, 0, 1 + z / length)
}
function setTurn(pose: Pose, x: number, y: number, z: number, w: number) {
  const length = Math.hypot(x, y, z, w) || 1
  pose.qx = x / length
  pose.qy = y / length
  pose.qz = z / length
  pose.qw = w / length
}

/** A globe of posters, seen from outside. */
function globe(places: readonly Place[]): Shape {
  // The smallest globe with room for all: rings of latitude, each with as many as fit.
  let radius = Math.sqrt((places.length * STEP_X * STEP_Y) / (4 * Math.PI))
  let rings: { latitude: number; count: number }[] = []
  for (let room = 0; room < places.length; radius *= 1.01) {
    const half = Math.floor((Math.PI * 0.42 * radius) / STEP_Y)
    rings = Array.from({ length: 2 * half + 1 }, (_, at) => {
      const latitude = ((half - at) * STEP_Y) / radius
      // The edge nearer the pole is the shorter one, so that is where a ring's posters must fit.
      const edge = Math.max(0, Math.cos(Math.abs(latitude) + (0.3 * POSTER_HEIGHT) / radius))
      return { latitude, count: Math.floor((2 * Math.PI * radius * edge) / STEP_X) }
    })
    room = rings.reduce((sum, { count }) => sum + count, 0)
  }
  for (let over = rings.reduce((sum, { count }) => sum + count, 0) - places.length; over > 0; over--) rings.reduce((most, ring) => (ring.count > most.count ? ring : most)).count--
  const spots = rings
    .flatMap(({ latitude, count }, ring) => Array.from({ length: count }, (_, at) => ({ latitude, longitude: ((at + (ring % 2) / 2) / count) * 2 * Math.PI })))
    .sort((a, b) => a.longitude - b.longitude || a.latitude - b.latitude)
  // Each part takes a third of the way round, in the same order: copies of a poster are a third of the globe apart.
  const third = Math.ceil(places.length / 3)
  const spotOf = places.map(({ part, within }) => spots[Math.min(places.length - 1, part * third + within)])
  const turnFor = ({ z }: View) => Math.min(Math.PI, (2 * EYE * z) / radius)
  const drag = (view: View): View => ({ x: turnFor(view), y: turnFor(view), z: 0 })
  return {
    start: (aspect) => ({ x: 0, y: 0.25, z: (2.1 * radius) / Math.min(1, aspect * 1.25) }),
    clamp(view, aspect) {
      view.y = clamp(view.y, -1.2, 1.2)
      view.z = clamp(view.z, 2.2, (2.6 * radius) / Math.min(1, aspect * 1.25))
    },
    drag,
    scroll: (view) => {
      const { x, y } = drag(view)
      return { x: -x, y: -y, z: 0 }
    },
    zoom(view, by) {
      view.z *= Math.exp(-by)
    },
    rest: { x: 0.07, y: 0, z: 0 },
    step: { x: -STEP_X / radius, y: STEP_Y / radius, z: 0 },
    pose(at, view, pose) {
      const { latitude, longitude } = spotOf[at]
      // The hand's tilt, then the spot's longitude, then its latitude.
      const [a, b] = [Math.sin(view.y / 2), Math.cos(view.y / 2)]
      const [c, d] = [Math.sin((longitude + view.x) / 2), Math.cos((longitude + view.x) / 2)]
      const [e, f] = [Math.sin(-latitude / 2), Math.cos(-latitude / 2)]
      const [x, y, z, w] = [a * d, b * c, a * c, b * d]
      setTurn(pose, x * f + w * e, y * f + z * e, z * f - y * e, w * f - x * e)
      const { qx, qy, qz, qw } = pose
      const facing = 1 - 2 * (qx * qx + qy * qy)
      pose.x = 2 * (qx * qz + qw * qy) * radius
      pose.y = 2 * (qy * qz - qw * qx) * radius
      pose.z = facing * radius - radius - view.z
      pose.bendX = pose.bendY = 1 / radius
      pose.fog = 0.9 * mixed(0.45, -0.25, facing)
      pose.alpha = 1
    },
  }
}

const RING = 12
/** Inside a long winding tube of posters, going along it. */
function tunnel(places: readonly Place[]): Shape {
  const radius = (RING * STEP_X) / (2 * Math.PI)
  const length = Math.ceil(places.length / RING) * STEP_Y
  return {
    start: () => ({ x: 0, y: 0, z: 0 }),
    clamp: () => {},
    drag: () => ({ x: 1.6, y: 0, z: 9 }),
    scroll: () => ({ x: 0, y: 0, z: 9 }),
    zoom(view, by) {
      view.z += by * 6
    },
    rest: { x: 0.03, y: 0, z: 1 },
    step: { x: (-2 * Math.PI) / RING, y: 0, z: STEP_Y },
    pose(at, view, pose) {
      const { part, within } = places[at]
      const order = part * (places.length / 3) + within
      const ring = Math.floor(order / RING)
      const near = 3
      const z = wrap(-ring * STEP_Y + view.z + length / 2 - near, length) - length / 2 + near
      const angle = ((order % RING) / RING + ring / RING / 2) * 2 * Math.PI + view.x
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
      // The tube winds: where it goes depends on how far along it one is.
      const away = Math.min(0, z)
      pose.x = radius * sin + away * away * 0.006 * Math.sin(view.z * 0.035)
      pose.y = -radius * cos + away * away * 0.0045 * Math.cos(view.z * 0.027 + 1)
      pose.z = z
      const [s, c] = [Math.sin(angle / 2), Math.cos(angle / 2)]
      setTurn(pose, -c, -s, s, c)
      pose.bendX = -1 / radius
      pose.bendY = 0
      pose.fog = mixed(6, 38, -z)
      pose.alpha = 1
    },
  }
}

/** Posters floating at every depth, flown through. */
function drift(places: readonly Place[]): Shape {
  const [across, along] = [6, 6]
  const deep = Math.ceil(places.length / (across * along))
  const [width, height, step] = [22, 20, 2.1]
  const length = deep * step
  const next = sequence(7)
  const jitter = places.map(() => ({ x: next() - 0.5, y: next() - 0.5, z: next() - 0.5, turn: next() - 0.5 }))
  return {
    start: () => ({ x: 0, y: 0, z: 0 }),
    clamp: () => {},
    drag: () => ({ x: -8, y: 8, z: 0 }),
    scroll: () => ({ x: 0, y: 0, z: 9 }),
    zoom(view, by) {
      view.z += by * 6
    },
    rest: { x: 0, y: 0, z: 0.9 },
    step: { x: 1.5, y: 1.5, z: 0 },
    pose(at, view, pose) {
      const { part, within } = places[at]
      const order = part * (places.length / 3) + within
      const own = jitter[at]
      const layer = Math.floor(order / (across * along))
      const near = 2
      const z = wrap((-layer + own.z * 0.8) * step + view.z + length / 2 - near, length) - length / 2 + near
      const x = wrap(((order % across) + ((layer * 5) % 12) / 12 + own.x * 0.7) * (width / across) - view.x, width)
      const y = wrap(((Math.floor(order / across) % along) + ((layer * 7) % 12) / 12 + own.y * 0.7) * (height / along) - view.y, height)
      pose.x = x
      pose.y = y
      pose.z = z
      turnTo(pose, own.turn * 0.35 - x * 0.03, own.x * 0.2 - y * 0.03, 1)
      pose.bendX = pose.bendY = 0
      pose.fog = mixed(7, 30, -z)
      // It fades before it reaches the eye, and at the edges of the space, where it comes round again.
      pose.alpha = mixed(1.6, 3, -z) * mixed(width / 2, width / 2 - 1.5, Math.abs(x)) * mixed(height / 2, height / 2 - 1.5, Math.abs(y))
    },
  }
}

export const canvasShapes = (places: readonly Place[], rows: number): Record<CanvasShape, Shape> => ({
  wall: wall(places, rows),
  globe: globe(places),
  tunnel: tunnel(places),
  drift: drift(places),
})

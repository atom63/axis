import type { RatioId } from '../tools/ratios'
import type { MockupKind, Point, Setting, View } from './kind'

type Rgb = [number, number, number]

export interface Light {
  /** Of the sun, degrees. */
  az: number
  el: number
  sun: Rgb
  /** Half its angle: a small one throws hard shadows. */
  size: number
  sky: Rgb
  /** The soft panel a smooth thing mirrors: its colour, then direction and size. */
  panel: Rgb
  box: [number, number, number, number]
  /** What stands in the way of the sun: 0 nothing, 1 a window, 2 blinds. */
  cast: 0 | 1 | 2
}

/** One thing of the scene: where its middle is and how it is turned, degrees. */
export interface Thing {
  /** Which of its kind's shapes, and up to three numbers of its own. */
  shape: number
  numbers?: number[]
  pos: Point
  turn: number
  /** Raised about its foot: 90 stands on the table. */
  tilt?: number
  /** The other side is up. */
  over?: boolean
  /** Half its box, for a view that has to show all of it. */
  half?: Point
}

/** Where the camera stands; `fov` is the height it sees at a distance of 1. */
export interface Camera {
  at: Point
  /** From `at` to the eye. */
  toEye: Point
  up: Point
  dist: number
  fov: number
  lens: number
}

/** What a hand did to the camera of a view: degrees round and up, and how much it came closer. */
export interface Turned {
  az: number
  el: number
  zoom: number
}
export const STRAIGHT: Turned = { az: 0, el: 0, zoom: 1 }

export interface Scene {
  things: Thing[]
  numbers: number[]
  camera: Camera
  light: Light
  /** Linear. */
  ground: Rgb
  wall: 0 | 1 | 2
  floor?: number
}

export const LIGHTS = ['window', 'sun', 'soft', 'blinds'] as const
export type LightId = (typeof LIGHTS)[number]
export const GROUNDS = ['auto', 'color', 'deep', 'paper', 'night'] as const
export type SheetGround = (typeof GROUNDS)[number]
export const FRAMES = ['4:5', '1:1', '9:16', '16:9'] as const satisfies readonly RatioId[]
export type FrameId = (typeof FRAMES)[number]

const DAY: Light = { az: -52, el: 40, sun: [1.55, 1.44, 1.28], size: 0.02, sky: [0.24, 0.27, 0.33], panel: [1.5, 1.5, 1.5], box: [-0.5, 1.3, 0.5, 0.9], cast: 0 }
const LIGHT: Record<LightId, Light> = {
  window: { ...DAY, az: -60, el: 36, sun: [1.7, 1.53, 1.25], cast: 1 },
  sun: DAY,
  soft: { ...DAY, az: 55, el: 38, sun: [0.95, 0.98, 1], size: 0.07, sky: [0.36, 0.39, 0.43] },
  blinds: { ...DAY, az: -58, el: 32, sun: [1.75, 1.6, 1.5], sky: [0.16, 0.17, 0.22], cast: 2 },
}

const rad = (degrees: number) => (degrees * Math.PI) / 180
const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value))
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Point): Point => a.map((part) => part / Math.hypot(...a)) as Point

/** From the world into the thing's own room, row by row: turned about z, raised about x, and over about y. */
export function into({ turn, tilt = 0, over }: Thing): number[] {
  const [c, s, k, l, o] = [Math.cos(rad(turn)), Math.sin(rad(turn)), Math.cos(rad(tilt)), Math.sin(rad(tilt)), over ? -1 : 1]
  return [o * c, o * s, 0, -k * s, k * c, l, o * l * s, -o * l * c, o * k]
}

/** How far a hand can turn a view: over the table to just above it, before a wall never behind it. */
export function turnedBy({ camera: { wall, el, az, low: least } }: View, now: Turned, by: Partial<Turned>): Turned {
  const [low, high] = wall ? [least ?? -50, 60] : [8, 90]
  const round = now.az + (by.az ?? 0)
  return { az: wall ? clamp(round, -72 - az, 72 - az) : round, el: clamp(now.el + (by.el ?? 0), low - el, high - el), zoom: clamp(now.zoom * (by.zoom ?? 1), 0.16, 2) }
}

function looking({ camera: { wall, el, az } }: View, turned: Turned): Pick<Camera, 'toEye' | 'up'> {
  const [e, a] = [rad(el + turned.el), rad(az + turned.az)]
  if (wall) return { toEye: [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)], up: [0, 1, 0] }
  // Straight from above nothing says where up is but the way it is turned.
  return { toEye: [Math.cos(e) * Math.sin(a), -Math.cos(e) * Math.cos(a), Math.sin(e)], up: el + turned.el > 89 ? [-Math.sin(a), Math.cos(a), 0] : [0, 0, 1] }
}

/** The middle of what stands there, and how much has to be seen for all of it to be in a frame of this shape. */
function whole(view: View, start: Point, things: Thing[], aspect: number): { at: Point; fov: number } {
  const { toEye, up } = looking(view, STRAIGHT)
  const { dist } = view.camera
  const right = unit(cross(up, toEye))
  const top = cross(toEye, right)
  const corners = things.flatMap((thing) => {
    const m = into(thing)
    const { half, pos } = thing
    if (!half) return []
    return [0, 1, 2, 3, 4, 5, 6, 7].map((corner) => {
      const q = half.map((part, axis) => (corner & (1 << axis) ? part : -part))
      return [0, 1, 2].map((axis) => pos[axis] + m[axis] * q[0] + m[axis + 3] * q[1] + m[axis + 6] * q[2]) as Point
    })
  })
  let at = start
  let fov = 0.3
  for (let times = 0; times < 4; times += 1) {
    const seen = corners.map((corner) => {
      const from = corner.map((part, axis) => part - at[axis]) as Point
      const far = dist - dot(from, toEye)
      return [dot(from, right) / far, dot(from, top) / far]
    })
    const [x0, x1, y0, y1] = [Math.min(...seen.map(([x]) => x)), Math.max(...seen.map(([x]) => x)), Math.min(...seen.map(([, y]) => y)), Math.max(...seen.map(([, y]) => y))]
    at = at.map((part, axis) => part + ((right[axis] * (x0 + x1) + top[axis] * (y0 + y1)) / 2) * dist) as Point
    fov = Math.max(y1 - y0, (x1 - x0) / aspect) * (1 + 2 * (view.air ?? 0.14))
  }
  return { at, fov }
}

/** A kind of mockup as it stands now, in a frame of this shape (width by height). */
export function makeScene(kind: MockupKind, setting: Setting, { light, ground, aspect, turned }: { light: LightId; ground: Rgb; aspect: number; turned: Turned }): Scene {
  const view = kind.views[setting.view]
  const { things, numbers = [], wall = 0, floor } = kind.arrange(setting)
  const { dist, lens = 0 } = view.camera
  const middle = view.camera.at ?? [0, 0, 0]
  const at = typeof middle === 'function' ? middle(setting.shape) : middle
  // A frame narrower than the view sees more of its height.
  const seen = view.frame ? { at, fov: view.frame.fov * Math.max(1, view.frame.width / aspect) } : whole(view, at, things, aspect)
  return {
    things,
    numbers: Array.from({ length: 16 }, (_, index) => numbers[index] ?? 0),
    camera: { ...looking(view, turned), at: seen.at, dist, lens, fov: Math.min(1.4, seen.fov * turned.zoom) },
    light: view.light?.(LIGHT[light]) ?? LIGHT[light],
    ground,
    wall,
    floor,
  }
}

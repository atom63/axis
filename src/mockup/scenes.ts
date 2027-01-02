import type { RatioId } from '../tools/ratios'

/** Where the camera stands: around `at`, in degrees; `fov` is the height it sees, at a distance of 1. */
export interface Camera {
  at: [number, number, number]
  dist: number
  el: number
  az: number
  fov: number
  lens?: number
}

type Rgb = [number, number, number]

export interface Light {
  /** Of the sun, degrees. */
  az: number
  el: number
  sun: Rgb
  /** Half its angle: a small one throws hard shadows. */
  size: number
  sky: Rgb
  /** The soft panel the vinyl mirrors: its colour, then direction and size. */
  panel: Rgb
  box: [number, number, number, number]
  /** What stands in the way of the sun: 0 nothing, 1 a window, 2 blinds. */
  cast: 0 | 1 | 2
}

/** A sleeve or a disc: where its middle is and how it is turned, degrees. */
export interface Lying {
  pos: [number, number, number]
  turn: number
  /** The other side is up. */
  over: boolean
}

export interface Scene {
  sleeves: Lying[]
  discs: Lying[]
  camera: Camera
  light: Light
  /** Linear. */
  ground: Rgb
}

export const VIEWS = ['angle', 'both', 'label', 'flat'] as const
export type View = (typeof VIEWS)[number]
export const LIGHTS = ['window', 'sun', 'soft', 'blinds'] as const
export type LightId = (typeof LIGHTS)[number]

const DAY: Light = { az: -52, el: 40, sun: [1.55, 1.44, 1.28], size: 0.02, sky: [0.24, 0.27, 0.33], panel: [1.5, 1.5, 1.5], box: [-0.5, 1.3, 0.5, 0.9], cast: 0 }
const LIGHT: Record<LightId, Light> = {
  window: { ...DAY, az: -60, el: 36, sun: [1.7, 1.53, 1.25], cast: 1 },
  sun: DAY,
  soft: { ...DAY, az: 55, el: 38, sun: [0.95, 0.98, 1], size: 0.07, sky: [0.36, 0.39, 0.43] },
  blinds: { ...DAY, az: -58, el: 32, sun: [1.75, 1.6, 1.5], sky: [0.16, 0.17, 0.22], cast: 2 },
}

/** How far the disc is pulled out when a view opens: 0 in its sleeve, 1.9 clear of it. */
export const PULLED: Record<View, number> = { angle: 1.28, both: 1, label: 1.22, flat: 0.94 }
export const PULL_MAX = 1.9

const CAMERA: Record<View, Camera> = {
  angle: { at: [-0.12, 0.03, 0], dist: 9, el: 56, az: -14, fov: 0.525, lens: 0.02 },
  both: { at: [0.05, -0.02, 0], dist: 12, el: 66, az: 10, fov: 0.44, lens: 0.015 },
  label: { at: [0.42, -0.06, 0], dist: 4.2, el: 27, az: 24, fov: 0.26, lens: 0.035 },
  flat: { at: [0, 0, 0], dist: 16, el: 90, az: 0, fov: 0.335 },
}
export const startCamera = (view: View): Camera => ({ ...CAMERA[view], at: [...CAMERA[view].at] })

/** Half the thickness of a sleeve, and a hair. */
const REST = 0.0127
const ON_TOP = 0.0383

/** A sleeve with its disc pulled out to its side by `out`; `over` shows the back of both. */
function record(x: number, y: number, turn: number, out: number, over: boolean, spin: number, z = REST): { sleeve: Lying; disc: Lying } {
  const way = over ? -out : out
  const a = (turn * Math.PI) / 180
  return { sleeve: { pos: [x, y, z], turn, over }, disc: { pos: [x + Math.cos(a) * way, y + Math.sin(a) * way, z], turn: turn + spin, over } }
}

function records(view: View, out: number, spin: number) {
  // The back turns the other way, as the disc is one.
  if (view === 'angle') return [record(-0.62, 0, 8, out, false, -20 + spin)]
  if (view === 'label') return [record(-0.9, 0.1, 0, out, false, spin)]
  if (view === 'both') return [record(-0.5, 0.78, -9, out * 1.12, false, -8 + spin, ON_TOP), record(0.62, -0.86, -9, out, true, 20 - spin)]
  return [record(-0.62, 1.12, 0, out, false, -14 + spin), record(0.62, -1.12, 0, out, true, 12 - spin)]
}

/** What a view is wide for its height, so that it fits a frame of any shape. */
const WIDTH: Record<View, number> = { angle: 0.8, both: 0.8, label: 0.56, flat: 0.8 }

/** The camera far enough back for a frame that is narrower than the view. */
export const framed = (camera: Camera, view: View, aspect: number): Camera => ({ ...camera, fov: camera.fov * Math.max(1, WIDTH[view] / aspect) })

export function makeScene({ view, light, ground, out, spin, camera }: { view: View; light: LightId; ground: Rgb; out: number; spin: number; camera: Camera }): Scene {
  const lying = records(view, out, spin)
  const lit = LIGHT[light]
  return {
    sleeves: lying.map(({ sleeve }) => sleeve),
    discs: lying.map(({ disc }) => disc),
    camera,
    // So low, the panel would stand mirrored in the whole disc.
    light: view === 'label' ? { ...lit, box: [1.9, 0.5, 0.35, 0.9], panel: lit.panel.map((part) => part * 1.3) as Rgb } : lit,
    ground,
  }
}

export const FRAMES = ['4:5', '1:1', '9:16', '16:9'] as const satisfies readonly RatioId[]
export type FrameId = (typeof FRAMES)[number]

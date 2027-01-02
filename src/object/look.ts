import { LOOKS, type Look as Metal } from '../tools/object-3d/draw'
import { COLOURS, FINISHES, LIGHTS, type ColourId, type FinishId, type LightId, type Stuff } from '../tools/object-3d/finishes'
import { isThing, SOLID_LEAN, SOLID_LOOK, SOLID_TILT, SOLID_TURN, SOLIDS, wears, type SolidKind } from '../tools/object-3d/kinds'
import type { Grown } from './volume'

export type Five = [string, string, string, string, string]
export type Stuffs = [Stuff, Stuff, Stuff, Stuff]

/** How an object stands, what it is made of and what light is on it. */
export interface ObjectLook extends Omit<Grown, 'kind'> {
  /** Degrees: round the upright axis, to the viewer, and to a side. */
  turn: number
  tilt: number
  lean: number
  /** A thing: what each part is made of, its colours with one more for a pattern, and the light. */
  stuffs: Stuffs
  five: Five
  light: LightId
  /** A metal, and the colour of the one that takes any. */
  metal: Metal
  tint: string
  /** Degrees the light has been moved round the object. */
  lamp: number
}

export const STUFFS = [...new Set(Object.values(FINISHES).flatMap(({ parts }) => parts))] as Stuff[]
export const SEEDS = 9999
export const LIMITS = { turn: [-180, 180], tilt: [-90, 90], lean: [-90, 90], lamp: [-180, 180], seed: [1, SEEDS], dense: [0, 1], weight: [0.5, 2], long: [0.4, 1.6] } as const
type Numbers = keyof typeof LIMITS

const five = (colours: readonly string[]) => [...colours] as Five

/** An object as it comes. */
export function startLook(kind: SolidKind): ObjectLook {
  const { look } = SOLIDS[kind]
  const turn = Math.round(Number(look[SOLID_TURN]) * 360)
  const own = isThing(kind) ? wears(kind) : undefined
  return {
    turn: turn > 180 ? turn - 360 : turn,
    tilt: Number(look[SOLID_TILT]),
    lean: Number(look[SOLID_LEAN] ?? 0),
    stuffs: [...FINISHES[own?.finish ?? 'gloss'].parts],
    five: five(own?.five ?? COLOURS.signal.five),
    light: own?.light ?? 'soft',
    metal: (look[SOLID_LOOK] as Metal | undefined) ?? 'chrome',
    tint: '#134097',
    lamp: 0,
    seed: 1,
    dense: 0.5,
    weight: 1,
    long: 1,
  }
}

/** The finish and the set of colours a look has; undefined once a part has been changed by itself. */
export const finishOf = ({ stuffs }: ObjectLook) => (Object.keys(FINISHES) as FinishId[]).find((id) => FINISHES[id].parts.every((stuff, part) => stuff === stuffs[part]))
export const colourSetOf = (look: ObjectLook) => (Object.keys(COLOURS) as ColourId[]).find((id) => COLOURS[id].five.every((colour, at) => colour === look.five[at]))

/** Which of the five colours are seen: one for each part, and those of their patterns. */
export function coloursSeen({ stuffs }: ObjectLook, parts: number): number[] {
  const seen = new Set<number>()
  for (let part = 0; part < parts; part += 1) {
    if (stuffs[part] !== 'oil') seen.add(part)
    if (stuffs[part] === 'terrazzo') seen.add(part + 1)
    if (stuffs[part] === 'terrazzo' || stuffs[part] === 'stripe') seen.add(2)
  }
  return [...seen].sort((a, b) => a - b)
}

const any = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]

/** Another look for the same object: it stands nearly as it came. */
export function otherLook(kind: SolidKind, now: ObjectLook): ObjectLook {
  const start = startLook(kind)
  const off = (degrees: number) => Math.floor(Math.random() * (2 * degrees + 1)) - degrees
  const stand = { turn: start.turn + off(25), tilt: start.tilt + off(12), lean: start.lean + off(10), lamp: off(60) }
  if (!isThing(kind)) return { ...now, ...stand, metal: any((Object.keys(LOOKS) as Metal[]).filter((id) => id !== now.metal)), seed: 1 + Math.floor(Math.random() * SEEDS) }
  const set = COLOURS[any(Object.keys(COLOURS) as ColourId[])].five
  const first = Math.floor(Math.random() * set.length)
  return { ...now, ...stand, stuffs: [...FINISHES[any((Object.keys(FINISHES) as FinishId[]).filter((id) => id !== finishOf(now)))].parts], five: five(set.map((_, at) => set[(at + first) % set.length])), light: any(Object.keys(LIGHTS) as LightId[]) }
}

const HEX = /^#[0-9a-f]{6}$/

/** Anything as a look of this object: what it does not say, or says wrong, is as it comes. */
export function readObjectLook(kind: SolidKind, raw: unknown): ObjectLook {
  const look = startLook(kind)
  if (typeof raw !== 'object' || raw === null) return look
  const given = raw as Record<string, unknown>
  for (const id of Object.keys(LIMITS) as Numbers[]) {
    const [least, most] = LIMITS[id]
    const value = given[id]
    if (typeof value === 'number' && value >= least && value <= most) look[id] = id === 'seed' ? Math.round(value) : value
  }
  if (Array.isArray(given.stuffs) && given.stuffs.length === 4 && given.stuffs.every((stuff) => STUFFS.includes(stuff as Stuff))) look.stuffs = [...given.stuffs] as Stuffs
  if (Array.isArray(given.five) && given.five.length === 5 && given.five.every((colour) => typeof colour === 'string' && HEX.test(colour))) look.five = five(given.five as string[])
  if (typeof given.tint === 'string' && HEX.test(given.tint)) look.tint = given.tint
  if (Object.hasOwn(LIGHTS, String(given.light))) look.light = given.light as LightId
  if (Object.hasOwn(LOOKS, String(given.metal))) look.metal = given.metal as Metal
  return look
}

const KEY = 'axis-studio:object:'

/** The look this browser keeps of an object. */
export function keptObjectLook(kind: SolidKind): ObjectLook {
  try {
    return readObjectLook(kind, JSON.parse(window.localStorage.getItem(KEY + kind) ?? 'null'))
  } catch {
    return startLook(kind)
  }
}

export function keepObjectLook(kind: SolidKind, look: ObjectLook) {
  try {
    window.localStorage.setItem(KEY + kind, JSON.stringify(look))
  } catch {
    // No room: it starts afresh next time.
  }
}

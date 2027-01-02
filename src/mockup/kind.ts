import type { AxisPage } from '../page/types'
import type { CoverColors } from './colors'
import type { Light, LightId, SheetGround, Thing } from './scene'

/*
 * What a kind of mockup is. Each is one file in `kinds/`: its sides, what can be chosen of it, how it stands in each
 * view, and the GLSL of its shape. The renderer, the stage, the settings and the places to start from read this and
 * know no kind by name. To add one: its file, a line in `kinds/index.ts`, its words (`mockup.<id>.…`) and its pictures
 * (`npm run render:mockup-tiles`).
 */

export interface Size {
  width: number
  height: number
}

export interface Side {
  id: string
  /** Of its print, px. Without it the print is as large as the cover's, which has the shape of its page. */
  size?: Size
  round?: boolean
  /** What stands there until it has a page of its own. Every side but the first, which is the cover, has one. */
  made?: (cover: AxisPage, name: string, colors: CoverColors) => AxisPage
}

/** What has been chosen, by choice. */
export type Choices = Readonly<Record<string, string>>

export interface Choice {
  id: string
  values: readonly string[]
  /** Shown as pictures; else as words. */
  tiles?: boolean
  when?: (choices: Choices) => boolean
}

export interface View {
  /** Around `at`, in degrees: over the table, or with `wall`, to the side and up from straight before it. */
  camera: { at?: Point | ((shape: number) => Point); dist: number; el: number; az: number; lens?: number; wall?: boolean; /** The least `el` a hand can turn it to. */ low?: number }
  /** How much of its height the picture sees at a distance of 1, and its width in those terms. Without them everything that stands there is in the picture, with this much air. */
  frame?: { fov: number; width: number }
  air?: number
  /** Where the slider stands when the view opens. */
  amount: number
  light?: (light: Light) => Light
}

export type Point = [number, number, number]

/** Everything a kind needs to say where its things stand. */
export interface Setting {
  view: string
  choices: Choices
  amount: number
  /** Degrees it has turned, for a kind that does. */
  spin: number
  /** Width by height of the cover's print. */
  shape: number
}

export interface Arranged {
  things: Thing[]
  /** What its GLSL reads as `uD[0]` to `uD[3]`. */
  numbers?: number[]
  /** What they stand before: 0 a table or a smooth wall, 1 plaster, 2 concrete. */
  wall?: 0 | 1 | 2
  /** Where a floor meets the wall. */
  floor?: number
}

export interface MockupKind {
  id: string
  sides: readonly [Side, ...Side[]]
  choices: readonly [Choice, ...Choice[]]
  views: Readonly<Record<string, View>>
  /** What the slider under the picture moves: how it lies in a view, or with `own` a measure it has in all of them, which is kept. */
  slider: { min: number; max: number; own?: boolean; when?: (choices: Choices) => boolean }
  /** It can turn by itself. */
  spins?: boolean
  /** Whether a colour of the cover is part of it. */
  colored?: (choices: Choices) => boolean
  /** A cover of another shape is cut to this one, or stands whole on it; `mockup.<id>.fill` is the word for cutting. */
  cut?: number
  start: { choices: Choices; view: string; light: LightId; ground: SheetGround }
  arrange: (setting: Setting) => Arranged
  /**
   * `void find(vec3 ro, vec3 rd, inout Hit h)` takes the nearest thing nearer than `h.t` and says which (`id`, 2 and
   * up), where on it (`q`) and on what (`face`). `void dress(inout Hit h, vec3 rd)` says what is there: normals, colour,
   * roughness. `vec3 pass(vec3 ro, vec3 rd)` is the light left over on the way to the lamp. A print is `s_<side>`.
   */
  glsl: string
  /** A picture drawn once for its choices, read as `uPlate`. Its fragment shader gets `uKind`, `uC1` to `uC3`, `uSize` and, for a tile, `uSwatch`. */
  plate?: { glsl: string; size: number; choice: string }
}

/** The choices of a kind that count now. */
export const choicesOf = (kind: MockupKind, choices: Choices) => kind.choices.filter(({ when }) => !when || when(choices))

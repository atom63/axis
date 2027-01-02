import type { ToolParameterValues } from '../types'
import type { FinishId, LightId } from './finishes'

/* The list of solids alone, so that a page knows their sizes without what builds them. */

interface Kind {
  label: string
  /** The size it comes onto a page with, page px. It keeps its shape in any other. */
  w: number
  h: number
  /** What its tile sets beside the kind itself. */
  look: ToolParameterValues
}

interface Wears {
  finish: FinishId
  /** Its five colours, the body's first. */
  five: readonly string[]
  light: LightId
}

export const SOLID_KIND = 'solid.kind'
export const SOLID_LOOK = 'solid.look'
export const SOLID_TURN = 'solid.turn'
export const SOLID_TILT = 'solid.tilt'
export const SOLID_LEAN = 'solid.lean'
export const SOLID_DENSE = 'solid.dense'
export const SOLID_WEIGHT = 'solid.weight'
export const SOLID_LONG = 'solid.long'
export const SOLID_FINISH = 'solid.finish'
export const SOLID_COLOUR = 'solid.colour'
export const SOLID_LIGHT = 'solid.light'
/** What a thing wears when nobody has picked something else. */
export const SOLID_OWN = 'own'

const view = (look: string, turn: number, tilt: number) => ({ [SOLID_LOOK]: look, [SOLID_TURN]: turn, [SOLID_TILT]: tilt })

const THORNS = {
  ring: { label: '荆棘环 Thorn ring', w: 900, h: 900, look: view('chrome', 0.05, 16) },
  knot: { label: '荆棘结 Thorn knot', w: 900, h: 900, look: view('oil', 0.06, 18) },
  burr: { label: '刺球 Burr', w: 720, h: 720, look: view('black', 0.04, 12) },
  flare: { label: '长芒星 Flare', w: 560, h: 560, look: view('soft', 0.07, 10) },
  corner: { label: '荆棘角 Thorn corner', w: 760, h: 760, look: view('chrome', 0.03, 8) },
  crest: { label: '荆棘横饰 Thorn crest', w: 1200, h: 820, look: view('gold', 0.04, 10) },
  frame: { label: '荆棘框 Thorn frame', w: 1000, h: 1240, look: view('chrome', 0.03, 6) },
  vine: { label: '荆棘条 Thorn vine', w: 1300, h: 420, look: view('colour', 0.03, 12) },
} satisfies Record<string, Kind>

const stands = (yaw: number, tilt: number, lean = 0) => ({ [SOLID_TURN]: Number((((yaw + 360) % 360) / 360).toFixed(2)) % 1, [SOLID_TILT]: tilt, [SOLID_LEAN]: lean })

/** Simple things, each with the material, the colours and the light it wears when nobody has picked others. */
const THINGS = {
  cursor: { label: '光标 Cursor', w: 720, h: 900, look: stands(-24, 14), wears: { finish: 'glaze', five: ['#f6efe0', '#ff4a1c', '#1a1a1c', '#2d4bff', '#ffc83d'], light: 'soft' } },
  star: { label: '星号 Asterisk', w: 800, h: 800, look: stands(-26, 18, 12), wears: { finish: 'rubber', five: ['#ff4f2e', '#f2e6d0', '#ffc62e', '#1c2a8a', '#ffffff'], light: 'window' } },
  pen: { label: '钢笔曲线 Pen curve', w: 900, h: 760, look: stands(-28, 16), wears: { finish: 'satin', five: ['#2f6bff', '#f5f1e6', '#ff5a2a', '#18181a', '#ffd23f'], light: 'soft' } },
  spring: { label: '弹簧 Spring', w: 720, h: 900, look: stands(20, 16, 18), wears: { finish: 'metal', five: ['#e9e9ec', '#ff3d2e', '#ff3d2e', '#ffd34d', '#2746ff'], light: 'soft' } },
  bubble: { label: '气泡 Speech bubble', w: 900, h: 780, look: stands(-26, 12), wears: { finish: 'resin', five: ['#ff6fae', '#f4f4f6', '#ff6fae', '#fff0cf', '#5b1a48'], light: 'soft' } },
  link: { label: '链接 Chain link', w: 900, h: 800, look: stands(-20, 20, 24), wears: { finish: 'oil', five: ['#dfe2e8', '#dfe2e8', '#111114', '#ff4b1f', '#2746ff'], light: 'soft' } },
  die: { label: '骰子 Die', w: 800, h: 800, look: stands(-34, 26, 8), wears: { finish: 'terrazzo', five: ['#f3ecdd', '#ff5b36', '#1f5a45', '#f2b632', '#2746ff'], light: 'window' } },
  cherry: { label: '樱桃 Cherries', w: 820, h: 900, look: stands(-14, 10), wears: { finish: 'gloss', five: ['#e0121f', '#5f7d22', '#3f9a3a', '#fff0cf', '#5b1a48'], light: 'soft' } },
  lock: { label: '挂锁 Padlock', w: 720, h: 900, look: stands(-28, 12), wears: { finish: 'cord', five: ['#3350ff', '#ffc53a', '#18181a', '#f1ebdd', '#ff4b1f'], light: 'window' } },
  bell: { label: '铃铛 Bell', w: 800, h: 900, look: stands(-20, 8, -16), wears: { finish: 'metal', five: ['#f0b43a', '#c8452c', '#f0b43a', '#fff0cf', '#5b1a48'], light: 'soft' } },
  bulb: { label: '灯泡 Light bulb', w: 720, h: 900, look: stands(-14, 10, 20), wears: { finish: 'resin', five: ['#ffd23f', '#d9dade', '#ff6a2a', '#1a1a1c', '#2746ff'], light: 'soft' } },
  pin: { label: '图钉 Push pin', w: 800, h: 900, look: stands(0, 18, 34), wears: { finish: 'stripe', five: ['#fff3e2', '#d6d8dd', '#ff3b30', '#f3efe2', '#d0562a'], light: 'soft' } },
} satisfies Record<string, Kind & { wears: Wears }>

export type ThornKind = keyof typeof THORNS
export type ThingKind = keyof typeof THINGS
export type SolidKind = ThornKind | ThingKind
export const SOLIDS: Record<SolidKind, Kind> = { ...THORNS, ...THINGS }
export const wears = (kind: ThingKind): Wears => THINGS[kind].wears
export const isThing = (kind: SolidKind): kind is ThingKind => Object.hasOwn(THINGS, kind)

export const solidKind = (parameters: ToolParameterValues): SolidKind => {
  const kind = String(parameters[SOLID_KIND])
  return Object.hasOwn(SOLIDS, kind) ? (kind as SolidKind) : 'ring'
}

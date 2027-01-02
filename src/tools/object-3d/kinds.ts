import type { ToolParameterValues } from '../types'

/* The list of solids alone, so that a page knows their sizes without what builds them. */

interface Kind {
  label: string
  /** The size it comes onto a page with, page px. It keeps its shape in any other. */
  w: number
  h: number
  /** What its tile sets beside the kind itself. */
  look: ToolParameterValues
}

export const SOLID_KIND = 'solid.kind'
export const SOLID_LOOK = 'solid.look'
export const SOLID_TURN = 'solid.turn'
export const SOLID_TILT = 'solid.tilt'
export const SOLID_DENSE = 'solid.dense'

const view = (look: string, turn: number, tilt: number) => ({ [SOLID_LOOK]: look, [SOLID_TURN]: turn, [SOLID_TILT]: tilt })

const KINDS = {
  ring: { label: '荆棘环 Thorn ring', w: 900, h: 900, look: view('chrome', 0.05, 16) },
  knot: { label: '荆棘结 Thorn knot', w: 900, h: 900, look: view('oil', 0.06, 18) },
  burr: { label: '刺球 Burr', w: 720, h: 720, look: view('black', 0.04, 12) },
  flare: { label: '长芒星 Flare', w: 560, h: 560, look: view('soft', 0.07, 10) },
  corner: { label: '荆棘角 Thorn corner', w: 760, h: 760, look: view('chrome', 0.03, 8) },
  crest: { label: '荆棘横饰 Thorn crest', w: 1200, h: 820, look: view('gold', 0.04, 10) },
  frame: { label: '荆棘框 Thorn frame', w: 1000, h: 1240, look: view('chrome', 0.03, 6) },
  vine: { label: '荆棘条 Thorn vine', w: 1300, h: 420, look: view('colour', 0.03, 12) },
} satisfies Record<string, Kind>

export type SolidKind = keyof typeof KINDS
export const SOLIDS: Record<SolidKind, Kind> = KINDS

export const solidKind = (parameters: ToolParameterValues): SolidKind => {
  const kind = String(parameters[SOLID_KIND])
  return Object.hasOwn(SOLIDS, kind) ? (kind as SolidKind) : 'ring'
}

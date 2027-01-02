/* What the things are made of, their colours, and the light they stand in. */

/** One material. */
export type Stuff = 'gloss' | 'rubber' | 'glaze' | 'resin' | 'metal' | 'satin' | 'cord' | 'terrazzo' | 'stripe' | 'oil'

interface Finish {
  label: string
  /** What each part is made of, the body first. */
  parts: readonly [Stuff, Stuff, Stuff, Stuff]
}

export const FINISHES = {
  gloss: { label: '亮面塑料 Gloss', parts: ['gloss', 'gloss', 'gloss', 'gloss'] },
  rubber: { label: '软胶配金属 Rubber + metal', parts: ['rubber', 'satin', 'metal', 'satin'] },
  glaze: { label: '釉面陶瓷 Glaze', parts: ['glaze', 'glaze', 'glaze', 'glaze'] },
  resin: { label: '透明树脂 Resin', parts: ['resin', 'metal', 'metal', 'gloss'] },
  metal: { label: '镜面金属 Mirror metal', parts: ['metal', 'satin', 'metal', 'satin'] },
  satin: { label: '哑光铝 Satin metal', parts: ['satin', 'rubber', 'metal', 'rubber'] },
  cord: { label: '灯芯绒 Corduroy', parts: ['cord', 'gloss', 'gloss', 'gloss'] },
  terrazzo: { label: '水磨石 Terrazzo', parts: ['terrazzo', 'satin', 'gloss', 'satin'] },
  stripe: { label: '糖果条纹 Candy stripe', parts: ['stripe', 'gloss', 'gloss', 'gloss'] },
  oil: { label: '油膜 Oil film', parts: ['oil', 'metal', 'oil', 'metal'] },
} as const satisfies Record<string, Finish>
export type FinishId = keyof typeof FINISHES

/** Five colours: the body, the second part, the third, the fourth, and one more for a pattern. */
export const COLOURS = {
  signal: { label: '信号 Signal', five: ['#ff4b1f', '#f1ebdd', '#2746ff', '#17181b', '#ffc83d'] },
  candy: { label: '糖纸 Candy', five: ['#ff7fb0', '#e22d2a', '#fff0cf', '#9fdfc0', '#5b1a48'] },
  field: { label: '草场 Field', five: ['#c4ee35', '#0d4a31', '#f3efe2', '#93c2ff', '#d0562a'] },
  mono: { label: '黑白 Mono', five: ['#f4f4f2', '#141517', '#d3d5d8', '#8d9095', '#ff4b1f'] },
} as const
export type ColourId = keyof typeof COLOURS

/** A lamp with a flat front: where it hangs as the viewer sees it (x right, y up, z to the viewer), half its size as tangents of the angle. */
interface Lamp {
  at: readonly [number, number, number]
  w: number
  h: number
  colour: string
  power: number
}
export interface Light {
  label: string
  /** The air above and below, and how bright it is. */
  top: string
  low: string
  fill: number
  lamps: Lamp[]
}
const lamp = (x: number, y: number, z: number, w: number, h: number, colour: string, power: number): Lamp => ({ at: [x, y, z], w, h, colour, power })
const pane = (x: number, y: number, z: number) => lamp(x, y, z, 0.15, 0.15, '#fff3df', 38)

export const LIGHTS = {
  soft: { label: '柔光箱 Softbox', top: '#dfe6f2', low: '#8f8a84', fill: 0.5, lamps: [lamp(-0.7, 0.75, 0.55, 0.55, 0.4, '#fff6ea', 9), lamp(1, 0.15, 0.3, 0.16, 0.8, '#eaf1ff', 8), lamp(0, -0.9, 0.4, 0.6, 0.3, '#ffffff', 0.8)] },
  hard: { label: '硬光 Hard sun', top: '#8c97ab', low: '#4a4744', fill: 0.55, lamps: [lamp(0.62, 0.85, 0.6, 0.09, 0.09, '#fff0da', 190), lamp(-1, 0.1, 0.2, 0.2, 0.7, '#cfdcff', 1.6)] },
  window: { label: '窗光 Window', top: '#c9d3e3', low: '#7d766d', fill: 0.42, lamps: [pane(-0.95, 0.75, 0.62), pane(-0.62, 0.75, 0.85), pane(-0.95, 0.35, 0.62), pane(-0.62, 0.35, 0.85)] },
  duo: { label: '冷暖 Warm and cool', top: '#3b4a72', low: '#5a3a30', fill: 0.5, lamps: [lamp(-1, 0.35, 0.35, 0.3, 0.75, '#ff8a4a', 11), lamp(1, 0.25, 0.25, 0.3, 0.8, '#4f86ff', 13), lamp(0, 1, 0.1, 0.4, 0.25, '#ffffff', 2.4)] },
} satisfies Record<string, Light>
export type LightId = keyof typeof LIGHTS

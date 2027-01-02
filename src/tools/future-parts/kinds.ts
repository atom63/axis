import type { ToolParameterValues } from '../types'

/* The list of parts alone, so that a page knows their sizes without what draws them. */

interface Part {
  label: string
  /** The size it comes onto a page with, page px. */
  w: number
  h: number
  /** It is cut to any frame; without, it keeps its shape. */
  cut?: true
  /** What its tile sets beside the part itself. */
  look?: ToolParameterValues
}

const W = (weight: number, dense?: number) => ({ 'future.line': weight, ...(dense === undefined ? {} : { 'future.dense': dense }) })

export const FUTURE_KIND = 'future.kind'

const PARTS = {
  corner: { label: '荆棘角 Thorn corner', w: 620, h: 620 },
  crest: { label: '荆棘横饰 Thorn crest', w: 1000, h: 476 },
  wreath: { label: '荆棘环 Thorn ring', w: 560, h: 560 },
  flare: { label: '长芒星 Flare', w: 360, h: 360 },
  joints: { label: '黏连线 Liquid joints', w: 960, h: 600, look: { 'future.look': 'flat' } },
  blaze: { label: '焰轮 Blaze wheel', w: 360, h: 360, look: { 'future.look': 'flat' } },
  tunnel: { label: '透视隧道 Tunnel', w: 480, h: 480 },
  horizon: { label: '地平线 Horizon', w: 720, h: 480 },
  terrain: { label: '线框山 Terrain', w: 760, h: 480, look: W(2.5) },
  ball: { label: '条纹球 Striped ball', w: 360, h: 360 },
  ripple: { label: '错位波纹 Slipped rings', w: 440, h: 440 },
  globe: { label: '经纬球 Globe', w: 400, h: 400 },
  twist: { label: '旋转方阵 Twist', w: 360, h: 360, look: W(3) },
  chain: { label: '环链 Coil', w: 900, h: 110, cut: true, look: W(3) },
  flow: { label: '流纹 Flow', w: 900, h: 300, cut: true },
  orbit: { label: '轨道图 Orbits', w: 620, h: 620, look: W(3) },
  phases: { label: '月相 Moon phases', w: 900, h: 110, cut: true, look: W(3) },
  scope: { label: '示波格 Scope', w: 720, h: 260, cut: true, look: W(3) },
  ruler: { label: '标尺 Scale', w: 900, h: 90, cut: true, look: W(3) },
  circuit: { label: '电路走线 Circuit', w: 760, h: 560 },
  finger: { label: '指纹 Fingerprint', w: 340, h: 460 },
  matrix: { label: '点阵带 Lamps', w: 900, h: 110, cut: true, look: W(2) },
  platter: { label: '光盘 Disc', w: 560, h: 560, look: W(3) },
  burst: { label: '点阵爆 Dot burst', w: 360, h: 360 },
  speed: { label: '速度条 Speed bars', w: 900, h: 80, cut: true },
  plate: { label: '切角标题框 Title frame', w: 1100, h: 720, cut: true },
  pod: { label: '胶囊窗 Capsule window', w: 1100, h: 620, cut: true },
  form: { label: '节点表格 Node form', w: 900, h: 1100, cut: true, look: W(3) },
  desktop: { label: '旧系统窗口 Old window', w: 800, h: 620, cut: true },
  girder: { label: '机械纹 Girder', w: 900, h: 130, cut: true, look: W(3.5) },
} satisfies Record<string, Part>

export type FuturePart = keyof typeof PARTS
export const FUTURE_PARTS: Record<FuturePart, Part> = PARTS

export const futureKind = (parameters: ToolParameterValues): FuturePart => {
  const kind = String(parameters[FUTURE_KIND])
  return Object.hasOwn(FUTURE_PARTS, kind) ? (kind as FuturePart) : 'corner'
}

import { contrast } from '../pieces/draw'
import { fourColors } from '../pieces/colors'
import type { ToolPalettePreset, ToolRunRequest } from '../types'

/** The colours of one gradient: the ground behind the shape and the stops that run across it, from its edge inwards. */
export interface GradientColors {
  ground: string
  stops: string[]
}

const own: { id: string; label: string; ink: string; accent: string; secondary: string; ground: string; stops: string[] }[] = [
  { id: 'grad-persimmon', label: '柿子 Persimmon', ink: '#f6efdf', accent: '#f0522d', secondary: '#7cc7ae', ground: '#0c1a24', stops: ['#f0522d', '#f6b48a', '#f3e7c6', '#7cc7ae', '#0e5a60'] },
  { id: 'grad-evening', label: '傍晚 Evening', ink: '#1c2464', accent: '#5a3fb8', secondary: '#f58fa0', ground: '#ffe9cc', stops: ['#2438a8', '#8c6bd9', '#f58fa0', '#ffc9a3', '#fff3d6'] },
  { id: 'grad-hawthorn', label: '山楂 Hawthorn', ink: '#4a0f28', accent: '#c93520', secondary: '#b96aa8', ground: '#f4ebd8', stops: ['#f2b63c', '#e3472b', '#5a1230', '#b96aa8', '#f3c4cf'] },
  { id: 'grad-moss', label: '苔火 Moss Fire', ink: '#f3efb8', accent: '#ff8a5b', secondary: '#2fa56b', ground: '#0b1412', stops: ['#0f4b3e', '#2fa56b', '#e9e27a', '#ff8a5b', '#7a2a4e'] },
  { id: 'grad-chalk', label: '粉笔 Chalk', ink: '#3b1022', accent: '#b52a37', secondary: '#3e63b5', ground: '#e0d9e8', stops: ['#5c1027', '#c22f3a', '#ff8a5c', '#ffe2a6', '#a9cbe8', '#3e63b5'] },
  { id: 'grad-sweetpea', label: '豌豆花 Sweet Pea', ink: '#fbf6d8', accent: '#d6e04a', secondary: '#f0a2c0', ground: '#171e10', stops: ['#2f4a16', '#7f9f22', '#d6e04a', '#fbf6d8', '#f0a2c0', '#8a2a55'] },
  { id: 'grad-copper', label: '铜 Copper', ink: '#fff6e4', accent: '#e58a52', secondary: '#4f7fe0', ground: '#150b12', stops: ['#4a1f22', '#b5643c', '#f2c48e', '#fff6e4', '#4f7fe0'] },
  { id: 'grad-wisteria', label: '紫藤 Wisteria', ink: '#f1effc', accent: '#c9d64a', secondary: '#8e8ac0', ground: '#120f26', stops: ['#3d3768', '#8e8ac0', '#f1effc', '#c9d64a', '#56701a'] },
  { id: 'grad-pencil', label: '红蓝铅笔 Red & Blue Pencil', ink: '#1a2f7a', accent: '#c8391f', secondary: '#1e3fb8', ground: '#f1eadc', stops: ['#1e3fb8', '#5b8def', '#f2b7c6', '#f2603f', '#8e1c3a'] },
  { id: 'grad-aquarium', label: '水族馆 Aquarium', ink: '#eaf7f2', accent: '#e8f26b', secondary: '#ff9db8', ground: '#070b22', stops: ['#e8f26b', '#1fa68e', '#2c7bd1', '#c2336f', '#ff9db8'] },
]

export const gradientPalettes: ToolPalettePreset[] = own.map(({ id, label, ground, ink, accent, secondary }) => ({ id, label, roles: { background: ground, ink, accent, secondary } }))

/** One of the gradients above by its roles, as a page sets those and not a name; any other palette makes one of its four colours. */
export function colorsOf(palette: ToolRunRequest['palette']): GradientColors {
  const known = own.find(({ ground, ink, accent, secondary }) => ground === palette.background && ink === palette.ink && accent === palette.accent && secondary === palette.secondary)
  if (known) return known
  const [ground, ...rest] = fourColors(palette)
  // The one nearest to the ground inside, so the shape goes out into it.
  const stops = rest.sort((a, b) => contrast(b, ground) - contrast(a, ground))
  return { ground, stops: stops.length > 1 ? stops : [...stops, ground] }
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)

/** A colour in linear light, 0 to 1. */
export const linear = (hex: string) => [1, 3, 5].map((at) => toLinear(parseInt(hex.slice(at, at + 2), 16) / 255))

function lab([r, g, b]: number[]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}

function unlab([L, a, b]: number[]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
}

/** Lightness as the eye has it, 0 to 1. */
export const lightness = (hex: string) => lab(linear(hex))[0]

/** Steps in a ramp. */
export const STEPS = 2047

/** Colours blended by eye (OKLab) into linear light, three numbers a step; each stop stands at `at`, or evenly. */
export function ramp(colors: string[], at = colors.map((_, i) => i / Math.max(1, colors.length - 1))): Float32Array {
  const labs = colors.map((hex) => lab(linear(hex)))
  const out = new Float32Array((STEPS + 1) * 3)
  let i = 0
  for (let step = 0; step <= STEPS; step += 1) {
    const t = step / STEPS
    while (i < colors.length - 2 && t > at[i + 1]) i += 1
    const next = Math.min(i + 1, colors.length - 1)
    const even = Math.min(1, Math.max(0, (t - at[i]) / (at[next] - at[i] || 1)))
    // Half eased at the stops: no corner shows where two blends meet, and none stands still.
    const u = 0.5 * even + 0.5 * even * even * (3 - 2 * even)
    const color = unlab(labs[i].map((value, c) => value + (labs[next][c] - value) * u))
    for (let c = 0; c < 3; c += 1) out[step * 3 + c] = Math.min(1, Math.max(0, color[c]))
  }
  return out
}

const BYTES = 4095
let bytes: Float32Array | undefined

/** Linear light to 0..255, read by the square root so the darks keep their steps. */
export function byteOf(value: number) {
  bytes ??= Float32Array.from({ length: BYTES + 1 }, (_, i) => toSrgb((i / BYTES) ** 2) * 255)
  return bytes[(Math.sqrt(value < 0 ? 0 : value > 1 ? 1 : value) * BYTES + 0.5) | 0]
}

import type { ParameterDefinition } from '../../engine/parameterSchema'
import { fmt, num, page, photoStats, subjectBox } from '../image-stretch/art'
import type { ResolvedSubject } from '../mask'
import { createOccupancy, stampRect } from '../occupancy'
import { contrast, mix, rgbToHex } from '../sign-wall/colours'
import type { ToolLoop, ToolOutput, ToolPreset, ToolRunRequest } from '../types'
import { landform, terrainNoise } from './field'
import { soften } from '../soften'
import { clamp, FORM } from './form'

/* Cut after cut through the relief, one in front of the other from top to foot, each in the photo's own colours. */

const form = 'ridges'

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'ridges.rise', form, kind: 'range', label: '高度 Height', hint: '主体隆起多高。0 是一排平线。', min: 0, max: 1, step: 0.01, defaultValue: 0.55 },
  { id: 'ridges.count', form, kind: 'range', label: '几排 Ridges', hint: '从上到下几排。', min: 16, max: 120, step: 1, defaultValue: 58 },
  { id: 'ridges.weight', form, kind: 'range', label: '粗细 Weight', hint: '线占一排的多少。', min: 0.1, max: 1, step: 0.05, defaultValue: 0.55 },
  { id: 'ridges.size', form, kind: 'range', label: '主体大小 Size', hint: '主体占画面多大。', min: 0.4, max: 1.4, step: 0.05, defaultValue: 0.85 },
  { id: 'ridges.relief', form, kind: 'range', label: '起伏 Relief', hint: '照片的明暗和地面的不平，各占多少起伏。', min: 0, max: 1, step: 0.05, defaultValue: 0.4 },
]

export const LOOP: ToolLoop = { parameterId: 'ridges.rise', to: 0 }

export const PRESETS: ToolPreset[] = [
  { id: 'ridges-pepper', label: '山脊 · 红椒', inputs: { subject: 'sample:red-pepper' }, parameters: { [FORM]: form, 'palette.preset': 'night-brass' } },
  { id: 'ridges-robot', label: '山脊 · 机器人', inputs: { subject: 'sample:tin-robot' }, parameters: { [FORM]: form, 'palette.preset': 'ref-black-white' } },
]

export function draw(request: ToolRunRequest, subject: ResolvedSubject): ToolOutput {
  const { canvas, parameters, palette, seed } = request
  const { width: W, height: H } = canvas
  const short = Math.min(W, H)
  const box = subjectBox(subject)
  const count = Math.round(clamp(num(parameters['ridges.count'], 58), 8, 160))
  const size = clamp(num(parameters['ridges.size'], 0.85), 0.2, 2)
  const relief = clamp(num(parameters['ridges.relief'], 0.4), 0, 1)
  const scale = Math.min((W * size) / box.w, (H * size) / box.h)
  const [x, y] = [W / 2 - (box.x + box.w / 2) * scale, H * 0.53 - (box.y + box.h / 2) * scale]
  const cell = W / 200
  const cols = 201
  const rows = Math.ceil(H / cell) + 1
  const k = subject.scale * scale
  const inside = new Float32Array(cols * rows)
  const light = new Float32Array(cols * rows)
  const { analysis } = subject.image
  const colour = (c: number, r: number): [number, number, number] => {
    const px = Math.round(clamp((c * cell - x) / scale / (subject.image.width / analysis.width), 0, analysis.width - 1))
    const py = Math.round(clamp((r * cell - y) / scale / (subject.image.height / analysis.height), 0, analysis.height - 1))
    const at = (py * analysis.width + px) * 4
    return [analysis.data[at], analysis.data[at + 1], analysis.data[at + 2]]
  }
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const mx = (c * cell - x) / k
      const my = (r * cell - y) / k
      const i = r * cols + c
      inside[i] = subject.coverage(mx, my, mx + cell / k, my + cell / k)
      if (inside[i] > 0) {
        const [red, green, blue] = colour(c, r)
        light[i] = ((0.3 * red + 0.59 * green + 0.11 * blue) / 255) * inside[i]
      }
    }
  }
  const land = landform(inside, cols, rows, cols * 0.05, 0.3)
  const smooth = soften(land, cols, rows, 2)
  const shade = soften(light, cols, rows, 1)
  const noise = terrainNoise(cols, rows, W / 200, seed, request.seedBlend)
  const rise = clamp(num(parameters['ridges.rise'], 0.55), 0, 1) * short * 0.3
  const step = (H * 1.06) / count
  const weight = clamp(num(parameters['ridges.weight'], 0.55), 0.05, 1) * step
  const line = contrast(palette.ink, palette.background) >= contrast(palette.accent, palette.background) ? palette.ink : palette.accent
  const defs: string[] = []
  const drawn: string[] = []
  for (let ridge = 0; ridge < count; ridge += 1) {
    const base = (ridge + 0.6) * step
    const r = Math.min(rows - 1, Math.round(base / cell))
    const points: string[] = []
    const stops: string[] = []
    for (let c = 0; c < cols; c += 1) {
      const i = r * cols + c
      const up = rise * (smooth[i] * (1 + relief * (shade[i] - 0.4) * 1.2) + Math.max(0, noise[i]) * relief * 0.12)
      points.push(`${fmt(c * cell, 1)} ${fmt(base - up, 1)}`)
      if (c % 3 === 0) stops.push(`<stop offset="${fmt(c / (cols - 1), 3)}" stop-color="${inside[i] > 0.5 ? rgbToHex(colour(c, r)) : mix(palette.background, line, 0.42)}" />`)
    }
    defs.push(`<linearGradient id="rg-${ridge}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="0">${stops.join('')}</linearGradient>`)
    const d = points.join('L')
    drawn.push(`<path d="M${d}V${fmt(base + step * 3, 1)}H0Z" fill="${palette.background}" /><path d="M${d}" fill="none" stroke="url(#rg-${ridge})" stroke-width="${fmt(weight)}" stroke-linejoin="round" />`)
  }
  const svg = page(request, defs.join(''), drawn.join('\n'), 'Contour: ridges')
  const occupancy = createOccupancy(W, H)
  stampRect(occupancy, 0, 0, W, H)
  return { svg, width: W, height: H, occupancy, stats: { levels: count, loops: count, labels: 0, ...photoStats(subject, svg) } }
}

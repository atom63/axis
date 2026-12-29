import type { ParameterDefinition } from '../../engine/parameterSchema'
import type { GlyphFont } from '../glyph-fill/font'
import { fmt, num, page, photoStats, subjectBox } from '../image-stretch/art'
import type { ResolvedSubject } from '../mask'
import { createOccupancy, stampRect } from '../occupancy'
import { toolRng } from '../seed'
import { contrast, enrich, mix, rgbToHex } from '../sign-wall/colours'
import type { ToolLoop, ToolOutput, ToolPreset, ToolRunRequest } from '../types'
import { clamp, FORM, frameOf } from './bend'

/* The page in squares of every size with a character in each: few and huge where the photo is calm, many and tiny where it has detail. */

const form = 'mosaic'

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'mosaic.detail', form, kind: 'range', label: '细节 Detail', hint: '照片变化多大的地方才拆成更小的字。多 = 更像照片，少 = 大字更多。', min: 0, max: 1, step: 0.01, defaultValue: 0.6 },
  { id: 'mosaic.least', form, kind: 'range', label: '拆几次 Splits', hint: '一个大字最多一分为四几次。', min: 2, max: 5, step: 1, defaultValue: 4 },
  { id: 'mosaic.size', form, kind: 'range', label: '主体大小 Size', hint: '主体占画面多大，超过 1 就出血。', min: 0.5, max: 1.6, step: 0.05, defaultValue: 0.95 },
  { id: 'mosaic.contrast', form, kind: 'range', label: '深浅 Contrast', hint: '字和它的格子颜色差多少。', min: 0.1, max: 1, step: 0.05, defaultValue: 0.5 },
]

export const LOOP: ToolLoop = { parameterId: 'mosaic.detail', to: 0 }

export const PRESETS: ToolPreset[] = [
  { id: 'mosaic-banana', label: '大小字 · 香蕉', inputs: { subject: 'sample:banana', fill: '大香蕉一根' }, parameters: { [FORM]: form, 'palette.preset': 'ref-violet-white' } },
  { id: 'mosaic-robot', label: '大小字 · 机器人', inputs: { subject: 'sample:tin-robot', fill: 'ROBOT' }, parameters: { [FORM]: form, 'palette.preset': 'ref-lemon-black' } },
]

export function draw(request: ToolRunRequest, subject: ResolvedSubject, font: GlyphFont): ToolOutput {
  const { canvas, parameters, palette, inputs } = request
  const { width: W, height: H } = canvas
  const box = subjectBox(subject)
  const size = clamp(num(parameters['mosaic.size'], 0.95), 0.2, 2)
  const scale = Math.min((W * size) / box.w, (H * size) / box.h)
  const [x, y] = [W / 2 - (box.x + box.w / 2) * scale, H / 2 - (box.y + box.h / 2) * scale]
  const detail = clamp(num(parameters['mosaic.detail'], 0.6), 0, 1)
  const deepest = Math.round(clamp(num(parameters['mosaic.least'], 4), 1, 6))
  const strength = clamp(num(parameters['mosaic.contrast'], 0.5), 0, 1)

  // Whole squares: the longer side of the page takes the number that leaves the least over.
  const across = Math.max(2, Math.round(W / (Math.max(W, H) / 5)))
  const big = W / across
  const down = Math.ceil(H / big)
  const fine = 2 ** deepest * 2
  const [cols, rows] = [across * fine, down * fine]
  const cell = big / fine
  const offset = (H - down * big) / 2
  const { analysis, width } = subject.image
  const k = (width / analysis.width) * scale
  const ground = [1, 3, 5].map((at) => parseInt(palette.background.slice(at, at + 2), 16))
  // What the page would show at each fine cell, and its running sums, so any square's mean and spread is four reads.
  const sums = Array.from({ length: 4 }, () => new Float64Array((cols + 1) * (rows + 1)))
  const cover = new Float64Array((cols + 1) * (rows + 1))
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const [mx, my] = [(c * cell - x) / k, (offset + r * cell - y) / k]
      const solid = subject.coverage(mx, my, mx + cell / k, my + cell / k)
      const at = (clamp(Math.round(my + cell / k / 2), 0, analysis.height - 1) * analysis.width + clamp(Math.round(mx + cell / k / 2), 0, analysis.width - 1)) * 4
      const shown = ground.map((channel, i) => (solid > 0 ? analysis.data[at + i] * solid + channel * (1 - solid) : channel))
      const values = [...shown, shown.reduce((sum, v) => sum + v * v, 0)]
      const i = (r + 1) * (cols + 1) + c + 1
      values.forEach((value, s) => (sums[s][i] = value + sums[s][i - 1] + sums[s][i - cols - 1] - sums[s][i - cols - 2]))
      cover[i] = solid + cover[i - 1] + cover[i - cols - 1] - cover[i - cols - 2]
    }
  }
  const mean = (table: Float64Array, c: number, r: number, n: number) => (table[(r + n) * (cols + 1) + c + n] - table[r * (cols + 1) + c + n] - table[(r + n) * (cols + 1) + c] + table[r * (cols + 1) + c]) / (n * n)

  const chars = Array.from(inputs.fill ?? '').filter((char) => char.trim() && font.outline(char))
  const first = Math.floor(toolRng(request.seed, request.seedBlend, (seed) => seed * 3001 + 7).next() * chars.length)
  const tiles: string[] = []
  const marks: string[] = []
  // A square splits when its spread passes this; at 0 none does.
  const limit = 10 + 110 * (1 - detail) ** 1.6
  let count = 0
  const place = (c: number, r: number, n: number, depth: number) => {
    const rgb = [0, 1, 2].map((s) => mean(sums[s], c, r, n)) as [number, number, number]
    const spread = Math.sqrt(Math.max(0, mean(sums[3], c, r, n) - rgb.reduce((sum, v) => sum + v * v, 0)))
    if (depth < deepest && detail > 0 && spread > limit * (1 + depth * 0.12)) {
      for (const [dc, dr] of [[0, 0], [1, 0], [0, 1], [1, 1]]) place(c + (dc * n) / 2, r + (dr * n) / 2, n / 2, depth + 1)
      return
    }
    const empty = mean(cover, c, r, n) < 0.02
    const tile = empty ? palette.background : rgbToHex(enrich(rgb, 1.25))
    const [px, py, side] = [c * cell, offset + r * cell, n * cell]
    tiles.push(`<rect x="${fmt(px)}" y="${fmt(py)}" width="${fmt(side + 0.5)}" height="${fmt(side + 0.5)}" fill="${tile}" />`)
    if (chars.length === 0) return
    // Taken by its place, not in turn: a square that splits leaves every other character as it was.
    const char = chars[(first + c / n + (r / n) * 3 + depth) % chars.length]
    const bbox = frameOf(font.outline(char)!.bbox, font.unitsPerEm)
    const away = contrast('#ffffff', tile) > contrast('#000000', tile) ? '#ffffff' : '#000000'
    const colour = empty ? mix(palette.background, palette.ink, 0.1 + strength * 0.8) : mix(tile, away, (0.18 + strength * 0.7) * (1 - (depth / deepest) * 0.5))
    const pad = side * 0.06
    const [sx, sy] = [(side - pad * 2) / (bbox.x2 - bbox.x1), (side - pad * 2) / (bbox.y2 - bbox.y1)]
    marks.push(`<use fill="${colour}" transform="matrix(${sx.toFixed(5)} 0 0 ${sy.toFixed(5)} ${fmt(px + pad - bbox.x1 * sx)} ${fmt(py + pad - bbox.y1 * sy)})" href="#mo-${chars.indexOf(char)}" />`)
    count += 1
  }
  for (let r = 0; r < down; r += 1) for (let c = 0; c < across; c += 1) place(c * fine, r * fine, fine, 0)
  const svg = page(request, chars.map((char, i) => `<path id="mo-${i}" d="${font.outline(char)!.d}" />`).join(''), `${tiles.join('')}${marks.join('')}`, 'Photo glyph: mosaic')
  const occupancy = createOccupancy(W, H)
  stampRect(occupancy, 0, 0, W, H)
  return { svg, width: W, height: H, occupancy, stats: { glyphCount: count, cols: across, rows: down, photoColours: count, ...photoStats(subject, svg) } }
}

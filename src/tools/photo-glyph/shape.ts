import type { ParameterDefinition } from '../../engine/parameterSchema'
import type { GlyphFont } from '../glyph-fill/font'
import { cutDefs, fmt, num, page, photoStats, subjectBox } from '../image-stretch/art'
import type { ResolvedSubject } from '../mask'
import { createOccupancy, stampSubject } from '../occupancy'
import { toolRng } from '../seed'
import { subjectColours } from '../sign-wall/colours'
import type { ToolLoop, ToolOutput, ToolPreset, ToolRunRequest } from '../types'
import { bend, clamp, FORM, frameOf } from './bend'

/* A few big characters stretched until they are the subject: each row runs from one side of its outline to the other. */

const form = 'shape'
const COLOURS = ['photo', 'palette'] as const

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'shape.rows', form, kind: 'range', label: '几行 Rows', hint: '主体从上到下分成几行字。放不下字的细碎部分保留照片。', min: 2, max: 16, step: 1, defaultValue: 7 },
  { id: 'shape.uneven', form, kind: 'range', label: '高矮差别 Uneven', hint: '0 每行一样高，1 有的很高有的很扁。', min: 0, max: 1, step: 0.05, defaultValue: 0.5 },
  { id: 'shape.wave', form, kind: 'range', label: '起伏 Wave', hint: '高矮从上往下流动，走完一轮正好接上。', min: 0, max: 1, step: 0.01, defaultValue: 0 },
  { id: 'shape.gap', form, kind: 'range', label: '行距 Gap', hint: '行与行、字与字之间留多少。', min: 0, max: 0.03, step: 0.001, defaultValue: 0.007 },
  { id: 'shape.colour', form, kind: 'select', label: '字里是 Inside', hint: '字里透出照片，或者用配色。', options: [...COLOURS], optionLabels: { photo: '照片 Photo', palette: '配色 Palette' }, defaultValue: 'photo' },
]

export const LOOP: ToolLoop = { parameterId: 'shape.wave', to: 1, keys: [[0, 0], [1, 1]], ease: 'linear' }

export const PRESETS: ToolPreset[] = [
  { id: 'shape-pepper', label: '撑满 · 辣', inputs: { subject: 'sample:red-pepper', fill: 'RED HOT PEPPER' }, parameters: { [FORM]: form, 'shape.rows': 6, 'palette.preset': 'studio-white' } },
  { id: 'shape-soda', label: '撑满 · 汽水', inputs: { subject: 'sample:soda-can', fill: '冰的才好喝' }, parameters: { [FORM]: form, 'shape.rows': 4, 'palette.preset': 'ref-lemon-black' } },
]

/** Heights of the rows, adding up to 1: each swells and shrinks as `wave` goes round once. */
export function rowShares(rows: number, uneven: number, wave: number, phases: number[]) {
  const sizes = Array.from({ length: rows }, (_, row) => Math.exp(uneven * 1.25 * Math.sin(Math.PI * 2 * (phases[row] - wave))))
  const whole = sizes.reduce((sum, size) => sum + size, 0)
  return sizes.map((size) => size / whole)
}

/** Where the outline steps in or out by a third of the whole width within a short way, 0..1 down it, with both ends. */
export function stepsOf(widths: number[]) {
  const most = Math.max(...widths)
  const reach = Math.max(1, Math.round(widths.length * 0.02))
  const steps = [0]
  const jump = (line: number) => Math.abs((widths[line + reach] ?? 0) - (widths[line - reach] ?? 0))
  for (let line = reach; line < widths.length - reach; line += 1) {
    if (jump(line) < most * 0.3) continue
    let best = line
    while (line < widths.length - reach && jump(line) >= most * 0.3) {
      if (jump(line) > jump(best)) best = line
      line += 1
    }
    const at = best / widths.length
    if (at - steps.at(-1)! > 0.05 && at < 0.95) steps.push(at)
  }
  return [...steps, 1]
}

/** The rows, 0..1 down the subject: dealt out to the lengths between two steps by their height, at least one to each. */
export function rowPlaces(steps: number[], rows: number, uneven: number, wave: number, phases: number[]) {
  const spans = steps.slice(1).map((to, i) => ({ from: steps[i], size: to - steps[i], rows: 1 }))
  for (let left = rows - spans.length; left > 0; left -= 1) spans.reduce((a, b) => (b.size / b.rows > a.size / a.rows ? b : a)).rows += 1
  let row = 0
  return spans.flatMap((span) => {
    let at = span.from
    const shares = rowShares(span.rows, uneven, wave, Array.from({ length: span.rows }, () => phases[row++ % phases.length]))
    return shares.map((share) => ({ from: at, to: (at += share * span.size) }))
  })
}

interface Span {
  from: number
  to: number
}

export function draw(request: ToolRunRequest, subject: ResolvedSubject, font: GlyphFont): ToolOutput {
  const { canvas, parameters, palette, inputs } = request
  const { content } = canvas
  const { mask } = subject
  const box = subjectBox(subject)
  const scale = Math.min(content.w / box.w, content.h / box.h)
  const [x, y] = [content.x + content.w / 2 - (box.x + box.w / 2) * scale, content.y + content.h / 2 - (box.y + box.h / 2) * scale]
  const k = subject.scale * scale
  const rows = Math.round(clamp(num(parameters['shape.rows'], 7), 1, 24))
  const uneven = clamp(num(parameters['shape.uneven'], 0.5), 0, 1)
  const wave = clamp(num(parameters['shape.wave'], 0), 0, 1) % 1
  const gap = clamp(num(parameters['shape.gap'], 0.007), 0, 0.05) * Math.min(canvas.width, canvas.height)
  const photo = parameters['shape.colour'] !== 'palette'
  const rng = toolRng(request.seed, request.seedBlend, (seed) => seed * 5009 + 13)
  const phases = Array.from({ length: rows }, (_, row) => row * 0.31 + rng.next() * 0.5)

  // The parts of the subject on each line of its mask, page px. A gap a character could hardly show is closed.
  const { bbox } = mask
  const least = (box.w * scale) * 0.035
  const lines: Span[][] = Array.from({ length: bbox.h }, (_, line) => {
    const spans: Span[] = []
    for (let i = bbox.x; i <= bbox.x + bbox.w; i += 1) {
      if (i >= mask.width || mask.alpha[(bbox.y + line) * mask.width + i] < 0.5) continue
      const start = i
      while (i < mask.width && mask.alpha[(bbox.y + line) * mask.width + i] >= 0.5) i += 1
      const [from, to] = [x + start * k, x + i * k]
      const last = spans.at(-1)
      if (last && from - last.to < least) last.to = to
      else spans.push({ from, to })
    }
    return spans
  })
  const top = y + bbox.y * k
  const height = bbox.h * k

  const words = (inputs.fill ?? '').trim().split(/\s+/).map((word) => Array.from(word).filter((char) => font.outline(char))).filter((word) => word.length > 0)
  const chars = words.flat()
  // Words with spaces between them, or in Latin letters, take a row each; a run of Han characters is dealt out by room.
  const whole = words.length > 1 || chars.every((char) => char.charCodeAt(0) < 0x2e80)
  let cursor = 0
  let taken = 0
  const paths: string[] = []
  const bare: string[] = []
  // A row never runs across a sudden step in the outline (a lamp's shade and its stem): each length between two has rows of its own.
  const widths = lines.map((spans) => (spans.length ? spans.at(-1)!.to - spans[0].from : 0))
  for (const { from, to } of rowPlaces(stepsOf(widths), rows, uneven, wave, phases).map((row) => ({ from: top + row.from * height, to: top + row.to * height }))) {
    const pad = Math.min(gap / 2, (to - from) * 0.2)
    const [high, low] = [from + pad, to - pad]
    const lineAt = (py: number) => clamp(Math.floor((py - top) / k), 0, lines.length - 1)
    const own = lines.slice(lineAt(from), Math.max(lineAt(from) + 1, lineAt(to - 0.01) + 1))
    const parts = partsOf(own)
    // Where the subject branches or breaks up, letters between two sides would stand beside it: that row stays the photo.
    if (agreement(own, parts) < 0.72) {
      bare.push(`M0 ${fmt(from)}H${canvas.width}V${fmt(to)}H0Z`)
      continue
    }
    parts.forEach((part) => {
      const edges = smoothEdges(part)
      const width = edges.reduce((sum, { from: left, to: right }) => sum + right - left, 0) / edges.length
      // Too thin for a character: that part stays as it is.
      if (width < box.w * scale * 0.07 || width < (low - high) * 0.22) {
        const [left, right] = [Math.min(...part.map((span) => span.from)), Math.max(...part.map((span) => span.to))]
        bare.push(`M${fmt(left)} ${fmt(from)}H${fmt(right)}V${fmt(to)}H${fmt(left)}Z`)
        return
      }
      const room = Math.max(1, Math.round(width / ((low - high) * 0.95)))
      const row = chars.length === 0 ? [] : whole ? words[taken++ % words.length] : Array.from({ length: Math.min(room, chars.length) }, () => chars[cursor++ % chars.length])
      // A letter is as wide as it is by itself, so an I beside an M stays narrow; Han characters are all alike.
      const weights = row.map((char) => (whole ? 0.35 + (font.outline(char)!.bbox.x2 - font.outline(char)!.bbox.x1) / font.unitsPerEm : 1))
      const sum = weights.reduce((total, weight) => total + weight, 0)
      let before = 0
      row.forEach((char, index) => {
        const [left, right] = [before / sum, (before + weights[index]) / sum]
        before += weights[index]
        const inset = Math.min(gap / 2 / Math.max(1, width), (right - left) * 0.2)
        const [a, b] = [left + (index ? inset : 0), right - (index < row.length - 1 ? inset : 0)]
        paths.push(
          bend(font.outline(char)!, frameOf(font.outline(char)!.bbox, font.unitsPerEm, !whole || row.length === 1), (u, v) => {
            const py = high + v * (low - high)
            const line = clamp(((py - from) / (to - from)) * edges.length - 0.5, 0, edges.length - 1)
            const [over, under] = [edges[Math.floor(line)], edges[Math.ceil(line)]]
            const t = line - Math.floor(line)
            const [l, r] = [over.from + (under.from - over.from) * t, over.to + (under.to - over.to) * t]
            return [l + (a + (b - a) * u) * (r - l), py]
          }),
        )
      })
    })
  }
  const d = paths.join('')
  const cut = `<g transform="translate(${fmt(x)} ${fmt(y)}) scale(${fmt(scale, 5)})"><use href="#is-cut" /></g>`
  // The letters are a little smoother than the outline: where they stand past it they take a colour of the subject.
  const under = photo ? (subjectColours(subject).at(1) ?? palette.ink) : palette.ink
  const svg = page(
    request,
    `${cutDefs(subject)}<clipPath id="sh-letters"><path d="${d}" /></clipPath><clipPath id="sh-bare"><path d="${bare.join('') || 'M0 0'}" /></clipPath>`,
    `<g clip-path="url(#sh-letters)"><path transform="translate(${fmt(x)} ${fmt(y)}) scale(${fmt(scale, 5)})" d="${subject.path}" fill-rule="evenodd" fill="${under}" stroke="${under}" stroke-width="${fmt((Math.min(canvas.width, canvas.height) * 0.02) / scale)}" stroke-linejoin="round" />${photo ? cut : ''}</g>${bare.length ? `<g clip-path="url(#sh-bare)">${cut}</g>` : ''}`,
    'Photo glyph: shape',
  )
  const occupancy = createOccupancy(canvas.width, canvas.height)
  stampSubject(occupancy, subject, { x, y, s: scale })
  return { svg, width: canvas.width, height: canvas.height, occupancy, stats: { glyphCount: paths.length, cols: 0, rows, photoColours: photo ? 1 : 0, ...photoStats(subject, svg) } }
}

/** The parts a row of characters is set in: those that go on through most of the row, each with its sides on every line. */
function partsOf(lines: Span[][]): Span[][] {
  // Every line has a say in how many there are; the row takes the number most of them agree on.
  const counts = new Map<number, number>()
  for (const line of lines) if (line.length) counts.set(line.length, (counts.get(line.length) ?? 0) + 1)
  const most = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0]
  if (!most) return []
  const model = lines.find((line) => line.length === most)!
  return model.map((_, part) => {
    let last = model[part]
    return lines.map((line) => {
      if (line.length === most) last = line[part]
      else if (most === 1 && line.length) last = { from: line[0].from, to: line.at(-1)!.to }
      return last
    })
  })
}

/** How much the parts of a row and the subject on its lines are the same place, 0..1. */
export function agreement(lines: Span[][], parts: Span[][]) {
  let [both, either] = [0, 0]
  lines.forEach((line, i) => {
    const set = parts.map((part) => part[i])
    const met = line.reduce((sum, a) => sum + set.reduce((all, b) => all + Math.max(0, Math.min(a.to, b.to) - Math.max(a.from, b.from)), 0), 0)
    both += met
    either += [...line, ...set].reduce((sum, { from, to }) => sum + to - from, 0) - met
  })
  return either > 0 ? both / either : 1
}

/** The sides without their small teeth, which would fray the letters. */
function smoothEdges(part: Span[]): Span[] {
  const reach = Math.max(1, Math.round(part.length * 0.06))
  return part.map((_, line) => {
    const near = part.slice(Math.max(0, line - reach), line + reach + 1)
    return { from: near.reduce((sum, span) => sum + span.from, 0) / near.length, to: near.reduce((sum, span) => sum + span.to, 0) / near.length }
  })
}

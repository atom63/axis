import type { ParameterDefinition } from '../../engine/parameterSchema'
import { cutDefs, fmt, num, page, photoStats, subjectBox } from '../image-stretch/art'
import type { ResolvedSubject } from '../mask'
import { createOccupancy, stampRect } from '../occupancy'
import { toolRng } from '../seed'
import { mix, subjectColours } from '../sign-wall/colours'
import type { ToolLoop, ToolOutput, ToolPreset, ToolRunRequest } from '../types'
import { clamp, FORM } from './form'
import { distinct } from './grounds'

/* The subject cut through like a sausage: thick slabs that come apart, each with the inside of the cut to see. */

const form = 'slabs'
const CORES = ['rings', 'flat', 'photo'] as const

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'slabs.open', form, kind: 'range', label: '拉开 Open', hint: '0 是完整的主体，1 是一片片拉开。', min: 0, max: 1, step: 0.01, defaultValue: 1 },
  { id: 'slabs.count', form, kind: 'range', label: '几片 Slabs', hint: '主体切成几片。', min: 2, max: 14, step: 1, defaultValue: 6 },
  { id: 'slabs.tilt', form, kind: 'range', label: '俯视 Tilt', hint: '从多高的地方往下看，越高切面露得越多。', min: 0.08, max: 0.5, step: 0.01, defaultValue: 0.26 },
  { id: 'slabs.slide', form, kind: 'range', label: '错开 Slide', hint: '每片往旁边错开多少。', min: 0, max: 1, step: 0.05, defaultValue: 0.35 },
  { id: 'slabs.core', form, kind: 'select', label: '切面 Inside', hint: '切面画成一圈圈的芯、一块纯色，或者主体自己的颜色。', options: [...CORES], optionLabels: { rings: '年轮 Rings', flat: '纯色 Flat', photo: '主体色 Own colours' }, defaultValue: 'rings' },
]

export const LOOP: ToolLoop = { parameterId: 'slabs.open', to: 0 }

export const PRESETS: ToolPreset[] = [
  { id: 'slabs-pepper', label: '切开 · 红椒', inputs: { subject: 'sample:red-pepper' }, parameters: { [FORM]: form, 'slabs.core': 'flat', 'palette.preset': 'signal-blue' } },
  { id: 'slabs-robot', label: '切开 · 机器人', inputs: { subject: 'sample:tin-robot' }, parameters: { [FORM]: form, 'slabs.count': 6, 'slabs.core': 'flat', 'palette.preset': 'ref-lemon-black' } },
]

export interface Run {
  /** Middle and half width across the cut, photo px. */
  at: number
  half: number
}

/** Where the subject is met on a line through it, photo px: one run for each part of it. Slivers are left out. */
export function runsAt(subject: ResolvedSubject, upright: boolean, along: number): Run[] {
  const { mask, scale } = subject
  const line = clamp(Math.floor(along / scale), 0, (upright ? mask.height : mask.width) - 1)
  const length = upright ? mask.width : mask.height
  const solid = (i: number) => i < length && mask.alpha[upright ? line * mask.width + i : i * mask.width + line] >= 0.5
  const runs: Run[] = []
  for (let i = 0; i < length; i += 1) {
    if (!solid(i)) continue
    const from = i
    while (solid(i)) i += 1
    if (i - from >= 3) runs.push({ at: ((from + i) / 2) * scale, half: ((i - from) / 2) * scale })
  }
  return runs
}

export function draw(request: ToolRunRequest, subject: ResolvedSubject): ToolOutput {
  const { canvas, parameters, palette } = request
  const { content } = canvas
  const box = subjectBox(subject)
  // It comes apart along the longer side of the page, so it fills the page as it does.
  const upright = canvas.height >= canvas.width
  const size = upright ? { along: box.h, across: box.w, from: box.y, side: box.x } : { along: box.w, across: box.h, from: box.x, side: box.y }
  const sheet = upright ? { along: content.h, across: content.w, from: content.y, side: content.x } : { along: content.w, across: content.h, from: content.x, side: content.y }
  const count = Math.round(clamp(num(parameters['slabs.count'], 6), 2, 14))
  const open = clamp(num(parameters['slabs.open'], 1), 0, 1)
  const tilt = clamp(num(parameters['slabs.tilt'], 0.26), 0, 0.5)
  const slide = clamp(num(parameters['slabs.slide'], 0.35), 0, 1)
  const core = CORES.find((name) => name === parameters['slabs.core']) ?? 'rings'

  // Room for the slabs to slide is kept beside the subject; what is left over along the page is the gaps.
  const scale = Math.min((sheet.across / size.across) * (1 - slide * 0.16), (sheet.along * 0.7) / size.along)
  const gap = Math.min((sheet.along - size.along * scale) / (count - 1), size.across * scale * 0.42) * open
  const rng = toolRng(request.seed, request.seedBlend, (seed) => seed * 7001 + 17)
  const cuts = [0, ...Array.from({ length: count - 1 }, (_, i) => (i + 1 + rng.float(-0.28, 0.28)) / count), 1]
  const moves = Array.from({ length: count }, (_, i) => ({ side: (i % 2 ? 1 : -1) * rng.float(0.35, 1) * slide * size.across * scale * 0.13 * open, turn: rng.float(-1, 1) * slide * 7 * open }))
  const total = size.along * scale + gap * (count - 1)
  const start = sheet.from + (sheet.along - total) / 2
  const side = sheet.side + sheet.across / 2 - (size.side + size.across / 2) * scale

  const own = subjectColours(subject)
  const rind = own[Math.floor(own.length / 2)] ?? palette.ink
  // Pale first, so the cut stands off the skin; then whatever of the palette is another colour.
  const pale = mix(palette.accent, '#ffffff', 0.78)
  const kinds = core === 'photo' ? distinct(own.toReversed(), 40) : distinct([pale, palette.accent, palette.secondary, palette.ink], 90)
  const rings = core === 'flat' ? [palette.accent] : Array.from({ length: 5 }, (_, ring) => kinds[ring % kinds.length] ?? rind)
  const ellipse = (along: number, run: Run, share: number) => {
    const [a, b] = [run.half * share, depthOf(run) * share]
    return upright ? `<ellipse cx="${fmt(run.at)}" cy="${fmt(along)}" rx="${fmt(a)}" ry="${fmt(b)}"` : `<ellipse cx="${fmt(along)}" cy="${fmt(run.at)}" rx="${fmt(b)}" ry="${fmt(a)}"`
  }
  // A closed subject has no cut to see; the faces open with the first of the way.
  const opened = Math.min(1, open * 5)
  const depthOf = (run: Run) => Math.min(run.half * tilt, (size.along / count) * 0.48) * opened
  const half = (along: number, run: Run) => {
    const [a, b] = [run.half, depthOf(run)]
    return upright ? `M${fmt(run.at - a)} ${fmt(along)}a${fmt(a)} ${fmt(b)} 0 0 0 ${fmt(a * 2)} 0Z` : `M${fmt(along)} ${fmt(run.at - a)}a${fmt(b)} ${fmt(a)} 0 0 1 0 ${fmt(a * 2)}Z`
  }

  const defs: string[] = []
  const drawn: string[] = []
  const occupancy = createOccupancy(canvas.width, canvas.height)
  const far = size.side - size.across
  // From the last to the first: each slab stands in front of the face of the one after it.
  for (let i = count - 1; i >= 0; i -= 1) {
    const [low, high] = [size.from + cuts[i] * size.along, size.from + cuts[i + 1] * size.along]
    const last = i === count - 1
    const bottom = last ? [] : runsAt(subject, upright, high)
    const top = i === 0 ? [] : runsAt(subject, upright, low)
    const shift = gap * i
    const [dx, dy] = upright ? [side + moves[i].side, start + shift - size.from * scale] : [start + shift - size.from * scale, side + moves[i].side]
    const turn = moves[i].turn ? `rotate(${fmt(moves[i].turn)} ${upright ? `${fmt(size.side + size.across / 2)} ${fmt((low + high) / 2)}` : `${fmt((low + high) / 2)} ${fmt(size.side + size.across / 2)}`})` : ''
    // Past the last cut, so a closed subject shows no seam however small the page is shown.
    const thick = high - low + (last ? size.along : (1 + (Math.min(canvas.width, canvas.height) / 300) * (1 - opened)) / scale)
    const from = i === 0 ? low - size.along : low
    const rect = upright ? `M${fmt(far)} ${fmt(from)}h${fmt(size.across * 3)}V${fmt(low + thick)}h${fmt(-size.across * 3)}Z` : `M${fmt(from)} ${fmt(far)}V${fmt(far + size.across * 3)}H${fmt(low + thick)}V${fmt(far)}Z`
    defs.push(`<clipPath id="sb-${i}"><path d="${rect}" /></clipPath>`)
    let body = `<g clip-path="url(#sb-${i})"><use href="#is-cut" /></g>`
    if (opened > 0) {
      // The round front of the cut: the photo goes on there, over the last line of the slab, which fills where the subject has drawn back.
      bottom.forEach((run, r) => {
        const b = depthOf(run)
        const lap = 2 / scale
        const [x, y, w, h] = upright ? [run.at - run.half, high - lap, run.half * 2, b + lap * 2] : [high - lap, run.at - run.half, b + lap * 2, run.half * 2]
        defs.push(`<clipPath id="sb-${i}-${r}"><path d="${half(high, run)}" /><rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(upright ? w : lap * 1.5)}" height="${fmt(upright ? lap * 1.5 : h)}" /></clipPath>`)
        const view = upright ? `${fmt(x)} ${fmt(high - lap)} ${fmt(w)} 0.5` : `${fmt(high - lap)} ${fmt(y)} 0.5 ${fmt(h)}`
        body += `<g clip-path="url(#sb-${i}-${r})"><svg x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" viewBox="${view}" preserveAspectRatio="none"><use href="#is-cut" /></svg><use href="#is-cut" /></g>`
      })
      for (const run of top) {
        body += `${ellipse(low, run, 1)} fill="${rind}" />`
        rings.forEach((fill, ring) => (body += `${ellipse(low, run, core === 'flat' ? 0.93 : 0.92 - ring * 0.19)} fill="${fill}" />`))
      }
    }
    drawn.push(`<g transform="translate(${fmt(dx)} ${fmt(dy)}) scale(${fmt(scale, 5)}) ${turn}">${body}</g>`)
    for (const run of runsAt(subject, upright, (low + high) / 2)) {
      const [x, y, w, h] = [run.at - run.half, low, run.half * 2, high - low]
      if (upright) stampRect(occupancy, dx + x * scale, dy + y * scale, w * scale, h * scale)
      else stampRect(occupancy, dx + y * scale, dy + x * scale, h * scale, w * scale)
    }
  }
  const svg = page(request, cutDefs(subject) + defs.join(''), drawn.join('\n'), 'Slice shift: slabs')
  return { svg, width: canvas.width, height: canvas.height, occupancy, stats: { slices: count, moved: open > 0 ? count - 1 : 0, maxOffset: Number(gap.toFixed(1)), ...photoStats(subject, svg) } }
}

import type { ParameterDefinition } from '../../engine/parameterSchema'
import { cutDefs, fmt, num, page, photoStats, subjectBox } from '../image-stretch/art'
import type { ResolvedSubject } from '../mask'
import { createOccupancy, stampRect } from '../occupancy'
import { subjectColours } from '../sign-wall/colours'
import type { ToolLoop, ToolOutput, ToolPreset, ToolRunRequest } from '../types'
import { distanceTo } from './field'
import { soften } from '../soften'
import { distinct, vivid } from '../photo-slice/grounds'
import { above, clamp, FORM } from './form'

/* The subject's outline goes out from it in bands of flat colour, wider and wider, to every side of the page. */

const form = 'echo'
const COLOURS = ['photo', 'palette', 'both'] as const

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'echo.flow', form, kind: 'range', label: '往外流 Flow', hint: '色带从主体往外推，走完一轮正好接上。', min: 0, max: 1, step: 0.01, defaultValue: 0 },
  { id: 'echo.size', form, kind: 'range', label: '主体大小 Size', hint: '主体占画面多大。', min: 0.2, max: 1, step: 0.01, defaultValue: 0.6 },
  { id: 'echo.width', form, kind: 'range', label: '带宽 Width', hint: '贴着主体的第一条色带有多宽。', min: 0.01, max: 0.12, step: 0.005, defaultValue: 0.035 },
  { id: 'echo.grow', form, kind: 'range', label: '越外越宽 Grow', hint: '色带往外走时变宽多少。0 是一样宽。', min: 0, max: 1, step: 0.05, defaultValue: 0.35 },
  { id: 'echo.drift', form, kind: 'range', label: '往下沉 Drift', hint: '外面的色带往一边挪，像往里看一条隧道。', min: -1, max: 1, step: 0.05, defaultValue: 0 },
  { id: 'echo.colours', form, kind: 'select', label: '色带颜色 Bands', hint: '颜色取自照片里的主体、配色，或者两边都要。', options: [...COLOURS], optionLabels: { photo: '照片色 Photo', palette: '配色 Palette', both: '都要 Both' }, defaultValue: 'both' },
]

export const LOOP: ToolLoop = { parameterId: 'echo.flow', to: 1, keys: [[0, 0], [1, 1]], ease: 'linear' }

export const PRESETS: ToolPreset[] = [
  { id: 'echo-monstera', label: '回声 · 龟背竹', inputs: { subject: 'sample:monstera' }, parameters: { [FORM]: form, 'palette.preset': 'ref-rose-cream' } },
  { id: 'echo-camera', label: '回声 · 相机', inputs: { subject: 'sample:camera' }, parameters: { [FORM]: form, 'echo.drift': 0.5, 'palette.preset': 'ref-orange-black' } },
]

/** How far out, in widths of the first band, the edge of the band `at` stands. */
export const edgeOf = (at: number, grow: number) => at + (grow * at * at) / 12

/**
 * How far out a band has gone when it reaches each cell, where every band is moved down by `slope` of the way it has gone.
 * Below 1 either way the bands stay inside each other.
 */
export function drifted(out: ArrayLike<number>, cols: number, rows: number, slope: number): Float32Array {
  if (slope === 0) return Float32Array.from(out)
  // Past the grid the way there counts on top.
  const from = (c: number, r: number) => {
    const met = clamp(r, 0, rows - 1)
    const [over, under] = [Math.floor(met), Math.ceil(met)]
    const [a, b] = [out[over * cols + c], out[under * cols + c]]
    return a + (b - a) * (met - over) + Math.abs(r - met)
  }
  return Float32Array.from(out, (d, i) => {
    const [c, r] = [i % cols, Math.floor(i / cols)]
    let [low, high] = [0, d / (1 - Math.abs(slope)) + 1]
    for (let step = 0; step < 16; step += 1) {
      const mid = (low + high) / 2
      if (from(c, r - slope * mid) <= mid) high = mid
      else low = mid
    }
    return high
  })
}

export function draw(request: ToolRunRequest, subject: ResolvedSubject): ToolOutput {
  const { canvas, parameters, palette } = request
  const { width: W, height: H } = canvas
  const short = Math.min(W, H)
  const box = subjectBox(subject)
  const size = clamp(num(parameters['echo.size'], 0.6), 0.1, 1)
  const scale = Math.min((W * size) / box.w, (H * size) / box.h)
  const [x, y] = [W / 2 - (box.x + box.w / 2) * scale, H / 2 - (box.y + box.h / 2) * scale]
  const width = clamp(num(parameters['echo.width'], 0.035), 0.01, 0.2) * short
  const grow = clamp(num(parameters['echo.grow'], 0.35), 0, 1)
  const drift = clamp(num(parameters['echo.drift'], 0), -1, 1)
  const source = COLOURS.find((name) => name === parameters['echo.colours']) ?? 'both'
  const own = source === 'palette' ? [] : subjectColours(subject)
  const named = source === 'photo' ? [] : [palette.background, palette.accent, palette.secondary, palette.ink]
  // Beside a palette only the strong colours of the subject count: greys next to it look like dirt.
  const mixed = distinct([...named, ...own.toReversed().filter((colour) => source === 'photo' || vivid(colour))], 60)
  const colours = mixed.length > 1 ? mixed.slice(0, 6) : [palette.background, palette.ink]

  // A little room round the page, so an outline that leaves it is closed outside.
  const cell = short / 260
  const pad = 10
  const cols = Math.ceil(W / cell) + pad * 2
  const rows = Math.ceil(H / cell) + pad * 2
  const k = subject.scale * scale
  const inside = new Float32Array(cols * rows)
  let found = false
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const mx = ((c - pad) * cell - x) / k
      const my = ((r - pad) * cell - y) / k
      const i = r * cols + c
      inside[i] = subject.coverage(mx, my, mx + cell / k, my + cell / k)
      found ||= inside[i] >= 0.5
    }
  }
  const flow = clamp(num(parameters['echo.flow'], 0), 0, 1) * colours.length
  const bands: string[] = []
  // A photo with nothing cut out of it has no outline to go out from.
  if (found) {
    const out = drifted(distanceTo((i) => inside[i] >= 0.5, cols, rows), cols, rows, drift * 0.65)
    let far = 0
    for (const d of out) far = Math.max(far, d)
    // Less than 1 near the subject, 0 at the farthest corner: what the tracer takes.
    const field = soften(Float32Array.from(out, (d) => 1 - d / (far + 1)), cols, rows, 2)
    for (let band = -Math.floor(flow) - 1; ; band += 1) {
      // The band's outer edge. One that has not come out of the subject yet is not there.
      const edge = edgeOf(band + 1 + flow, grow) * width
      if (edge <= 0) continue
      const colour = colours[((band % colours.length) + colours.length) % colours.length]
      const level = 1 - edge / cell / (far + 1)
      if (level <= 0.002) {
        bands.push(`<rect width="${W}" height="${H}" fill="${colour}" />`)
        break
      }
      bands.push(`<path transform="translate(${fmt(-pad * cell)} ${fmt(-pad * cell)})" d="${above(field, cols, rows, level, cell)}" fill-rule="evenodd" fill="${colour}" />`)
    }
  }
  const svg = page(request, cutDefs(subject), `${bands.toReversed().join('\n')}\n<g transform="translate(${fmt(x)} ${fmt(y)}) scale(${fmt(scale, 5)})"><use href="#is-cut" /></g>`, 'Contour: echo')
  const occupancy = createOccupancy(W, H)
  stampRect(occupancy, 0, 0, W, H)
  return { svg, width: W, height: H, occupancy, stats: { levels: bands.length, loops: bands.length, labels: 0, ...photoStats(subject, svg) } }
}

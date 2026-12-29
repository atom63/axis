import type { ParameterDefinition } from '../../engine/parameterSchema'
import type { GlyphFont } from '../glyph-fill/font'
import { cutDefs, fmt, num, page, photoStats, subjectBox } from '../image-stretch/art'
import type { ResolvedSubject } from '../mask'
import { createOccupancy, stampRect } from '../occupancy'
import { contrast, mix } from '../sign-wall/colours'
import type { ToolLoop, ToolOutput, ToolPreset, ToolRunRequest } from '../types'
import { bend, clamp, FORM } from './bend'

/* Bands of type wound round the subject: they pass in front of it, go out past the page and come back behind. */

const form = 'wrap'

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'wrap.turn', form, kind: 'range', label: '转动 Turn', hint: '字带绕着主体转，走完一轮正好接上。', min: 0, max: 1, step: 0.01, defaultValue: 0 },
  { id: 'wrap.bands', form, kind: 'range', label: '几圈 Bands', hint: '从上到下绕几圈。', min: 1, max: 9, step: 1, defaultValue: 4 },
  { id: 'wrap.height', form, kind: 'range', label: '带高 Height', hint: '字带占它那一格的多少。', min: 0.2, max: 1, step: 0.05, defaultValue: 0.55 },
  { id: 'wrap.lean', form, kind: 'range', label: '倾斜 Lean', hint: '整圈往一边歪多少。', min: -30, max: 30, step: 1, defaultValue: -10 },
  { id: 'wrap.solid', form, kind: 'select', label: '带子 Band', hint: '字印在色带上，或者只有字。', options: ['band', 'type'], optionLabels: { band: '色带 Band', type: '只有字 Type only' }, defaultValue: 'band' },
]

export const LOOP: ToolLoop = { parameterId: 'wrap.turn', to: 1, keys: [[0, 0], [1, 1]], ease: 'linear' }

export const PRESETS: ToolPreset[] = [
  { id: 'wrap-soda', label: '缠绕 · 汽水', inputs: { subject: 'sample:soda-can', fill: 'ICE COLD' }, parameters: { [FORM]: form, 'palette.preset': 'ref-royal-white' } },
  { id: 'wrap-dancer', label: '缠绕 · 舞者', inputs: { subject: 'sample:dancer', fill: '再跳一遍' }, parameters: { [FORM]: form, 'wrap.solid': 'type', 'wrap.bands': 5, 'palette.preset': 'ref-rose-cream' } },
]

export function draw(request: ToolRunRequest, subject: ResolvedSubject, font: GlyphFont): ToolOutput {
  const { canvas, parameters, palette, inputs } = request
  const { width: W, height: H, content } = canvas
  const box = subjectBox(subject)
  const scale = Math.min((content.w * 0.86) / box.w, (content.h * 0.98) / box.h)
  const [x, y] = [W / 2 - (box.x + box.w / 2) * scale, H / 2 - (box.y + box.h / 2) * scale]
  const bands = Math.round(clamp(num(parameters['wrap.bands'], 4), 1, 12))
  const lean = clamp(num(parameters['wrap.lean'], -10), -45, 45)
  const turn = clamp(num(parameters['wrap.turn'], 0), 0, 1) % 1
  const solid = parameters['wrap.solid'] !== 'type'
  // Something low is wound as high as something tall, or its bands are too thin to read.
  const slot = Math.max(box.h * scale * 0.94, content.h * 0.72) / bands
  const tall = slot * clamp(num(parameters['wrap.height'], 0.55), 0.1, 1)
  const rx = W * 0.48
  const ry = rx * 0.2
  const [on, off] = contrast(palette.ink, palette.background) >= 2 ? [palette.ink, palette.background] : [palette.accent, palette.background]
  const accent = palette.accent !== palette.ink && contrast(palette.accent, palette.background) > 1.6 ? palette.accent : (palette.secondary ?? palette.ink)

  const text = Array.from(inputs.fill ?? '')
  const letters = tall * (solid ? 0.66 : 0.92)
  const k = letters / (font.unitsPerEm * 0.74)
  const wide = (char: string) => {
    const outline = font.outline(char)
    return outline ? (outline.bbox.x2 - outline.bbox.x1) * k + letters * 0.09 : letters * 0.4
  }
  // The words go round a whole number of times, so the ring has no seam.
  const unit = [...text, ...(text.at(-1) === ' ' ? [] : [' '])]
  const length = unit.reduce((sum, char) => sum + wide(char), 0)
  const around = Math.PI * 2 * rx * 0.92
  const times = Math.max(1, Math.round(around / Math.max(1, length)))
  const sweep = (Math.PI * 2) / (length * times)

  const back: string[] = []
  const front: string[] = []
  let glyphs = 0
  for (let band = 0; band < bands; band += 1) {
    const middle = H / 2 + (band - (bands - 1) / 2) * slot
    const way = band % 2 ? -1 : 1
    const start = band * 1.7 + (way * turn * Math.PI * 2) / times
    const [ground, ink] = solid ? (band % 2 ? [accent, contrast(off, accent) > contrast(on, accent) ? off : on] : [on, off]) : [on, on]
    const dim = (colour: string) => mix(colour, solid ? '#000000' : palette.background, solid ? 0.3 : 0.45)
    const point = (angle: number, down: number): [number, number] => [W / 2 + Math.sin(angle) * rx, middle + Math.cos(angle) * ry + down]
    const half = (near: boolean) => {
      const [bow, over, under] = [near ? 0 : 1, middle - tall / 2, middle + tall / 2]
      return `<path d="M${fmt(W / 2 - rx)} ${fmt(over)}A${fmt(rx)} ${fmt(ry)} 0 0 ${bow} ${fmt(W / 2 + rx)} ${fmt(over)}V${fmt(under)}A${fmt(rx)} ${fmt(ry)} 0 0 ${1 - bow} ${fmt(W / 2 - rx)} ${fmt(under)}Z" fill="${near ? ground : dim(ground)}" />`
    }
    const near: string[] = []
    const far: string[] = []
    let along = 0
    for (let i = 0; i < times * unit.length; i += 1) {
      const char = unit[i % unit.length]
      const width = wide(char)
      const outline = font.outline(char)
      const from = along * sweep + start
      along += width
      if (!outline) continue
      const ink1 = (outline.bbox.x2 - outline.bbox.x1) * k * sweep
      const centre = Math.cos(from + ink1 / 2)
      const [high, low] = [(outline.bbox.y1 / font.unitsPerEm) * font.unitsPerEm * k + letters / 2, outline.bbox.y2 * k + letters / 2]
      // On the edge a character is a line; it stays with the side its middle is on.
      const d = bend(outline, outline.bbox, (u, v) => {
        const angle = from + ink1 * u
        const met = Math.cos(angle) * centre < 0 ? (Math.sin(angle) > 0 ? Math.PI / 2 : -Math.PI / 2) : angle
        return point(met, high + (low - high) * v)
      })
      glyphs += 1
      ;(centre >= 0 ? near : far).push(d)
    }
    back.push(`${solid ? half(false) : ''}<path d="${far.join('')}" fill="${dim(ink)}" />`)
    front.push(`${solid ? half(true) : ''}<path d="${near.join('')}" fill="${ink}" />`)
  }
  const spin = `transform="rotate(${fmt(lean)} ${fmt(W / 2)} ${fmt(H / 2)})"`
  const short = Math.min(W, H)
  const shade = `<filter id="wr-lift" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="${fmt(short * 0.008)}" stdDeviation="${fmt(short * 0.009)}" flood-color="#000" flood-opacity="0.35" /></filter>`
  const svg = page(
    request,
    cutDefs(subject) + (solid ? shade : ''),
    `<g ${spin}>${back.join('')}</g>\n<g transform="translate(${fmt(x)} ${fmt(y)}) scale(${fmt(scale, 5)})"><use href="#is-cut" /></g>\n<g ${spin}>${solid ? front.toReversed().map((item) => `<g filter="url(#wr-lift)">${item}</g>`).join('') : front.join('')}</g>`,
    'Photo glyph: wrap',
  )
  const occupancy = createOccupancy(W, H)
  stampRect(occupancy, 0, content.y, W, content.h)
  return { svg, width: W, height: H, occupancy, stats: { glyphCount: glyphs, cols: 0, rows: bands, photoColours: 0, ...photoStats(subject, svg) } }
}

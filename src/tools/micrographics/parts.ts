import type { ParameterDefinition } from '../../engine/parameterSchema'
import { createRng } from '../../engine/rng'
import { betweenSeeds, type Drawn } from '../seedSwap'
import type { ToolLoop, ToolPreset } from '../types'
import { fill, fmt, FORM, line, num, pad, percent, rect, spanAt, subjectBox, type Scene } from './scene'

/* The subject cut into slabs and lifted apart, like the drawing of a machine, with each slab measured where it was cut. */

const form = 'parts'
const COUNTED = ['零', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十']

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'parts.apart', form, kind: 'range', label: '拆开 Apart', hint: '0 是完整的主体，1 拆到撑满画面。', min: 0, max: 1, step: 0.01, defaultValue: 1 },
  { id: 'parts.count', form, kind: 'range', label: '拆成几段 Parts', hint: '主体从上到下切成几段。', min: 2, max: 10, step: 1, defaultValue: 6 },
  { id: 'parts.shift', form, kind: 'range', label: '左右错开 Shift', hint: '每一段往左右错开多少。', min: 0, max: 1, step: 0.01, defaultValue: 0.5 },
  { id: 'parts.size', form, kind: 'range', label: '主体大小 Size', hint: '主体有多大。越大，每段之间的空越小。', min: 0.5, max: 1.15, step: 0.01, defaultValue: 1 },
]

export const LOOP: ToolLoop = { parameterId: 'parts.apart', to: 0 }

export const PRESETS: ToolPreset[] = [
  { id: 'parts-moka', label: '拆开 · 摩卡壶', inputs: { subject: 'sample:moka-pot' }, parameters: { [FORM]: form, 'palette.preset': 'studio-white' } },
  { id: 'parts-pineapple', label: '拆开 · 菠萝', inputs: { subject: 'sample:pineapple' }, parameters: { [FORM]: form, 'parts.count': 7, 'palette.preset': 'ref-forest-lemon' } },
]

export function draw(scene: Scene): Drawn {
  const { request, subject, names, kits, area, room, facts } = scene
  const { parameters, palette } = request
  const { small, big } = kits
  const apart = Math.min(1, Math.max(0, num(parameters['parts.apart'], 1)))
  const count = Math.round(num(parameters['parts.count'], 6))
  const shift = num(parameters['parts.shift'], 0.5)
  const size = num(parameters['parts.size'], 1)
  const box = subjectBox(subject)
  const { mask, pixels, scale: grain } = subject

  const { x: X, y: Y, w: W, h: H } = room
  const k = Math.min(W / 1408, H / 1000)
  const name = names.shown ? names.title : ''
  const letters = big.ink(name, 0, 0, 1000)
  // A short name is set taller, so it still reaches from margin to margin.
  const title = fill(big, name, { x: X, y: Y, w: W, h: Math.min(Math.max(W * 0.13, Math.min(W * 0.2, (W * letters.h) / Math.max(1, letters.w * 2))), H * 0.16) })
  const lift = title.box.y - Y
  const ruleAt = name ? Y + title.box.h + 26 * k : Y + 2.5 * k
  const top = ruleAt + 74 * k
  const slot = (Y + H - top) / count

  /** What was measured on each slab. */
  const slabs = Array.from({ length: count }, (_, i) => {
    const [from, high] = [box.y + (box.h * i) / count, box.h / count]
    let [low, wide, solid, all] = [Infinity, 0, 0, 0]
    const sum = [0, 0, 0]
    for (let my = Math.floor(from / grain); my < Math.min(mask.height, (from + high) / grain); my += 1) {
      for (let mx = Math.floor(box.x / grain); mx < Math.min(mask.width, (box.x + box.w) / grain); mx += 1) {
        all += 1
        if (mask.alpha[my * mask.width + mx] < 0.5) continue
        solid += 1
        low = Math.min(low, mx * grain)
        wide = Math.max(wide, (mx + 1) * grain)
        const p = (Math.min(pixels.height - 1, Math.floor(my * grain)) * pixels.width + Math.min(pixels.width - 1, Math.floor(mx * grain))) * 4
        for (let channel = 0; channel < 3; channel += 1) sum[channel] += pixels.data[p + channel]
      }
    }
    const hex = `#${sum.map((channel) => Math.round(channel / Math.max(1, solid)).toString(16).padStart(2, '0')).join('')}`
    return { from, high, left: solid ? low : box.x, right: solid ? wide : box.x, fill: solid / Math.max(1, all), hex }
  })

  const plan = (own: number): Drawn => {
    const rng = createRng(own * 7919 + 63)
    const side = rng.next() < 0.5 ? 1 : -1
    // Neighbours go opposite ways, each as far as its own draw says.
    const ways = slabs.map((_, i) => (i % 2 ? 1 : -1) * side * (0.45 + 0.55 * rng.next()))
    const [near, far] = [112 * k, 212 * k]
    const lane = W - near - far
    const s = Math.min((lane * 0.86) / box.w, ((Y + H - top) * 0.6) / box.h) * size
    const cx = X + near + lane / 2
    const reach = Math.max(0, Math.min(W * 0.22 * shift, (lane - box.w * s) / 2)) * apart
    const high = (box.h * s) / count
    const middle = top + (Y + H - top) / 2
    let [g, links, marks, photo, defs] = ['', '', '', '', '']
    const placed = slabs.map((slab, i) => {
      // Shut: one slab on the next. Open: each in the middle of its own row.
      const shut = middle + (i - (count - 1) / 2) * high
      const y = shut + (top + (i + 0.5) * slot - shut) * apart - high / 2
      return { ...slab, y, x: cx - (box.x + box.w / 2) * s + ways[i] * reach }
    })
    placed.forEach((slab, i) => {
      const id = `mg-slab-${i}`
      // Half a photo pixel of overlap, so a shut subject shows no seams.
      defs += `<clipPath id="${id}"><rect x="${fmt(box.x)}" y="${fmt(slab.from)}" width="${fmt(box.w)}" height="${fmt(slab.high + (i < count - 1 ? 0.5 : 0))}" /></clipPath>`
      photo += `<g transform="translate(${fmt(slab.x)} ${fmt(slab.y - slab.from * s)}) scale(${fmt(s, 5)})"><g clip-path="url(#${id})"><use href="#mg-cut" /></g></g>`
      const next = placed[i + 1]
      const edge = next && spanAt(subject, next.from - 1)
      if (edge && next.y - slab.y - high > 2 * k) for (const x of edge) links += `M${fmt(slab.x + x * s)} ${fmt(slab.y + high)}L${fmt(next.x + x * s)} ${fmt(next.y)}`
      // The numbers stand still in their rows; the lines follow the slabs.
      const row = top + (i + 0.5) * slot
      const at = slab.y + high / 2
      const [left, right] = [slab.x + slab.left * s - 14 * k, slab.x + slab.right * s + 14 * k]
      const t = Math.min(k, slot / 112)
      g += `<path d="M${fmt(X + 84 * k)} ${fmt(row)}H${fmt(X + near)}L${fmt(Math.max(X + near, left - 40 * k))} ${fmt(at)}H${fmt(left)}M${fmt(X + W - far + 20 * k)} ${fmt(row)}H${fmt(X + W - far)}L${fmt(Math.min(X + W - far, right + 40 * k))} ${fmt(at)}H${fmt(right)}" fill="none" stroke="${palette.ink}" stroke-width="${fmt(2 * k)}" stroke-linejoin="round" />`
      const figure = big.ink('0', 0, 0, 86 * t)
      marks += big.draw(pad(i + 1, 2), X, row - figure.y - figure.h / 2, 86 * t)
      const text = X + W - far + 34 * k
      g += small.draw(`W ${pad(slab.right - slab.left, 4)}`, text, row - 14 * t, 32 * t, { bold: true }) + small.draw(`H ${pad(slab.high, 4)}`, text, row + 16 * t, 23 * t, { light: true }) + small.draw(`FILL ${pad(slab.fill * 100, 2)}%`, text, row + 45 * t, 23 * t, { light: true })
      g += `<circle cx="${fmt(X + W - 17 * t)}" cy="${fmt(row - 25 * t)}" r="${fmt(16 * t)}" fill="${slab.hex}" stroke="${palette.ink}" stroke-width="${fmt(2 * k)}" />`
    })
    const words = `${count} PARTS   ${facts.source.width}×${facts.source.height}   ${percent(facts.area)} % OF FRAME`
    g += `<g transform="translate(0 ${fmt(-lift)})">${title.svg}</g>${rect(X, ruleAt - 2.5 * k, W, 5 * k)}`
    g += line(small, `${names.shown ? `${names.zh}  ` : ''}拆成${COUNTED[count]}段`, X, ruleAt + 40 * k, 30 * k, W * 0.42, { bold: true }) + small.draw(words, X + W, ruleAt + 38 * k, 23 * k, { anchor: 'end' })
    return {
      defs,
      body: `${rect(area.x, area.y, area.w, area.h, ` fill="${palette.background}"`)}<g fill="${palette.ink}">${g}</g><g fill="${palette.accent}">${marks}</g>${photo}<path d="${links}" fill="none" stroke="${palette.accent}" stroke-width="${fmt(2.5 * k)}" stroke-dasharray="${fmt(9 * k)} ${fmt(8 * k)}" />`,
      stats: { modules: count + 2, slabs: count },
    }
  }
  return betweenSeeds(request.seed, request.seedBlend, plan, (t) => ({ x: area.x, y: area.y, w: area.w, h: area.h * t }), 'mg-next')
}

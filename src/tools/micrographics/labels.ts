import type { ParameterDefinition } from '../../engine/parameterSchema'
import { createRng } from '../../engine/rng'
import { betweenSeeds, smoothstep, type Drawn } from '../seedSwap'
import type { ToolLoop, ToolPreset } from '../types'
import { serialFor } from './modules'
import { bars, cut, fill, fmt, FORM, line, num, pad, percent, rect, subjectBox, toneBars, type Scene } from './scene'

/* The subject runs off the page, and what was measured on it is printed on paper labels stuck all over it. */

const form = 'labels'
const [PAPER, BLACK] = ['#f6f3ea', '#15161a']
/** Label stock as shops sell it. */
const STOCK = ['#f0432a', '#ffd02e', '#1f45c8', '#8fd9a8', '#ff8fb8', '#ff7a1a']

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'labels.count', form, kind: 'range', label: '贴几张 Labels', hint: '主体上贴几张标签。', min: 1, max: 10, step: 1, defaultValue: 7 },
  { id: 'labels.lift', form, kind: 'range', label: '揭开再贴 Lift', hint: '标签一张张揭走，再一张张贴回来。0 和 1 都是贴好的样子。', min: 0, max: 1, step: 0.01, defaultValue: 0 },
  { id: 'labels.size', form, kind: 'range', label: '标签大小 Size', hint: '标签有多大。太大会互相盖住。', min: 0.5, max: 1.5, step: 0.01, defaultValue: 1 },
  { id: 'labels.tilt', form, kind: 'range', label: '贴歪 Tilt', hint: '0 全部贴正，1 随手一贴。', min: 0, max: 2, step: 0.01, defaultValue: 1 },
  { id: 'labels.colour', form, kind: 'select', label: '标签颜色 Colours', hint: '现成的彩色标签纸，或者只用配色里的颜色。', options: ['stock', 'palette'], optionLabels: { stock: '彩色标签纸 Stock', palette: '跟配色 Palette' }, defaultValue: 'stock' },
]

export const LOOP: ToolLoop = { parameterId: 'labels.lift', to: 1, keys: [[0, 0], [1, 1]], ease: 'linear' }

export const PRESETS: ToolPreset[] = [
  { id: 'labels-helmet', label: '贴标签 · 头盔', inputs: { subject: 'sample:helmet' }, parameters: { [FORM]: form, 'palette.preset': 'ref-pink-black' } },
  { id: 'labels-banana', label: '贴标签 · 香蕉', inputs: { subject: 'sample:banana' }, parameters: { [FORM]: form, 'palette.preset': 'signal-blue' } },
]

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
  return 0.299 * r + 0.587 * g + 0.114 * b > 0.52
}

interface Label {
  w: number
  h: number
  /** White paper, or one of the coloured stocks. */
  coloured?: true
  round?: true
  print: () => string
}

/** Every label there is, in its own frame, the ones that matter most first. */
function printed({ names, kits: { big, small }, facts }: Scene, serial: string, draw: () => number): Label[] {
  const middle = (text: string, x: number, y: number, size: number, room: number, options = {}) => line(small, text, x, y, size, room, { anchor: 'middle', ...options })
  const digits = `${serial}${pad(facts.area * 1000, 3)}`
  const [lead, foot] = [['小心', '轻放'], ['易碎', '物品'], ['请勿', '倒置'], ['轻拿', '轻放']][Math.floor(draw() * 4)]
  const [order, inChinese] = [['KEEP DRY', '请勿受潮'], ['THIS SIDE UP', '此面朝上'], ['DO NOT FOLD', '请勿折叠']][Math.floor(draw() * 3)]
  return [
    {
      w: 520, h: 330,
      print: () => fill(big, names.shown ? names.title : 'PHOTO', { x: 26, y: 28, w: 316, h: 52 }).svg + small.draw(`No.${serial.slice(-4)}`, 494, 78, 32, { anchor: 'end' }) + rect(26, 98, 468, 4) + bars(digits, { x: 26, y: 122, w: 468, h: 112 }) + small.draw(`${digits.slice(0, 1)} ${digits.slice(1, 5)} ${digits.slice(5)}`, 26, 272, 34, { bold: true }) + small.draw(`SOURCE ${facts.source.width}×${facts.source.height}`, 26, 306, 23, { light: true }),
    },
    { w: 330, h: 330, coloured: true, print: () => fill(big, lead, { x: 38, y: 38, w: 254, h: 118 }).svg + fill(big, foot, { x: 38, y: 174, w: 254, h: 118 }).svg },
    { w: 480, h: 206, coloured: true, print: () => fill(big, `${percent(facts.area)}%`, { x: 28, y: 32, w: 310, h: 142 }).svg + small.draw('AREA', 454, 54, 28, { bold: true, anchor: 'end' }) + small.draw('OF', 454, 142, 23, { light: true, anchor: 'end' }) + small.draw('FRAME', 454, 172, 23, { light: true, anchor: 'end' }) },
    {
      w: 256, h: 428,
      print: () => facts.colours.map(({ hex, share }, i) => rect(20, 20 + i * 84, 216, 52, ` fill="${hex}"`) + small.draw(hex, 20, 95 + i * 84, 21, { bold: true }) + small.draw(`${Math.round(share * 100)}%`, 236, 95 + i * 84, 21, { light: true, anchor: 'end' })).join('') + fill(big, 'COLOURS', { x: 20, y: 372, w: 216, h: 34 }).svg,
    },
    {
      w: 600, h: 128, coloured: true,
      print: () => fill(big, names.shown ? names.zh : inChinese, { x: 28, y: 28, w: 300, h: 72 }).svg + small.draw(order, 572, 60, 32, { bold: true, anchor: 'end' }) + small.draw(names.shown ? inChinese : `No.${serial.slice(-4)}`, 572, 98, 27, { anchor: 'end' }),
    },
    { w: 300, h: 300, round: true, coloured: true, print: () => `<circle cx="150" cy="150" r="126" fill="none" stroke="currentColor" stroke-width="5" />${fill(big, pad(facts.luma * 100, 2), { x: 82, y: 76, w: 136, h: 104 }).svg}${middle('MEAN LUMA', 150, 218, 25, 190, { bold: true })}` },
    { w: 440, h: 184, print: () => toneBars(facts.tones, { x: 24, y: 24, w: 392, h: 104 }) + small.draw('TONES, DARK TO LIGHT', 24, 160, 24, { bold: true }) },
    { w: 380, h: 236, coloured: true, print: () => small.draw('W', 26, 90, 34, { light: true }) + fill(big, pad(facts.right.x - facts.left.x, 4), { x: 70, y: 30, w: 284, h: 76 }).svg + small.draw('H', 26, 190, 34, { light: true }) + fill(big, pad(facts.box.h, 4), { x: 70, y: 130, w: 284, h: 76 }).svg },
    { w: 250, h: 330, print: () => `<path d="M125 26L213 122H161V214H89V122H37Z" />${middle('此面朝上', 125, 262, 40, 200, { bold: true })}${middle('THIS WAY UP', 125, 300, 25, 200, { light: true })}` },
    { w: 420, h: 150, print: () => fill(big, 'CHECKED', { x: 24, y: 28, w: 236, h: 94 }).svg + small.draw('已检', 396, 66, 40, { bold: true, anchor: 'end' }) + small.draw(`No.${serial.slice(0, 3)}`, 396, 118, 28, { light: true, anchor: 'end' }) },
  ]
}

const GRID = 26

export function draw(scene: Scene): Drawn {
  const { request, subject, area, facts } = scene
  const { parameters, palette } = request
  const count = Math.round(num(parameters['labels.count'], 7))
  const lift = Math.min(1, Math.max(0, num(parameters['labels.lift'], 0)))
  const size = num(parameters['labels.size'], 1)
  const tilt = num(parameters['labels.tilt'], 1)
  const box = subjectBox(subject)
  const short = Math.min(area.w, area.h)
  // Labels keep their size on every page, and get smaller only in a band too low for them.
  const unit = Math.min(short / 1600, Math.sqrt(area.w * area.h) / 1789) * 1.06

  const page = (own: number, prefix: string): Drawn => {
    const rng = createRng(own * 7919 + 63)
    const labels = printed(scene, serialFor(own), rng.next)
    // Large enough to run off the page, not so large that nobody can tell what it is.
    const fits = Math.min(Math.sqrt((1.15 * area.w * area.h) / (box.w * box.h)), (1.24 * area.w) / box.w, (1.24 * area.h) / box.h)
    // Beside a lockup it stands straight, its near edge on the band's, and reaches for the page's far edge.
    const { body: band } = request.canvas
    const s = band ? Math.max(fits, Math.min((1.02 * area.h) / box.h, (1.6 * area.w) / box.w)) : fits
    const lean = (rng.next() * 2 - 1) * (band ? 0 : 12)
    const cx = area.x + area.w / 2
    const cy = !band ? area.y + area.h / 2 : area.y > 0 ? area.y + (box.h * s) / 2 : area.h - (box.h * s) / 2
    const [cos, sin] = [Math.cos((-lean * Math.PI) / 180), Math.sin((-lean * Math.PI) / 180)]
    const onSubject = (x: number, y: number) => {
      const [dx, dy] = [x - cx, y - cy]
      const px = (dx * cos - dy * sin) / s + box.x + box.w / 2
      const py = (dx * sin + dy * cos) / s + box.y + box.h / 2
      const [mx, my] = [Math.floor(px / subject.scale), Math.floor(py / subject.scale)]
      return mx >= 0 && my >= 0 && mx < subject.mask.width && my < subject.mask.height && subject.mask.alpha[my * subject.mask.width + mx] >= 0.5
    }

    // Where each one is stuck: on the subject, clear of the ones before it and of the page's edge. The places hold for
    // every setting that can move, so a label never jumps.
    const margin = short * 0.035
    const placed: { x: number; y: number; turn: number; scale: number; hw: number; hh: number; label: Label; paper: string }[] = []
    const shift = Math.floor(rng.next() * STOCK.length)
    const papers = String(parameters['labels.colour']) === 'palette' ? [palette.ink, palette.accent ?? palette.ink, palette.secondary ?? palette.ink] : STOCK
    let stock = shift
    for (const label of labels) {
      const turn = (rng.next() < 0.5 ? -1 : 1) * (3 + rng.next() * 9)
      const jitter = Array.from({ length: GRID * GRID }, () => rng.next())
      const paper = label.coloured ? papers[(stock += 1) % papers.length] : PAPER
      const [c, sn] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]
      let best: { x: number; y: number; score: number } | undefined
      let scale = unit
      let [hw, hh] = [0, 0]
      for (let attempt = 0; attempt < 8 && !best; attempt += 1, scale *= 0.86) {
        hw = ((label.w * Math.abs(c) + label.h * Math.abs(sn)) * scale) / 2
        hh = ((label.w * Math.abs(sn) + label.h * Math.abs(c)) * scale) / 2
        for (let i = 0; i < GRID * GRID; i += 1) {
          const x = area.x + margin + hw + ((i % GRID) / (GRID - 1)) * (area.w - 2 * (margin + hw))
          const y = area.y + margin + hh + (Math.floor(i / GRID) / (GRID - 1)) * (area.h - 2 * (margin + hh))
          if (area.w < 2 * (margin + hw) || area.h < 2 * (margin + hh)) break
          if (placed.some((other) => Math.abs(other.x - x) < (other.hw + hw) * 0.97 && Math.abs(other.y - y) < (other.hh + hh) * 0.97)) continue
          let on = 0
          for (let u = -2; u <= 2; u += 1) for (let v = -2; v <= 2; v += 1) if (onSubject(x + ((u * label.w * c - v * label.h * sn) * scale) / 4.4, y + ((u * label.w * sn + v * label.h * c) * scale) / 4.4)) on += 1
          const apart = placed.length ? Math.min(...placed.map((other) => Math.hypot(other.x - x, other.y - y))) / short : 0.3
          const score = on / 25 + Math.min(0.45, apart) * 0.7 + jitter[i] * 0.35
          if (on >= 9 - attempt * 2 && (!best || score > best.score)) best = { x, y, score }
        }
        if (best) break
      }
      if (best) placed.push({ x: best.x, y: best.y, turn, scale, hw, hh, label, paper })
    }

    const stuck = placed.slice(0, count)
    const body = stuck.map(({ turn, scale, label, paper, ...stuckAt }, i) => {
      // One after another they are pulled off towards the nearer side, and come back the way they went.
      const from = (i / Math.max(1, stuck.length)) * 0.5
      const t = lift > 0 && lift < 1 ? Math.min(1, Math.max(0, (lift - from) / 0.5)) : 0
      const off = smoothstep(0, 0.42, t) * (1 - smoothstep(0.58, 1, t))
      const [w, h] = [label.w, label.h]
      // Set larger or more askew, a label near the edge moves in, so its words stay on the page.
      const angle = (turn * tilt * Math.PI) / 180
      const [c, sn] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))]
      const within = (at: number, from: number, long: number, half: number) => (long < half * 2 ? from + long / 2 : Math.min(from + long - half, Math.max(from + half, at)))
      const x = within(stuckAt.x, area.x, area.w, ((w * c + h * sn) * scale * size) / 2 + margin * 0.5)
      const y = within(stuckAt.y, area.y, area.h, ((w * sn + h * c) * scale * size) / 2 + margin * 0.5)
      const way = x < cx ? -1 : 1
      const far = (way < 0 ? x - area.x : area.x + area.w - x) + Math.hypot(w, h) * scale * size
      const now = scale * size * (1 + 0.12 * Math.min(1, off * 6))
      const drop = (4 + 26 * Math.min(1, off * 6)) * unit
      const ink = light(paper) ? BLACK : PAPER
      const round = label.round ? w / 2 : 10
      const shape = (paint: string) => `<rect width="${w}" height="${h}" rx="${round}" ${paint} />`
      return `<g transform="translate(${fmt(x + way * far * off)} ${fmt(y - off * short * 0.05)}) rotate(${fmt(turn * tilt + way * off * 24)}) scale(${fmt(now, 5)}) translate(${-w / 2} ${-h / 2})"><g transform="translate(${fmt(drop * 0.4)} ${fmt(drop)})">${shape(`fill="#000" opacity="0.36" filter="url(#${prefix}-soft)"`)}</g>${shape(`fill="${paper}"`)}<g fill="${ink}">${label.print().replaceAll('currentColor', ink)}</g>${shape(`fill="url(#${prefix}-sheen)"`)}</g>`
    })
    const defs = `<filter id="${prefix}-soft" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="8" /></filter><linearGradient id="${prefix}-sheen" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity="0.26" /><stop offset="0.5" stop-color="#fff" stop-opacity="0" /><stop offset="1" stop-color="#000" stop-opacity="0.1" /></linearGradient>`
    const photo = cut(`rotate(${fmt(lean)} ${fmt(cx)} ${fmt(cy)}) translate(${fmt(cx - (box.x + box.w / 2) * s)} ${fmt(cy - (box.y + box.h / 2) * s)}) scale(${fmt(s, 5)})`)
    return { defs, body: `${rect(area.x, area.y, area.w, area.h, ` fill="${palette.background}"`)}${photo}${body.join('')}`, stats: { modules: stuck.length, colours: facts.colours.length } }
  }
  return betweenSeeds(request.seed, request.seedBlend, page, (t) => ({ x: area.x, y: area.y, w: area.w, h: area.h * t }), 'mg-next')
}

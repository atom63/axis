import type { ParameterDefinition } from '../../engine/parameterSchema'
import { createRng } from '../../engine/rng'
import { betweenSeeds, smoothstep, type Drawn } from '../seedSwap'
import type { ToolLoop, ToolPreset } from '../types'
import { serialFor } from './modules'
import { bars, cut, fill, fmt, FORM, line, num, pad, percent, rect, spanAt, subjectBox, toneBars, type Scene } from './scene'

/* A full sheet on one grid: a reading as large as the page is wide, and the subject across the rows it was measured in. */

const form = 'spec'
const READINGS = ['area', 'light', 'colour'] as const

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'spec.reading', form, kind: 'select', label: '大数字 Reading', hint: '最大的那个数字量的是什么。', options: [...READINGS], optionLabels: { area: '占画面几成 Area', light: '有多亮 Brightness', colour: '主色占几成 Main colour' }, defaultValue: 'area' },
  { id: 'spec.scan', form, kind: 'range', label: '扫描 Scan', hint: '一条线从上扫到下，一行行重新量，大数字跟着转一圈。走满 1 正好回到开头，做循环动画不会跳。', min: 0, max: 1, step: 0.01, defaultValue: 0 },
  { id: 'spec.rows', form, kind: 'range', label: '量几行 Rows', hint: '主体从上到下量多少行宽度。', min: 10, max: 48, step: 1, defaultValue: 34 },
  { id: 'spec.size', form, kind: 'range', label: '主体大小 Size', hint: '1 刚好撑满表格中间，再大会压到线和字。', min: 0.5, max: 1.2, step: 0.01, defaultValue: 1 },
  { id: 'spec.tilt', form, kind: 'range', label: '主体倾斜 Tilt', hint: '主体转多少度。', min: -30, max: 30, step: 1, defaultValue: -8 },
]

export const LOOP: ToolLoop = { parameterId: 'spec.scan', to: 1, keys: [[0, 0], [1, 1]], ease: 'linear' }

export const PRESETS: ToolPreset[] = [
  { id: 'spec-camera', label: '规格表 · 相机', inputs: { subject: 'sample:camera' }, parameters: { [FORM]: form, 'palette.preset': 'studio-white' } },
  { id: 'spec-boombox', label: '规格表 · 录音机', inputs: { subject: 'sample:boombox' }, parameters: { [FORM]: form, 'spec.reading': 'light', 'palette.preset': 'ref-lemon-black' } },
]

/** A figure whose digits have each rolled on by whole turns: `turn` 0 and 1 both show the figure itself. */
function rollingFigure({ kits: { big } }: Scene, text: string, box: { x: number; y: number; w: number; h: number }, turn: number, clip: string) {
  const digit = Array.from('0123456789', (char) => big.ink(char, 0, 0, 1000))
  const [wide, top, foot] = [Math.max(...digit.map(({ w }) => w)), Math.min(...digit.map(({ y }) => y)), Math.max(...digit.map(({ y, h }) => y + h))]
  const gap = 60
  const chars = Array.from(text)
  const dot = big.ink('.', 0, 0, 1000).w
  const total = chars.reduce((sum, char) => sum + (char === '.' ? dot : wide), 0) + gap * (chars.length - 1)
  const [sx, sy] = [box.w / total, box.h / (foot - top)]
  const lift = (foot - top) * 1.16
  let x = 0
  let index = 0
  // The outer digits keep to the margins, whichever they are.
  const hang = (i: number, w: number, cell: number) => (i === 0 ? 0 : i === chars.length - 1 ? cell - w : (cell - w) / 2)
  const body = chars.map((char, i) => {
    const at = x
    const cell = char === '.' ? dot : wide
    x += cell + gap
    if (char === '.') return big.draw(char, at - big.ink(char, 0, 0, 1000).x, 0, 1000)
    // The digits further right have further to go, like the wheels of a counter.
    const travel = Number(char) + smoothstep(0, 1, turn) * 10 * (index += 1)
    const whole = Math.floor(travel + 1e-9)
    return [whole, whole + 1]
      .filter((_, later) => !later || travel - whole > 1e-6)
      .map((value) => {
        const ink = big.ink(String(value % 10), 0, 0, 1000)
        return big.draw(String(value % 10), at + hang(i, ink.w, cell) - ink.x, (value - travel) * lift, 1000)
      })
      .join('')
  })
  return {
    defs: `<clipPath id="${clip}"><rect x="${fmt(box.x - 2)}" y="${fmt(box.y)}" width="${fmt(box.w + 4)}" height="${fmt(box.h)}" /></clipPath>`,
    svg: `<g clip-path="url(#${clip})"><g transform="translate(${fmt(box.x)} ${fmt(box.y - top * sy)}) scale(${fmt(sx, 5)} ${fmt(sy, 5)})">${body.join('')}</g></g>`,
  }
}

export function draw(scene: Scene): Drawn {
  const { request, subject, names, kits, area, room, facts } = scene
  const { parameters, palette } = request
  const { small, big } = kits
  const scan = Math.min(1, Math.max(0, num(parameters['spec.scan'], 0)))
  const rows = Math.round(num(parameters['spec.rows'], 34))
  const size = num(parameters['spec.size'], 1)
  const tilt = num(parameters['spec.tilt'], -8)
  const reading = String(parameters['spec.reading'])
  const value = percent(reading === 'light' ? facts.luma : reading === 'colour' ? (facts.colours[0]?.share ?? 0) : facts.area).padStart(4, '0')
  const box = subjectBox(subject)

  const { x: X, y: Y, w: W, h: H } = room
  // k: type and rules by the width; f: how much of its full height each band gets on a page too short for all of them.
  const k = Math.min(W / 1408, H / 700)
  const f = Math.min(1, H / (W * 1.2))
  const column = W / 6
  const col = (i: number) => X + i * column
  const inset = 14 * k
  // A page as wide as it is high leaves the bar code out, so the subject keeps its room.
  const coded = H > W * 1.08
  // A low band leaves the name out too, and keeps the figure tall.
  const named = names.shown && H > W * 0.72

  const sheet = (own: number, prefix: string): Drawn => {
    const rng = createRng(own * 7919 + 63)
    const [flip, mirror] = [rng.next() < 0.4 && named, rng.next() < 0.5]
    const serial = serialFor(own)
    const heights = { figure: Math.min(W * 0.35 * Math.max(0.62, f), H * 0.38), head: 86 * k, name: named ? 250 * k * f : 0, code: coded ? 150 * k : 0 }
    const step = 40 * k
    const order = (flip ? ['name', 'head', 'body', 'code', 'figure'] : ['figure', 'head', 'body', 'name', 'code']).filter((band) => (coded || band !== 'code') && (named || band !== 'name')) as (keyof typeof heights | 'body')[]
    const middle = H - Object.values(heights).reduce((sum, h) => sum + h, 0) - step * (order.length - 1) - (order.at(-1) === 'body' ? step / 2 + 3 * k : 0)
    let y = Y
    const at = Object.fromEntries(order.map((band, i) => {
      const h = band === 'body' ? middle : heights[band]
      const top = y
      y += h + (i < order.length - 1 ? step : 0)
      return [band, { y: top, h }]
    })) as Record<keyof typeof heights | 'body', { y: number; h: number }>
    const { body: field } = at
    let g = ''

    const figure = rollingFigure(scene, value, { x: X, y: at.figure.y, w: W, h: at.figure.h }, scan, `${prefix}-roll`)

    // Rules: a heavy one over the readings and one under the rows, light ones between the columns.
    const heavy = 6 * k
    const [fieldTop, fieldFoot] = [field.y - step / 2, field.y + field.h + step / 2]
    g += rect(X, at.head.y - step / 2 - heavy / 2, W, heavy) + rect(X, fieldTop - k, W, 2 * k) + rect(X, fieldFoot - heavy / 2, W, heavy)
    if (coded) g += rect(X, (flip ? at.figure.y : at.code.y) - step / 2 - k, W, 2 * k)
    for (let i = 1; i < 6; i += 1) g += rect(col(i) - 0.75 * k, at.head.y - step / 2, 1.5 * k, fieldFoot - at.head.y + step / 2)

    const cells = [
      names.shown ? ['SUBJECT', names.title] : ['ROWS', pad(rows, 2)],
      ['AREA / FRAME', `${percent(facts.area)} %`],
      ['CENTROID', `${pad(facts.centroid.x, 4)} ${pad(facts.centroid.y, 4)}`],
      ['MEAN LUMA', facts.luma.toFixed(3)],
      ['SOURCE', `${facts.source.width}×${facts.source.height}`],
      ['EDITION', `No.${serial.slice(-4)}`],
    ]
    cells.forEach(([label, text], i) => {
      const [left, wide] = [col(i) + (i ? inset : 0), column - inset * (i ? 2 : 1)]
      g += line(small, label, left, at.head.y + 26 * k, 20 * k, wide, { light: true }) + line(small, text, left, at.head.y + 66 * k, 29 * k, wide, { bold: true })
    })

    // The subject lies between the row numbers and the colours, over the bars.
    const [near, far] = [mirror ? 150 * k : 270 * k, mirror ? 270 * k : 150 * k]
    const turn = (tilt * Math.PI) / 180
    const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))]
    const s = Math.min((W - near - far) / (box.w * cos + box.h * sin), (field.h * 1.02) / (box.w * sin + box.h * cos)) * size
    const [cx, cy] = [X + near + (W - near - far) / 2, field.y + field.h / 2]

    // One bar to a row, as long as the subject is wide there. The scan takes each one in and lets it out again.
    const pitch = field.h / rows
    const type = Math.min(17 * k, pitch * 0.8)
    const line0 = 86 * k
    for (let i = 0; i < rows; i += 1) {
      const t = (i + 0.5) / rows
      const span = spanAt(subject, box.y + t * box.h) ?? [box.x, box.x]
      const passed = (scan * 1.3 - 0.15 - t) / 0.13
      const length = ((span[1] - span[0]) / box.w) * column * 1.55 * (scan > 0 && scan < 1 ? 1 - smoothstep(-1, 0, passed) * (1 - smoothstep(0, 1, passed)) : 1)
      const [middle, foot] = [field.y + (i + 0.5) * pitch, field.y + (i + 0.5) * pitch + type * 0.36]
      const side = (from: number) => (mirror ? X + W - from : X + from)
      const anchor = mirror ? 'end' : 'start'
      g += small.draw(pad(mirror ? span[1] - span[0] : i + 1, mirror ? 4 : 2), side(0), foot, type, { anchor, bold: mirror })
      g += small.draw(pad(mirror ? i + 1 : span[1] - span[0], mirror ? 2 : 4), side(mirror ? 50 * k : 32 * k), foot, type, { anchor, bold: !mirror })
      g += rect(mirror ? X + W - line0 - length : X + line0, middle - Math.min(3.5 * k, pitch * 0.2), length, Math.min(7 * k, pitch * 0.4))
    }

    const total = facts.colours.reduce((sum, { share }) => sum + share, 0) || 1
    let down = fieldTop
    for (const { hex, share } of facts.colours) {
      const h = ((fieldFoot - fieldTop) * share) / total
      g += rect(mirror ? X : X + W - 92 * k, down, 92 * k, h, ` fill="${hex}"`)
      down += h
    }

    const half = col(3)
    if (named) {
      const nameRoom = { x: X, y: at.name.y, w: column * 2.8, h: at.name.h }
      g += fill(big, names.zh, nameRoom).svg
      g += small.draw('TONES, DARK TO LIGHT', half + inset, at.name.y + 16 * k, 20 * k, { light: true })
      g += toneBars(facts.tones, { x: half + inset, y: at.name.y + 34 * k, w: column * 3 - inset, h: at.name.h - 34 * k })
    }

    if (coded) {
      const { code } = at
      const digits = `${serial}${pad(facts.area * 1000, 3)}`
      g += bars(digits, { x: X, y: code.y, w: column * 2.8, h: code.h - 44 * k })
      g += small.draw(`${digits.slice(0, 1)} ${digits.slice(1, 5)} ${digits.slice(5)}`, X, code.y + code.h - 2 * k, 32 * k)
      const pace = code.h / 4
      facts.colours.forEach(({ hex, share }, i) => {
        const foot = code.y + pace * i + pace * 0.5 + 9 * k
        g += line(small, hex, half + inset, foot, 26 * k, column - inset * 2, { bold: true }) + line(small, `${percent(share)} %`, col(4) + inset, foot, 26 * k, column - inset * 2, { light: true })
      })
      const [lead, note] = rng.pick([['小心轻放', '请勿折叠'], ['保持干燥', '请勿受潮'], ['此面朝上', '请勿倒置'], ['当面点清', '概不退换']])
      g += line(small, lead, col(5) + inset, code.y + 30 * k, 40 * k, column - inset, { bold: true }) + line(small, note, col(5) + inset, code.y + 68 * k, 26 * k, column - inset, { light: true })
      g += small.draw('ATOM63', col(5) + inset, code.y + code.h - 2 * k, 32 * k, { bold: true })
    }

    // The line grows out of the margin at the top and draws back into it at the foot.
    const reached = scan * 1.3 - 0.15
    const long = W * smoothstep(0, 0.06, reached) * (1 - smoothstep(0.94, 1, reached))
    const sweep = rect(X, field.y + field.h * reached - 2 * k, long, 4 * k, ` fill="${palette.accent}"`)
    const photo = cut(`rotate(${fmt(tilt)} ${fmt(cx)} ${fmt(cy)}) translate(${fmt(cx - (box.x + box.w / 2) * s)} ${fmt(cy - (box.y + box.h / 2) * s)}) scale(${fmt(s, 5)})`)
    return { defs: figure.defs, body: `${rect(area.x, area.y, area.w, area.h, ` fill="${palette.background}"`)}<g fill="${palette.accent}">${figure.svg}</g><g fill="${palette.ink}">${g}</g>${photo}${sweep}`, stats: { modules: 8, rows } }
  }
  return betweenSeeds(request.seed, request.seedBlend, sheet, (t) => ({ x: area.x, y: area.y, w: area.w, h: area.h * t }), 'mg-next')
}

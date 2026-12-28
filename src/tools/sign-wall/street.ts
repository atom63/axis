import type { ParameterDefinition } from '../../engine/parameterSchema'
import type { PathCommand } from '../glyph-fill/outline'
import type { Rect } from '../image-stretch/engine'
import type { ToolLoop, ToolPreset } from '../types'
import { planSigns, signRuns } from './boards'
import { signColours } from './colours'
import { splitArea } from './layout'
import { betweenSeeds, sceneArea, type Drawn } from '../seedSwap'
import { finish, fmt, FORM, num, pick, SOURCE_LABELS, SOURCES, stand, type Scene } from './scene'
import type { PlacedGlyph } from './text'

/* A street seen from inside: signs on both sides, overhead and underfoot, running away to a far end, with the subject standing in it. */

const form = 'street'

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'street.walk', form, kind: 'range', label: '往里走 Walk', hint: '沿着街往里走。走满 1 正好回到开头，做循环动画不会跳。', min: 0, max: 1, step: 0.01, defaultValue: 0 },
  { id: 'street.depth', form, kind: 'range', label: '街多深 Depth', hint: '尽头离得多远。小 = 走廊，大 = 一条长街。', min: 2, max: 9, step: 0.1, defaultValue: 4.4 },
  { id: 'street.count', form, kind: 'range', label: '招牌数 Signs', hint: '一段街的每一面挂几块招牌。', min: 8, max: 48, step: 1, defaultValue: 30 },
  { id: 'street.size', form, kind: 'range', label: '主体大小 Size', hint: '主体在街上站多大。', min: 0.2, max: 0.9, step: 0.01, defaultValue: 0.54 },
  { id: 'street.colour', form, kind: 'select', label: '颜色 Colours', hint: '招牌底色从哪来。街的尽头用配色的底色。', options: SOURCES, optionLabels: SOURCE_LABELS, defaultValue: 'street' },
]

export const LOOP: ToolLoop = { parameterId: 'street.walk', to: 1, ease: 'linear', keys: [[0, 0], [1, 1]] }

export const PRESETS: ToolPreset[] = [
  { id: 'street-lamp', label: '一条街 · 台灯', inputs: { subject: 'sample:table-lamp' }, parameters: { [FORM]: form, 'palette.preset': 'ref-lemon-black' } },
  { id: 'street-robot', label: '一条街 · 机器人', inputs: { subject: 'sample:tin-robot' }, parameters: { [FORM]: form, 'palette.preset': 'night-brass' } },
]

/** How long a stretch of street is before its signs come round again, in distances from the eye to the page. */
const STRETCH = 3.2
/** Nearer than this everything is far outside the page. */
const NEAR = 0.42

type Point = [number, number]

/** A placed letter with every point sent through `at`, in steps from point to point: a street holds a thousand letters. */
export function sendGlyph(commands: PathCommand[], { sx, sy, tx, ty }: PlacedGlyph, at: (x: number, y: number) => Point) {
  let d = ''
  // The point the pen is at and the one the outline began with, in tenths of a pixel, so rounding never adds up.
  let pen = [0, 0]
  let first = [0, 0]
  const tenths = (x = 0, y = 0) => at(x * sx + tx, y * sy + ty).map((value) => Math.round(value * 10))
  const step = (to: number[]) => `${(to[0] - pen[0]) / 10} ${(to[1] - pen[1]) / 10}`
  for (const c of commands) {
    if (c.type === 'Z') {
      d += 'z'
      pen = first
      continue
    }
    const to = tenths(c.x, c.y)
    if (c.type === 'M') {
      d += `M${to[0] / 10} ${to[1] / 10}`
      first = to
    } else if (c.type === 'Q') d += `q${step(tenths(c.x1, c.y1))} ${step(to)}`
    else if (c.type === 'C') d += `c${step(tenths(c.x1, c.y1))} ${step(tenths(c.x2, c.y2))} ${step(to)}`
    else d += `l${step(to)}`
    pen = to
  }
  return d
}

export function draw(scene: Scene) {
  const { request, subject, book } = scene
  const { parameters, canvas, palette, seed, seedBlend } = request
  const { inBand } = sceneArea(canvas)
  const { area, room } = scene
  const walk = num(parameters['street.walk'], 0)
  const end = Math.max(1.5, num(parameters['street.depth'], 4.4))
  const count = Math.round(num(parameters['street.count'], 30))
  const colours = signColours(pick(parameters['street.colour'], SOURCES, 'street'), palette, subject)
  const unit = Math.sqrt(area.w * area.h) / 2
  // Half the street's width and height where it meets the page: a little outside its edges.
  const [hx, hy] = [area.w * 0.55, area.h * 0.55]
  const [vx, vy] = [area.x + area.w / 2, inBand ? room.y + room.h / 2 : area.y + area.h * 0.49]
  const stretch = STRETCH * unit
  const seen = (point: Point, z: number): Point => [vx + point[0] / z, vy + point[1] / z]

  // Each side is a flat wall with the street running along one of its axes; the names read from the left, and from the top.
  const sides: { w: number; h: number; along: 'x' | 'y'; back: boolean; at: (across: number) => Point }[] = [
    { w: 2 * hx, h: stretch, along: 'y', back: false, at: (x) => [x - hx, -hy] },
    { w: 2 * hx, h: stretch, along: 'y', back: true, at: (x) => [x - hx, hy] },
    { w: stretch, h: 2 * hy, along: 'x', back: false, at: (y) => [-hx, y - hy] },
    { w: stretch, h: 2 * hy, along: 'x', back: true, at: (y) => [hx, y - hy] },
  ]

  const street = (own: number, prefix: string): Drawn => {
    const stats = { signs: 0, boards: 0, cells: 0, glyphCount: 0, maxStretch: 1, colours: 0, songSigns: 0 }
    const used = new Set<string>()
    const body: string[] = []
    sides.forEach(({ w, h, along, back, at }, side) => {
      const wall: Rect = { x: 0, y: 0, w, h }
      const wallSeed = own * 8 + side
      const cells = splitArea(wall, { count, skew: 0.55, minSide: unit * 0.14, structureSeed: wallSeed, seed: wallSeed })
      const plans = planSigns([...cells].sort((a, b) => a.node - b.node), book, { ...request, seed: wallSeed, seedBlend: undefined }, wallSeed, colours, 'address', 'mix')
      const drawn = signRuns(plans)
      if (!drawn) return
      stats.maxStretch = Math.max(stats.maxStretch, drawn.maxStretch)
      stats.cells += cells.length
      for (const plan of plans) used.add(plan.ground)
      const grounds = new Map<(typeof plans)[number], typeof drawn.grounds>()
      const runs = new Map<(typeof plans)[number], typeof drawn.runs>()
      for (const ground of drawn.grounds) grounds.set(ground.plan, [...(grounds.get(ground.plan) ?? []), ground])
      for (const run of drawn.runs) runs.set(run.plan, [...(runs.get(run.plan) ?? []), run])
      // The same stretch again and again, moved towards the eye by the walk.
      for (let copy = Math.floor(((NEAR - 1) * unit) / stretch + walk); (copy - walk) * stretch < (end - 1) * unit; copy += 1) {
        const far = (on: number) => 1 + ((back ? stretch - on : on) + (copy - walk) * stretch) / unit
        const to = (x: number, y: number) => (along === 'x' ? seen(at(y), Math.max(NEAR, far(x))) : seen(at(x), Math.max(NEAR, far(y))))
        for (const plan of plans) {
          const { cell } = plan
          const [from, until] = along === 'x' ? [far(cell.x), far(cell.x + cell.w)] : [far(cell.y), far(cell.y + cell.h)]
          // Behind the eye, outside the page or past the far end.
          if (Math.max(from, until) < 0.86 || Math.min(from, until) > end) continue
          for (const { rect: r, fill } of grounds.get(plan) ?? []) {
            const corners = [to(r.x, r.y), to(r.x + r.w, r.y), to(r.x + r.w, r.y + r.h), to(r.x, r.y + r.h)].map(([x, y]) => `${fmt(x, 1)} ${fmt(y, 1)}`)
            body.push(`<path d="M${corners.join('L')}Z" fill="${fill}" stroke="${fill}" />`)
          }
          for (const run of runs.get(plan) ?? []) {
            const d = run.glyphs.map((glyph) => sendGlyph(run.font.outline(glyph.char)?.commands ?? [], glyph, to)).join('')
            body.push(`<path d="${d}" fill="${run.fill}" />`)
            stats.glyphCount += run.glyphs.length
          }
          stats.signs += 1
          stats.boards += 1
          if (plan.song) stats.songSigns += 1
        }
      }
    })
    return { defs: '', body: `<g data-street="${prefix}" stroke-width="1">${body.join('')}</g>`, stats: { ...stats, maxStretch: Number(stats.maxStretch.toFixed(2)), colours: used.size } }
  }
  // The next street comes from the far end towards the eye.
  const signs = betweenSeeds(seed, seedBlend, street, (t) => {
    const z = 1 / (1 / end + (1.15 - 1 / end) * t)
    return { x: vx - hx / z, y: vy - hy / z, w: (hx * 2) / z, h: (hy * 2) / z }
  }, 'sw-next')

  const [ex, ey] = [hx / end, hy / end]
  const haze = palette.background
  signs.body += `<rect x="${fmt(vx - ex)}" y="${fmt(vy - ey)}" width="${fmt(ex * 2)}" height="${fmt(ey * 2)}" fill="${haze}" /><rect x="${fmt(area.x)}" y="${fmt(area.y)}" width="${fmt(area.w)}" height="${fmt(area.h)}" fill="url(#sw-haze)" />`
  let defs = `<radialGradient id="sw-haze" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${fmt(vx)} ${fmt(vy)}) scale(${fmt(hx * 1.2)} ${fmt(hy * 1.2)})"><stop offset="${fmt(0.8 / end, 3)}" stop-color="${haze}" stop-opacity="0.92" /><stop offset="${fmt(Math.min(0.7, 0.8 / end + 0.24), 3)}" stop-color="${haze}" stop-opacity="0.28" /><stop offset="0.8" stop-color="${haze}" stop-opacity="0" /></radialGradient>`
  let front = ''
  if (subject) {
    const size = num(parameters['street.size'], 0.54)
    const box = stand(subject, area.w * size * 1.06, area.h * size, vx, 0, 'foot')
    // It stands on the ground where the street is still wide enough for it, and never past the far end.
    const foot = Math.min(area.y + area.h * 0.97 - vy, Math.max(box.h * 0.56, (hy * box.w * 0.5) / hx, (hy / end) * 1.35))
    const at = stand(subject, box.w + 0.01, box.h + 0.01, vx, vy + foot, 'foot')
    const blur = Math.max(4, box.w * 0.025)
    defs += `<filter id="sw-soft" x="-30%" y="-150%" width="160%" height="400%"><feGaussianBlur stdDeviation="${fmt(blur)}" /></filter>`
    front = `<g clip-path="url(#sw-area)"><ellipse cx="${fmt(vx)}" cy="${fmt(vy + foot - blur * 0.4)}" rx="${fmt(box.w * 0.44)}" ry="${fmt(Math.min(box.w * 0.07, box.h * 0.1))}" fill="#000" opacity="0.45" filter="url(#sw-soft)" /></g><g transform="${at.transform}"><use href="#sw-cut" /></g>`
  }
  return finish(scene, signs, front, inBand, defs)
}

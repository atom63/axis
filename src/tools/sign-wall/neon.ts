import type { ParameterDefinition } from '../../engine/parameterSchema'
import type { Rect } from '../image-stretch/engine'
import type { ToolLoop, ToolPreset } from '../types'
import { planSigns, signRuns } from './boards'
import { mix, signColours } from './colours'
import { nodeDraws, splitArea } from './layout'
import { betweenSeeds, sceneArea, smoothstep, type Drawn } from '../seedSwap'
import { finish, fmt, FORM, num, pick, stand, type Scene } from './scene'
import { sendGlyph } from './street'

/* The wall at night: every name is bent out of glass tube, some of them are off, and the subject stands in their light. */

const form = 'neon'

const LIGHTS = ['mix', 'warm', 'cool', 'accent'] as const
type Lights = (typeof LIGHTS)[number]

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'neon.blink', form, kind: 'range', label: '闪烁 Blink', hint: '灯轮流灭掉再亮起来。走满 1 正好回到开头，做循环动画不会跳。', min: 0, max: 1, step: 0.01, defaultValue: 0 },
  { id: 'neon.off', form, kind: 'range', label: '没亮的 Off', hint: '几成的招牌灭着灯。', min: 0, max: 0.8, step: 0.02, defaultValue: 0.16 },
  { id: 'neon.glow', form, kind: 'range', label: '光晕 Glow', hint: '灯光往外散多少。', min: 0, max: 1, step: 0.05, defaultValue: 0.6 },
  { id: 'neon.count', form, kind: 'range', label: '招牌数 Signs', hint: '墙上挂几块灯牌。', min: 4, max: 48, step: 1, defaultValue: 24 },
  { id: 'neon.size', form, kind: 'range', label: '主体大小 Size', hint: '主体在墙前面多大。', min: 0.2, max: 1, step: 0.01, defaultValue: 0.72 },
  { id: 'neon.lights', form, kind: 'select', label: '灯色 Lights', hint: '灯管是什么颜色。', options: [...LIGHTS], optionLabels: { mix: '各种颜色 Mixed', warm: '暖色 Warm', cool: '冷色 Cool', accent: '跟配色 Palette' }, defaultValue: 'mix' },
]

export const LOOP: ToolLoop = { parameterId: 'neon.blink', to: 1, ease: 'linear', keys: [[0, 0], [1, 1]] }

export const PRESETS: ToolPreset[] = [
  { id: 'neon-sneaker', label: '霓虹 · 球鞋', inputs: { subject: 'sample:sneaker' }, parameters: { [FORM]: form, 'palette.preset': 'night-brass' } },
  { id: 'neon-boombox', label: '霓虹 · 录音机', inputs: { subject: 'sample:boombox' }, parameters: { [FORM]: form, 'neon.lights': 'cool', 'palette.preset': 'night-brass' } },
]

const TUBES: Record<Exclude<Lights, 'accent'>, string[]> = {
  mix: ['#FF3B5C', '#FFB02E', '#3BE1FF', '#7CFF6B', '#FF6BD6', '#FFF1D0'],
  warm: ['#FF3B5C', '#FFB02E', '#FF7A2E', '#FFF1D0', '#FF6BD6'],
  cool: ['#3BE1FF', '#5C8BFF', '#6BFFD0', '#B58CFF', '#E4F4FF'],
}

/** How bright the lamp that waits at `turn` burns: a dark window as wide as `off` goes round once while `blink` runs from 0 to 1. */
export function brightness(turn: number, blink: number, off: number) {
  if (off <= 0) return 1
  const at = (((turn - blink) % 1) + 1) % 1
  const edge = Math.min(0.03, off / 3)
  return 1 - smoothstep(0, edge, at) * (1 - smoothstep(off - edge, off, at))
}

export function draw(scene: Scene) {
  const { request, subject, book, area } = scene
  const { parameters, canvas, palette, seed, seedBlend } = request
  const { inBand } = sceneArea(canvas)
  const count = Math.round(num(parameters['neon.count'], 24))
  const off = num(parameters['neon.off'], 0.16)
  const blink = num(parameters['neon.blink'], 0)
  const glow = num(parameters['neon.glow'], 0.6)
  const lights = pick(parameters['neon.lights'], LIGHTS, 'mix')
  const colours = signColours('palette', palette, subject)
  const accents = [palette.accent, palette.secondary ?? palette.accent].map((colour) => mix(colour, '#FFFFFF', 0.25))
  const tubes = lights === 'accent' ? [accents[0], accents[1], '#FFF1D0'] : TUBES[lights]
  const night = mix(colours.dark, '#0B0A0F', 0.7)
  const plate = mix(night, '#FFFFFF', 0.04)
  const dead = mix(night, '#FFFFFF', 0.26)
  const unit = Math.sqrt(area.w * area.h)
  const px = unit / 1789

  const wall = (own: number, prefix: string): Drawn => {
    const cells = splitArea(area, { count, skew: 0.75, minSide: unit * 0.073, structureSeed: own, seed: own })
    const gap = 7 * px
    const inset = (r: Rect, by: number) => ({ x: r.x + by, y: r.y + by, w: r.w - by * 2, h: r.h - by * 2 })
    // The names are set as on a painted wall, in a smaller box, so the tube frame has room round them.
    const plates = cells.map((cell) => ({ ...cell, ...inset(cell, gap) }))
    const inner = plates.map((cell) => {
      const by = Math.min(cell.w, cell.h) * 0.1 + 6 * px
      const small = inset(cell, by)
      return { ...cell, ...small, ref: small }
    })
    const plans = planSigns([...inner].sort((a, b) => a.node - b.node), book, { ...request, seed: own, seedBlend: undefined }, own, colours, 'none', 'mix')
    const drawn = signRuns(plans)
    const shapes = new Map<number, string>()
    let glyphCount = 0
    for (const run of drawn?.runs ?? []) {
      const d = run.glyphs.map((glyph) => sendGlyph(run.font.outline(glyph.char)?.commands ?? [], glyph, (x, y) => [x, y])).join('')
      shapes.set(run.plan.cell.node, (shapes.get(run.plan.cell.node) ?? '') + d)
      glyphCount += run.glyphs.length
    }
    let defs = ''
    let [ground, dark] = ['', '']
    const lit: { id: string; colour: string; light: number }[] = []
    let used = -1
    plates.forEach((cell) => {
      ground += `<rect x="${fmt(cell.x)}" y="${fmt(cell.y)}" width="${fmt(cell.w)}" height="${fmt(cell.h)}" fill="${plate}" />`
      const letters = shapes.get(cell.node)
      if (!letters) return
      const [colourDraw, frameDraw, framed, turn] = nodeDraws(own, undefined, cell.node, 5, 4)
      const light = brightness(turn, blink, off)
      // Never the colour of the board drawn before.
      const step = Math.floor(colourDraw * (tubes.length - 1))
      used = used < 0 ? Math.floor(colourDraw * tubes.length) : (used + 1 + step) % tubes.length
      const add = (kind: string, d: string, colour: string) => {
        const id = `${prefix}n${kind}${cell.node}`
        defs += `<path id="${id}" d="${d}" />`
        dark += `<use href="#${id}" />`
        if (light > 0) lit.push({ id, colour, light })
      }
      add('t', letters, tubes[used])
      const e = inset(cell, 12 * px)
      if (framed < 0.75) add('f', `M${fmt(e.x)} ${fmt(e.y)}h${fmt(e.w)}v${fmt(e.h)}h${fmt(-e.w)}Z`, tubes[(used + 1 + Math.floor(frameDraw * (tubes.length - 1))) % tubes.length])
    })
    const layer = (width: number, strength: number, core = false) => lit.map(({ id, colour, light }) => `<use href="#${id}" stroke="${core ? '#FFFFFF' : colour}" stroke-width="${fmt(width * px)}" opacity="${fmt(strength * light, 3)}" />`).join('')
    const halo = glow > 0 ? `<g filter="url(#sw-far)">${layer(14 + 20 * glow, glow * 1.2 > 1 ? 1 : glow * 1.2)}</g><g filter="url(#sw-near)">${layer(12, Math.min(1, glow * 1.5))}</g>` : ''
    return {
      defs,
      body: `<rect x="${fmt(area.x)}" y="${fmt(area.y)}" width="${fmt(area.w)}" height="${fmt(area.h)}" fill="${night}" />${ground}<g fill="none" stroke-linejoin="round"><g stroke="${dead}" stroke-width="${fmt(5 * px)}">${dark}</g>${halo}${layer(7, 1)}${layer(2.6, 0.9, true)}</g>`,
      stats: { signs: plans.length, boards: plans.length, cells: cells.length, glyphCount, maxStretch: Number((drawn?.maxStretch ?? 1).toFixed(2)), colours: tubes.length, songSigns: plans.filter(({ song }) => song).length, lit: lit.filter(({ light }) => light > 0.5).length },
    }
  }
  const signs = betweenSeeds(seed, seedBlend, wall, (t) => ({ x: area.x, y: area.y + area.h * (1 - t), w: area.w, h: area.h * t }), 'sw-next')

  const filter = (id: string, by: number) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="${fmt(area.x)}" y="${fmt(area.y)}" width="${fmt(area.w)}" height="${fmt(area.h)}"><feGaussianBlur stdDeviation="${fmt(by * px)}" /></filter>`
  let defs = filter('sw-near', 9) + filter('sw-far', 34)
  let front = ''
  if (subject) {
    const { room } = scene
    const size = num(parameters['neon.size'], 0.72)
    const at = stand(subject, area.w * size, Math.min(area.h * size * 0.8, room.h), area.x + area.w / 2, room.y + room.h / 2, 'middle')
    // Its own dark behind it keeps it off the tubes; their light falls on it from both sides.
    defs += `${filter('sw-hush', 30)}<linearGradient id="sw-light"><stop offset="0.05" stop-color="${tubes[0]}" stop-opacity="0.5" /><stop offset="0.45" stop-color="${tubes[0]}" stop-opacity="0" /><stop offset="0.55" stop-color="${tubes[2 % tubes.length]}" stop-opacity="0" /><stop offset="0.95" stop-color="${tubes[2 % tubes.length]}" stop-opacity="0.5" /></linearGradient>`
    const { image } = subject
    front = `<g filter="url(#sw-hush)" opacity="0.85"><g transform="${at.transform}"><path d="${subject.path}" fill-rule="evenodd" fill="${night}" /></g></g><g transform="${at.transform}"><use href="#sw-cut" /><g clip-path="url(#sw-subject)" opacity="0.6"><rect width="${image.width}" height="${image.height}" fill="url(#sw-light)" /></g></g>`
  }
  return finish(scene, signs, front, inBand, defs)
}

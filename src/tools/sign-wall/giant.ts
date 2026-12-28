import type { ParameterDefinition } from '../../engine/parameterSchema'
import type { Rect } from '../image-stretch/engine'
import type { ResolvedSubject } from '../mask'
import type { ToolLoop, ToolPreset } from '../types'
import { planSigns, renderSigns } from './boards'
import { contrast, hexToRgb, signColours, subjectColours, type SignColours } from './colours'
import { nodeDraws, splitArea } from './layout'
import { betweenSeeds, sceneArea, type Drawn } from '../seedSwap'
import { finish, fmt, FORM, num, pick, signFont, SOURCE_LABELS, SOURCES, stand, type Scene } from './scene'
import { fitLine, renderPlaced } from './text'

/* One board with the subject's own word takes most of the page, and a crowd of tiny ones packs what is left. */

const form = 'giant'

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'giant.share', form, kind: 'range', label: '巨牌多大 Share', hint: '最大的那块招牌占画面几成。', min: 0.3, max: 0.9, step: 0.01, defaultValue: 0.68 },
  { id: 'giant.count', form, kind: 'range', label: '小招牌数 Signs', hint: '旁边挤着几块小招牌。', min: 8, max: 90, step: 1, defaultValue: 43 },
  { id: 'giant.size', form, kind: 'range', label: '主体大小 Size', hint: '主体在巨牌上多大。', min: 0.2, max: 1, step: 0.01, defaultValue: 0.66 },
  { id: 'giant.colour', form, kind: 'select', label: '颜色 Colours', hint: '招牌底色从哪来。巨牌会挑一个跟主体分得开的颜色。', options: SOURCES, optionLabels: SOURCE_LABELS, defaultValue: 'street' },
]

export const LOOP: ToolLoop = { parameterId: 'giant.share', to: 0.36 }

export const PRESETS: ToolPreset[] = [
  { id: 'giant-pepper', label: '巨型招牌 · 辣椒', inputs: { subject: 'sample:red-pepper' }, parameters: { [FORM]: form, 'palette.preset': 'studio-white' } },
  { id: 'giant-camera', label: '巨型招牌 · 相机', inputs: { subject: 'sample:camera' }, parameters: { [FORM]: form, 'palette.preset': 'studio-white' } },
]

function apart(a: string, b: string) {
  const [x, y] = [hexToRgb(a), hexToRgb(b)]
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
}

/** A strong pair for the giant board: letters that read on it, on a ground the subject stands out from. */
export function giantPair({ grounds, light, dark }: SignColours, subject: ResolvedSubject | undefined, draw: number) {
  const own = subject ? subjectColours(subject) : []
  const pairs = grounds.flatMap((ground) => {
    const clear = own.length ? own.reduce((sum, colour) => sum + apart(ground, colour), 0) / own.length : 200
    const [r, g, b] = hexToRgb(ground)
    const vivid = Math.max(r, g, b) - Math.min(r, g, b)
    return [...grounds, light, dark].filter((ink) => contrast(ground, ink) >= 3.2).map((ink) => ({ ground, ink, score: clear + vivid * 0.7 }))
  })
  if (!pairs.length) return { ground: dark, ink: light }
  const best = [...new Set(pairs.sort((a, b) => b.score - a.score).map(({ ground }) => ground))].slice(0, 3)
  const of = pairs.filter(({ ground }) => ground === best[Math.floor(draw * best.length)])
  // Two boards in three carry a coloured word where one reads on the ground.
  const coloured = of.filter(({ ink }) => ink !== light && ink !== dark && contrast(ink, '#000000') > 1.5)
  const from = coloured.length && (draw * 7.13) % 1 < 0.67 ? coloured : of
  return from[Math.floor(((draw * 31.7) % 1) * from.length)]
}

export function draw(scene: Scene) {
  const { request, subject, book, area, room } = scene
  const { parameters, canvas, palette, seed, seedBlend } = request
  const { inBand } = sceneArea(canvas)
  const share = Math.min(0.9, Math.max(0.3, num(parameters['giant.share'], 0.68)))
  const count = Math.round(num(parameters['giant.count'], 43))
  const colours = signColours(pick(parameters['giant.colour'], SOURCES, 'street'), palette, subject)
  const unit = Math.sqrt(area.w * area.h)
  // The strip along the foot is about twice as deep as the one down the side is wide.
  const split = (part: number) => {
    const least = Math.min(area.w, area.h)
    let [low, high] = [0, 1]
    for (let step = 0; step < 30; step += 1) {
      const t = (low + high) / 2
      const left = (area.w - t * least * 0.4) * (area.h - t * least * 0.8)
      if (left > part * area.w * area.h) low = t
      else high = t
    }
    const [side, foot] = [low * least * 0.4, low * least * 0.8]
    return {
      board: { x: area.x + side, y: area.y, w: area.w - side, h: area.h - foot },
      side: { x: area.x, y: area.y, w: side, h: area.h },
      foot: { x: area.x + side, y: area.y + area.h - foot, w: area.w - side, h: foot },
    }
  }
  const now = split(share)
  // What the small boards say and how the word stands is settled on one fixed share, so nothing flips while it moves.
  const fixed = split(0.68)
  const word = book.subject
  const letters = Array.from(word).length
  const upright = Math.abs(Math.log(fixed.board.w / (fixed.board.h / letters))) < Math.abs(Math.log(fixed.board.w / letters / fixed.board.h))
  const sideShare = Math.round((count * fixed.side.w * fixed.side.h) / (fixed.side.w * fixed.side.h + fixed.foot.w * fixed.foot.h))

  const wall = (own: number, prefix: string): Drawn => {
    const strip = (at: 'side' | 'foot', boards: number, lane: number) => {
      const own8 = own * 8 + lane
      const cells = splitArea(fixed[at], { count: Math.max(2, boards), skew: 0.5, minSide: unit * 0.034, structureSeed: own8, seed: own8 }, now[at])
      const plans = planSigns([...cells].sort((a, b) => a.node - b.node), book, { ...request, seed: own8, seedBlend: undefined }, own8, colours, 'hours', 'mix')
      return { cells, plans, signs: renderSigns(plans, `${prefix}${lane}`) }
    }
    const strips = [strip('side', sideShare, 0), strip('foot', count - sideShare, 1)]
    const { ground, ink } = giantPair(colours, subject, nodeDraws(own, undefined, 1, 6, 1)[0])
    const { board } = now
    const pad = Math.min(board.w, board.h) * 0.035
    const inner: Rect = { x: board.x + pad, y: board.y + pad, w: board.w - pad * 2, h: board.h - pad * 2 }
    const font = signFont()
    const big = font ? renderPlaced([{ fill: ink, face: 'noto', font, glyphs: fitLine(font, word, inner, upright) }], `${prefix}g`) : { defs: '', body: '', glyphCount: 0 }
    const plans = strips.flatMap((item) => item.plans)
    return {
      defs: strips.map(({ signs }) => signs.defs).join('') + big.defs,
      body: `${strips.map(({ signs }) => signs.grounds + signs.body).join('')}<rect x="${fmt(board.x)}" y="${fmt(board.y)}" width="${fmt(board.w)}" height="${fmt(board.h)}" fill="${ground}" />${big.body}`,
      stats: {
        signs: plans.length + 1,
        boards: plans.length + 1,
        cells: strips.reduce((sum, { cells }) => sum + cells.length, 1),
        glyphCount: strips.reduce((sum, { signs }) => sum + signs.glyphCount, big.glyphCount),
        maxStretch: Number(Math.max(...strips.map(({ signs }) => signs.maxStretch)).toFixed(2)),
        colours: new Set(plans.map((plan) => plan.ground)).size,
        songSigns: plans.filter(({ song }) => song).length,
      },
    }
  }
  const signs = betweenSeeds(seed, seedBlend, wall, (t) => ({ x: area.x, y: area.y + area.h * (1 - t), w: area.w, h: area.h * t }), 'sw-next')

  let front = ''
  if (subject) {
    const size = num(parameters['giant.size'], 0.66)
    const { board } = now
    const at = stand(subject, board.w * size, Math.min(board.h * size, room.h), board.x + board.w / 2, board.y + board.h * 0.52, 'middle')
    front = `<g transform="${at.transform}"><use href="#sw-cut" /></g>`
  }
  return finish(scene, signs, front, inBand)
}

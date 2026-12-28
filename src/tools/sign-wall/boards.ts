import { getGlyphFont, type GlyphFace, type GlyphFont } from '../glyph-fill/font'
import type { Rect } from '../image-stretch/engine'
import type { ToolRunRequest } from '../types'
import { textColour, type signColours } from './colours'
import { nodeDraws, type SignCell } from './layout'
import { pickName, subLineText, type NameBook, type SubLine } from './names'
import { fitLine, renderPlaced, type PlacedGlyph, type PlacedRun } from './text'

/* The boards of a wall: what each says, in which colours, and how its letters fill it. Every form of the tool uses them. */

export const TYPES = ['mix', 'sans', 'song'] as const
export type SignType = (typeof TYPES)[number]
/** Share of the boards painted in 宋体 when the wall mixes faces, as the reference walls do. */
const SONG_SHARE = 0.38

function fmt(value: number, digits = 2) {
  return Number(value.toFixed(digits)).toString()
}

function touches(a: Rect, b: Rect) {
  const eps = 0.5
  const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > eps
  const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > eps
  return (overlapY && (Math.abs(a.x + a.w - b.x) < eps || Math.abs(b.x + b.w - a.x) < eps)) || (overlapX && (Math.abs(a.y + a.h - b.y) < eps || Math.abs(b.y + b.h - a.y) < eps))
}

export interface SignPlan {
  cell: SignCell
  ground: string
  name: string
  vertical: boolean
  rows: number
  nameRect: Rect
  sub?: { text: string; rect: Rect; band?: string }
  ink: string
  subInk: string
  /** 宋体 boards set the name in Noto Serif SC Black and the small line in the serif italic. */
  song: boolean
}

interface NameOption {
  vertical: boolean
  rows: number
  length: number
}

const OPTIONS: NameOption[] = [
  ...[2, 3, 4, 5, 6, 7, 8].map((length) => ({ vertical: false, rows: 1, length })),
  ...[4, 6, 8].map((length) => ({ vertical: false, rows: 2, length })),
  ...[2, 3, 4, 5, 6, 7].map((length) => ({ vertical: true, rows: 1, length })),
]

/**
 * Picks how a name sits in its board: one line, two lines or a vertical column, and how many
 * characters, so each character's box comes closest to this board's taste for condensed or
 * extended letters (`bias`, width / height). The stretch then makes it fit exactly.
 */
function chooseName(book: NameBook, inner: Rect, nameRect: Rect, bias: number) {
  let best: { option: NameOption; score: number } | undefined
  for (const option of OPTIONS) {
    if (!book.byLength.get(option.length)?.length) continue
    const rect = option.vertical ? inner : nameRect
    const perLine = option.vertical ? 1 : Math.ceil(option.length / option.rows)
    const charW = option.vertical ? rect.w : rect.w / perLine
    const charH = option.vertical ? rect.h / option.length : rect.h / option.rows
    const score = Math.abs(Math.log(charW / charH) - Math.log(bias)) + (option.vertical ? 0.2 : 0) + (option.rows > 1 ? 0.7 : 0)
    if (!best || score < best.score) best = { option, score }
  }
  return best?.option
}

export function planSigns(cells: SignCell[], book: NameBook, request: ToolRunRequest, structureSeed: number, colours: ReturnType<typeof signColours>, sub: SubLine, type: SignType) {
  const used = new Set<string>()
  const plans: SignPlan[] = []
  const minSub = request.canvas.width * 0.045
  for (const cell of cells) {
    // Every choice here is discrete (colour, name, layout of the name, small line), so it reads
    // the structure seed's draws and the board's reference rect; only the drawn rect and the
    // small-line height move with the seed axis. A choice made from the moving rect would
    // flicker as it crossed its thresholds.
    const d = nodeDraws(structureSeed, undefined, cell.node, 1, 8)
    const [subDraw] = nodeDraws(request.seed, request.seedBlend, cell.node, 2, 1)
    const inset = (rect: Rect) => {
      const pad = Math.max(2, Math.min(rect.w, rect.h) * 0.04)
      return { x: rect.x + pad, y: rect.y + pad, w: rect.w - pad * 2, h: rect.h - pad * 2 }
    }
    const refInner = inset(cell.ref)
    const inner = inset(cell)
    if (refInner.w < 4 || refInner.h < 4 || inner.w < 2 || inner.h < 2) continue

    // Ground: the drawn colour, stepped on until it differs from every board it touches.
    const neighbours = new Set(plans.filter((plan) => touches(plan.cell.ref, cell.ref)).map((plan) => plan.ground))
    let index = Math.floor(d[0] * colours.grounds.length)
    for (let step = 0; step < colours.grounds.length && neighbours.has(colours.grounds[index % colours.grounds.length]); step += 1) index += 1
    const ground = colours.grounds[index % colours.grounds.length]

    const refShare = 0.24
    const hasSub = sub !== 'none' && refInner.h * refShare > minSub * 0.6 && refInner.w > refInner.h * 0.8
    const nameArea = (rect: Rect, share: number) => (hasSub ? { x: rect.x, y: rect.y, w: rect.w, h: rect.h * (1 - share) - rect.h * 0.035 } : rect)
    // Most boards squeeze their letters tall; some stretch them wide.
    const bias = Math.exp(Math.log(0.28) + d[2] ** 1.3 * (Math.log(2.4) - Math.log(0.28)))
    const option = chooseName(book, refInner, nameArea(refInner, refShare), bias)
    if (!option) continue
    const name = pickName(book, option.length, d[3], used)
    if (!name) continue
    used.add(name)
    const subShare = 0.2 + subDraw * 0.08
    const nameRect = nameArea(inner, subShare)

    const ink = textColour(ground, colours, d[1])
    let subPlan: SignPlan['sub']
    let subInk = ink
    if (hasSub && !option.vertical) {
      const rect = { x: inner.x, y: inner.y + inner.h * (1 - subShare), w: inner.w, h: inner.h * subShare }
      // A third of the boards carry the small line on its own band, like a painted strip.
      if (d[7] > 0.66) {
        const bandGround = colours.grounds.find((colour, i) => i >= Math.floor(d[7] * colours.grounds.length) && colour !== ground) ?? colours.light
        subInk = textColour(bandGround, colours, 0)
        subPlan = { text: subLineText(sub, d[4], d[5]), rect, band: bandGround }
      } else {
        subPlan = { text: subLineText(sub, d[4], d[5]), rect }
      }
    }
    const song = type === 'song' || (type === 'mix' && d[6] < SONG_SHARE)
    plans.push({ cell, ground, name, vertical: option.vertical, rows: option.rows, nameRect: option.vertical ? inner : nameRect, sub: subPlan, ink, subInk, song })
  }
  return plans
}

/** The boards' plain rects and the lines of letters on them, in the wall's own coordinates; undefined until the font is there. */
export function signRuns(plans: SignPlan[]) {
  const sans = getGlyphFont('noto')
  if (!sans) return undefined
  // The serif faces load on demand; until they arrive their boards draw in the sans.
  const faces: Record<Extract<GlyphFace, 'noto' | 'song' | 'italic'>, GlyphFont> = {
    noto: sans,
    song: getGlyphFont('song', true) ?? sans,
    italic: getGlyphFont('italic', true) ?? sans,
  }
  const grounds: { plan: SignPlan; rect: Rect; fill: string }[] = []
  const runs: (PlacedRun & { plan: SignPlan })[] = []
  let maxStretch = 1
  const track = (glyphs: PlacedGlyph[]) => {
    for (const glyph of glyphs) maxStretch = Math.max(maxStretch, glyph.sx / glyph.sy, glyph.sy / glyph.sx)
    return glyphs
  }
  for (const plan of plans) {
    const { cell } = plan
    grounds.push({ plan, rect: cell, fill: plan.ground })
    const chars = Array.from(plan.name)
    const face = plan.song ? 'song' : 'noto'
    const font = faces[face]
    const subFace = plan.song ? 'italic' : 'noto'
    if (plan.vertical) {
      runs.push({ plan, fill: plan.ink, face, font, glyphs: track(fitLine(font, plan.name, plan.nameRect, true)) })
    } else if (plan.rows === 1) {
      runs.push({ plan, fill: plan.ink, face, font, glyphs: track(fitLine(font, plan.name, plan.nameRect)) })
    } else {
      const per = Math.ceil(chars.length / plan.rows)
      const gap = plan.nameRect.h * 0.04
      const h = (plan.nameRect.h - gap * (plan.rows - 1)) / plan.rows
      for (let row = 0; row < plan.rows; row += 1) {
        const text = chars.slice(row * per, row * per + per).join('')
        const rect = { x: plan.nameRect.x, y: plan.nameRect.y + row * (h + gap), w: plan.nameRect.w, h }
        runs.push({ plan, fill: plan.ink, face, font, glyphs: track(fitLine(font, text, rect)) })
      }
    }
    if (plan.sub) {
      const { rect } = plan.sub
      if (plan.sub.band) {
        const pad = (cell.w - rect.w) / 2
        const top = rect.y - pad * 0.5
        grounds.push({ plan, rect: { x: cell.x, y: top, w: cell.w, h: cell.y + cell.h - top }, fill: plan.sub.band })
      }
      runs.push({ plan, fill: plan.subInk, face: subFace, font: faces[subFace], glyphs: track(fitLine(faces[subFace], plan.sub.text, rect)) })
    }
  }
  return { grounds, runs, maxStretch }
}

export function renderSigns(plans: SignPlan[], idPrefix: string) {
  const drawn = signRuns(plans)
  if (!drawn) return { grounds: '', defs: '', body: '', glyphCount: 0, maxStretch: 1 }
  const bleed = 0.6
  // A board runs a hair under its neighbours; the strip its small line stands on does not.
  const grounds = drawn.grounds.map(({ plan, rect, fill }) => {
    const over = rect === plan.cell ? bleed : 0
    return `<rect x="${fmt(rect.x - over / 2)}" y="${fmt(rect.y - over / 2)}" width="${fmt(rect.w + over)}" height="${fmt(rect.h + over)}" fill="${fill}" />`
  })
  const text = renderPlaced(drawn.runs, idPrefix)
  return { grounds: grounds.join(''), defs: text.defs, body: text.body, glyphCount: text.glyphCount, maxStretch: drawn.maxStretch }
}

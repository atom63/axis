import { getFace, type FaceName } from '../layout/face'
import type { Rect } from '../image-stretch/engine'
import type { ResolvedSubject } from '../mask'
import type { ToolRunRequest } from '../types'
import type { Facts } from './facts'
import { TextKit, type TextOptions } from './text'

/** What the small type is set on: around the subject, on a full sheet, beside its parts, or on labels stuck to it. */
export const FORM = 'micro.form'

export function num(value: unknown, fallback: number) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function fmt(value: number, digits = 2) {
  return Number(value.toFixed(digits)).toString()
}

export const pad = (value: number, length: number) => String(Math.round(value)).padStart(length, '0')
export const percent = (share: number) => (Math.min(0.999, share) * 100).toFixed(1)

/** What the full-page forms set with: narrow figures and capitals and a wide 黑体 at display size, the label faces below. */
export const FACES: FaceName[] = ['bebas', 'hanWide', 'hanText', 'hanTextBold', 'hanTextLight']

export interface Kits {
  big: TextKit
  small: TextKit
}

export function kits(): Kits | undefined {
  const [bebas, wide, mono, monoBold, monoLight, hanText, hanTextBold, hanTextLight] = (['bebas', 'hanWide', 'mono', 'monoBold', 'monoLight', 'hanText', 'hanTextBold', 'hanTextLight'] as const).map(getFace)
  if (!bebas || !wide || !mono || !monoBold || !monoLight || !hanText) return undefined
  return {
    big: new TextKit({ regular: bebas, bold: bebas, light: bebas, hanDisplay: wide, displayFrom: 0 }),
    small: new TextKit({ regular: mono, bold: monoBold, light: monoLight, hanDisplay: wide, hanText, hanTextBold, hanTextLight, displayFrom: Infinity }),
  }
}

export interface Names {
  /** In Chinese, or as it was typed. */
  zh: string
  /** In capitals, for a headline: as it was typed, or the sample's English name. */
  title: string
  /** Off when the caption is switched off, and under a lockup, which has a title of its own. */
  shown: boolean
}

export interface Scene {
  request: ToolRunRequest
  subject: ResolvedSubject
  names: Names
  kits: Kits
  /** What the picture covers, and the same less the page's margins. */
  area: Rect
  room: Rect
  /** Measured with the photo at its own size, so every point and length is in its pixels. */
  facts: Facts
}

/** The subject's box in photo pixels. */
export function subjectBox({ mask, scale }: ResolvedSubject): Rect {
  const { bbox } = mask
  return { x: bbox.x * scale, y: bbox.y * scale, w: bbox.w * scale, h: bbox.h * scale }
}

/** The first and the last pixel of the subject on a row of the photo, in photo pixels. */
export function spanAt({ mask, scale }: ResolvedSubject, y: number): [number, number] | undefined {
  const row = Math.floor(y / scale)
  if (row < 0 || row >= mask.height) return undefined
  const solid = (x: number) => mask.alpha[row * mask.width + x] >= 0.5
  let from = 0
  while (from < mask.width && !solid(from)) from += 1
  if (from === mask.width) return undefined
  let to = mask.width - 1
  while (!solid(to)) to -= 1
  return [from * scale, (to + 1) * scale]
}

/** One line of text, set smaller where it is wider than its place. */
export function line(kit: TextKit, text: string, x: number, y: number, size: number, room: number, options: TextOptions = {}) {
  const wide = kit.width(text, size, options)
  return kit.draw(text, x, y, wide > room ? (size * room) / wide : size, options)
}

/** How far from its own proportions display type is stretched to fill a box. */
const STRETCH = { least: 0.72, latin: 2.2, han: 1.35 }

/** One line of display type, its ink stretched to a box as far as its letters take it, and standing on the box's foot. */
export function fill(kit: TextKit, text: string, box: Rect, align: 'start' | 'end' = 'start') {
  const ink = kit.ink(text, 0, 0, 1000)
  if (!ink.w || !ink.h) return { svg: '', box: { ...box, h: 0 } }
  let sx = box.w / ink.w
  let sy = box.h / ink.h
  sx = Math.min(sx, sy * (/[\u3400-\u9fff]/.test(text) ? STRETCH.han : STRETCH.latin))
  sy = Math.min(sy, sx / STRETCH.least)
  const [w, h] = [ink.w * sx, ink.h * sy]
  const x = align === 'start' ? box.x : box.x + box.w - w
  const y = box.y + box.h - h
  return { svg: `<g transform="translate(${fmt(x - ink.x * sx)} ${fmt(y - ink.y * sy)}) scale(${fmt(sx, 5)} ${fmt(sy, 5)})">${kit.draw(text, 0, 0, 1000)}</g>`, box: { x, y, w, h } }
}

export const rect = (x: number, y: number, w: number, h: number, paint = '') => (w > 0 && h > 0 ? `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}"${paint} />` : '')

/** Bars that stand for a run of digits, a wide and a narrow one to each, filling a box. */
export function bars(digits: string, { x, y, w, h }: Rect) {
  const widths = [1, 1, 1, 1, ...Array.from(digits).flatMap((digit) => [1 + (Number(digit) % 4), 1 + (Number(digit) % 3), 4 - (Number(digit) % 4), 1 + ((Number(digit) + 1) % 3)]), 3, 1, 1]
  const unit = w / widths.reduce((sum, wide) => sum + wide, 0)
  let at = x
  let d = ''
  widths.forEach((wide, i) => {
    if (i % 2 === 0) d += `M${fmt(at)} ${fmt(y)}h${fmt(wide * unit)}v${fmt(h)}h${fmt(-wide * unit)}Z`
    at += wide * unit
  })
  return `<path d="${d}" />`
}

/** The tones of the subject, dark to light, as columns that stand on the box's foot. */
export function toneBars(tones: number[], { x, y, w, h }: Rect) {
  const step = w / (tones.length - 0.28)
  return tones.map((tone, i) => rect(x + i * step, y + h - Math.max(h * 0.015, tone * h), step * 0.72, Math.max(h * 0.015, tone * h))).join('')
}

export const cut = (transform: string) => `<g transform="${transform}"><use href="#mg-cut" /></g>`

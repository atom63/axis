import type { ResolvedSubject } from '../mask'
import type { ToolRunRequest } from '../types'
import type { Rect } from './engine'

/** Which way the photo is pulled. */
export const FORM = 'stretch.form'

export function num(value: unknown, fallback: number) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function fmt(value: number, digits = 2) {
  return Number(value.toFixed(digits)).toString()
}

/** The subject's box in photo pixels. */
export function subjectBox(subject: ResolvedSubject): Rect {
  const { bbox } = subject.mask
  const k = subject.scale
  return { x: bbox.x * k, y: bbox.y * k, w: bbox.w * k, h: bbox.h * k }
}

/** The cut-out photo as `#is-cut`, in photo pixels. */
export function cutDefs(subject: ResolvedSubject) {
  const { image } = subject
  return `<image id="is-src" width="${image.width}" height="${image.height}" preserveAspectRatio="none" href="${subject.href}" />
<clipPath id="is-subject" clipPathUnits="userSpaceOnUse"><path clip-rule="evenodd" d="${subject.path}" /></clipPath>
<g id="is-cut" clip-path="url(#is-subject)"><use href="#is-src" /></g>`
}

/** A box of the cut-out drawn into a box of the page. A source half a pixel thin comes out as a pull. */
export function piece(from: Rect, to: Rect) {
  if (to.w <= 0 || to.h <= 0) return ''
  return `<svg x="${fmt(to.x)}" y="${fmt(to.y)}" width="${fmt(to.w)}" height="${fmt(to.h)}" viewBox="${fmt(from.x)} ${fmt(from.y)} ${fmt(from.w)} ${fmt(from.h)}" preserveAspectRatio="none"><use href="#is-cut" /></svg>`
}

export function page({ canvas, palette }: ToolRunRequest, defs: string, body: string, label = 'Image stretch') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}" role="img" aria-label="${label}">
<defs>
${defs}
</defs>
<rect width="100%" height="100%" fill="${palette.background}" />
${body}
</svg>`
}

/** Whether the subject is there at a point in photo pixels. */
export function solidAt(subject: ResolvedSubject, x: number, y: number) {
  const { mask, scale } = subject
  const mx = Math.floor(x / scale)
  const my = Math.floor(y / scale)
  return mx >= 0 && my >= 0 && mx < mask.width && my < mask.height && mask.alpha[my * mask.width + mx] >= 0.5
}

/** The cut-out's colour at a point in photo pixels, with the backdrop taken out of its edge. */
export function colourAt(subject: ResolvedSubject, x: number, y: number) {
  const { width, height, data } = subject.pixels
  const px = Math.min(width - 1, Math.max(0, Math.round(x)))
  const py = Math.min(height - 1, Math.max(0, Math.round(y)))
  const at = (py * width + px) * 4
  return `#${[data[at], data[at + 1], data[at + 2]].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

export function photoStats(subject: ResolvedSubject, svg: string) {
  return { maskArea: Number(subject.mask.area.toFixed(3)), tolerance: subject.mask.tolerance, missingImage: 0, svgBytes: svg.length }
}

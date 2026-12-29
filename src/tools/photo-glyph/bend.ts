import type { GlyphOutline } from '../glyph-fill/font'
import type { PathCommand } from '../glyph-fill/outline'

/** What the characters do with the photo. */
export const FORM = 'photo.form'

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

type Box = GlyphOutline['bbox']

/**
 * The box of a character that is stretched to a shape: its ink, or the square it is set in where the ink is flat or thin.
 * Without it a 一, a dash or a full stop would fill the shape as a solid block.
 */
export function frameOf(bbox: Box, em: number, across = true): Box {
  const side = (from: number, to: number) => {
    const room = Math.max(0, em * 0.45 - (to - from))
    return room > em * 0.15 ? [from - em * 0.2 - room / 2, to + em * 0.2 + room / 2] : [from, to]
  }
  const [[x1, x2], [y1, y2]] = [across ? side(bbox.x1, bbox.x2) : [bbox.x1, bbox.x2], side(bbox.y1, bbox.y2)]
  return { x1, y1, x2, y2 }
}

/**
 * A character drawn through `place`, which says where each point of its own box (0..1 across, 0..1 down) goes on the page.
 * Its lines are taken in short steps, so a straight stroke bends as well. Undefined from `place` leaves the character out there.
 */
export function bend({ commands }: Pick<GlyphOutline, 'commands'>, bbox: Box, place: (u: number, v: number) => [number, number]) {
  const [w, h] = [bbox.x2 - bbox.x1, bbox.y2 - bbox.y1]
  const put = (x: number, y: number) => {
    const [px, py] = place((x - bbox.x1) / w, (y - bbox.y1) / h)
    return `${Number(px.toFixed(1))} ${Number(py.toFixed(1))}`
  }
  const step = Math.max(w, h) / 9
  let d = ''
  let at = { x: 0, y: 0 }
  let start = at
  const line = (x: number, y: number) => {
    const parts = Math.max(1, Math.ceil(Math.hypot(x - at.x, y - at.y) / step))
    for (let part = 1; part <= parts; part += 1) d += `L${put(at.x + ((x - at.x) * part) / parts, at.y + ((y - at.y) * part) / parts)}`
    at = { x, y }
  }
  for (const command of commands as Required<PathCommand>[]) {
    const { type, x, y, x1, y1, x2, y2 } = command
    if (type === 'M') {
      at = { x, y }
      start = at
      d += `M${put(x, y)}`
    } else if (type === 'L') line(x, y)
    else if (type === 'Z') {
      line(start.x, start.y)
      d += 'Z'
    } else {
      const from = at
      const parts = Math.max(3, Math.min(8, Math.ceil((Math.hypot(x1 - from.x, y1 - from.y) + Math.hypot(x - x1, y - y1)) / step) + 1))
      for (let part = 1; part <= parts; part += 1) {
        const t = part / parts
        const s = 1 - t
        const px = type === 'Q' ? s * s * from.x + 2 * s * t * x1 + t * t * x : s ** 3 * from.x + 3 * s * s * t * x1 + 3 * s * t * t * x2 + t ** 3 * x
        const py = type === 'Q' ? s * s * from.y + 2 * s * t * y1 + t * t * y : s ** 3 * from.y + 3 * s * s * t * y1 + 3 * s * t * t * y2 + t ** 3 * y
        d += `L${put(px, py)}`
      }
      at = { x, y }
    }
  }
  return d
}

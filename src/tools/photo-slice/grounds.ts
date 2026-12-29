import type { PaletteAxis } from '../../engine/types'
import type { ResolvedSubject } from '../mask'
import { hexToRgb, mix, subjectColours } from '../sign-wall/colours'

const apart = (a: string, b: string) => Math.hypot(...hexToRgb(a).map((channel, i) => channel - hexToRgb(b)[i]))
export const vivid = (colour: string) => Math.max(...hexToRgb(colour)) - Math.min(...hexToRgb(colour)) > 90

/** The colours in their order, without those too close to one before them. */
export function distinct(colours: (string | undefined)[], far: number) {
  const kept: string[] = []
  for (const colour of colours) if (colour && kept.every((other) => apart(colour, other) > far)) kept.push(colour)
  return kept
}

/** Colours for sheets that lie on one another: the palette's own, then the strong ones of the subject, no two of them close. */
export function groundsOf(palette: PaletteAxis['roles'], subject: ResolvedSubject, most = 4) {
  const { background, secondary, accent, ink } = palette
  return distinct([background, secondary, accent, ...subjectColours(subject).toReversed().filter(vivid), mix(background, '#ffffff', 0.6), ink], 90).slice(0, most)
}

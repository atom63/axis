/** What a draw may change. */
export const DRAWN_PARTS = ['layout', 'palette', 'paper', 'picture'] as const
export type DrawnPart = (typeof DRAWN_PARTS)[number]

const KEY = 'axis-studio:draw'
/** The picture's treatment is the hand's until it is let go. */
const FIRST: readonly DrawnPart[] = ['layout', 'palette', 'paper']

/** What a draw changes, as it was left. */
export function readDrawnParts(): readonly DrawnPart[] {
  try {
    const kept = window.localStorage.getItem(KEY)?.split(' ')
    const parts = DRAWN_PARTS.filter((part) => kept?.includes(part))
    return parts.length ? parts : FIRST
  } catch {
    return FIRST
  }
}

export function rememberDrawnParts(parts: readonly DrawnPart[]) {
  try {
    window.localStorage.setItem(KEY, parts.join(' '))
  } catch {
    // Private windows may refuse storage; the choice then lasts for this visit.
  }
}

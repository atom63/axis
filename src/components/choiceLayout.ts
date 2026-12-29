/** The most options that stand side by side, and the characters a row or a line of its own has room for beside them. */
const SHOWN = 4
const ROOM = { row: 40, line: 44 }
/** The characters an option's own margins are worth. */
const ITEM = 3

export const lengthOf = (text: string) => Array.from(text).reduce((sum, char) => sum + (char > '\u2e7f' ? 2 : 1), 0)

/** How a choice is laid out in a row: every option beside the label or under it, or a list that opens. A label that is not text is undefined. */
export function choiceLayout(label: string | undefined, options: { label: string; swatch?: string[] }[]): 'row' | 'line' | 'list' {
  if (options.length > SHOWN || options.some(({ swatch }) => swatch)) return 'list'
  const wide = options.reduce((sum, option) => sum + lengthOf(option.label) + ITEM, 0)
  if (wide + (label === undefined ? ROOM.row : lengthOf(label)) + ITEM <= ROOM.row) return 'row'
  return wide <= ROOM.line ? 'line' : 'list'
}

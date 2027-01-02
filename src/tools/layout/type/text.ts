import { isSymbol } from './symbols'
import { titlePieces } from '../titlePieces'
import { isCjk } from '../typeset'

/** The layer's four text fields, as the type posters read them. */
export interface TypeText {
  title: string
  subtitle: string
  /** The meta field without its date: the small text. */
  info: string
  /** A date or a time found in the meta field ("2026", "12.04 — 12.25"). */
  date: string
  body: string
  /** The largest sizes of the title and the subtitle, engine px: the posters of a series share one of each. */
  most?: { title: number; latin: number }
}

const DATE = /\d{4}|\d{1,2}[./:]\d{1,2}/

/** A phone number has a year's four figures, and is no date. */
export const PHONE = /(?<!\d)(?:\+\d{1,3}[-\s]?)?(?:\(?0?\d{2,4}\)?[-\s])\d{3,4}[-\s]?\d{4}(?!\d)|(?<!\d)1[3-9]\d{9}(?!\d)/u

/** Splits the meta field at its separators (· | ｜ /): the part with a date becomes the date line. That line is set in Latin faces, so a date written in Chinese (1月16日 18:00) stays with the small text. */
export function typeText(fields: { title: string; subtitle: string; body: string; meta: string }): TypeText {
  const parts = fields.meta
    .split(/\s*[·|｜/]\s*/u)
    .map((part) => part.trim())
    .filter(Boolean)
  const date = parts.find((part) => DATE.test(part) && ![...part].some(isCjk) && !PHONE.test(part)) ?? ''
  return { title: fields.title.trim(), subtitle: fields.subtitle.trim(), info: parts.filter((part) => part !== date).join('　'), date, body: fields.body.trim() }
}

/** Breaks Latin words into lines of at most `max` characters. */
function latinLines(text: string, max: number) {
  const lines: string[] = []
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1]
    if (last !== undefined && (last + ' ' + word).length <= max) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}

/**
 * The stepped poster's rows (编辑式 profile): the date behind an arrow, the subtitle in capitals, the title
 * in phrases, the small text behind circles, and the date again at the foot when there is one. One size
 * throughout; the hierarchy comes from where each row hangs.
 */
export function steppedRows(text: TypeText): string[] {
  const rows: string[] = []
  // A part that brings its own symbol keeps it; the poster adds one only where there is none.
  if (text.date) rows.push(isSymbol([...text.date][0]) ? text.date : `↘ ${text.date}`)
  rows.push(...latinLines(text.subtitle.toUpperCase(), 14))
  const chars = [...text.title.replace(/\s/g, '')].length
  if (chars) {
    const pieces = chars <= 6 ? [text.title] : titlePieces(text.title, Math.ceil(chars / 6))
    rows.push(...pieces)
  }
  const info = text.info.split('　').filter(Boolean)
  if (info.length) {
    let line = ''
    for (const raw of info) {
      const part = isSymbol([...raw][0]) ? raw : `○${raw}`
      const next = line ? `${line} ${part}` : part
      if (line && next.length > 16) {
        rows.push(line)
        line = part
      } else line = next
    }
    if (line) rows.push(line)
  }
  return rows.filter((row) => row.trim())
}

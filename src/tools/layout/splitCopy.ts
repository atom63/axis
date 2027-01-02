import type { LayoutText } from '../../page/types'
import { PHONE } from './type/text'

/*
 * One piece of copy, as it is pasted, parted into what the layout engine sets: the title, one line under it, the facts
 * (when, where, how much), and the running text. It goes by lines and by what a line says; no word is left out, so a line it cannot tell
 * lands with the small text, where it is seen and moved by hand.
 */

const HAN = /\p{Script=Han}/u
/** A line's length as it is seen: a Han character counts as two Latin ones. */
const wide = (text: string) => [...text].reduce((sum, char) => sum + (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff00-\uffef]/u.test(char) ? 2 : 1), 0)
/** Past this a line is running text whatever it says. */
const LONG = 60
/** Past this a title or a line under it is no line of its own. */
const SHORT = 40

const MONTHS = String.raw`(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?`
const DAY = new RegExp(String.raw`\d{4}\s*[-/.年]\s*\d{1,2}|(?<![\d.])\d{1,2}[./]\d{1,2}(?![\d.])|\d{1,2}\s*月(?:\s*\d{1,2}\s*[日号]?)?|\b${MONTHS}\s?\d{1,2}\b|\b\d{1,2}(?:st|nd|rd|th)?\s${MONTHS}(?![a-z])`, 'iu')
const HOUR = /(?<!\d)\d{1,2}[:：]\d{2}(?!\d)|\b\d{1,2}\s?[ap]m\b|周[一二三四五六日]|星期[一二三四五六日天]|\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b/iu
const LINK = /https?:\/\/|www\.|\S+@\S+\.\S+|\b[\w-]+\.(?:com|cn|net|org|io|art|co)\b|(?:^|\s)@\w+/iu
const PRICE = /[¥￥$€£]\s?\d|\d\s?(?:元|块|rmb|cny|usd)(?![a-z])|免费|免票|\bfree (?:entry|admission)\b/iu
const PLACE = /^(?:.*[路街道巷弄]\s?\d+\s?号|.*\d+\s?号[^，。]{0,8}|\d+\s[\w\s.]+(?:street|st\.?|road|rd\.?|avenue|ave\.?|lane))/iu
/** What a line says of itself. The words that name a part go; those that name a fact stay with it, but for when and where, which show it. */
const NAMED: [LayoutText, RegExp][] = [
  ['title', /^(?:主?标题|题目|活动名称|title|headline)\s*[:：]\s*/iu],
  ['subtitle', /^(?:副标题|英文名|英文标题|subtitle)\s*[:：]\s*/iu],
  ['body', /^(?:正文|简介|介绍|内容|文案|body|about|description)\s*[:：]\s*/iu],
  ['meta', /^(?:时间|日期|地点|地址|date|time|when|where|venue|place)\s*[:：]\s*/iu],
]
/** Any other short name before a colon says that a fact follows: 门票：60 元. */
const LABEL = /^[^\s:：，。,.]{1,8}\s?[:：]\s*\S/u
const SENTENCE = /[。！？!?…]["'”’）)]?$|[^.\d]\.$/u
/** Marks of a list or of Markdown at the head of a line, and those round words, say nothing here. */
const MARKS = /^(?:#{1,6}\s+|[-*•●▪◦]\s+|>\s+|\d{1,2}[.)、]\s+)/u
const plain = (line: string) => line.replace(MARKS, '').replace(/(\*\*|__)(.+?)\1/gu, '$2').trim()

/** What opens the copy is its title far more often than a fact, so there only figures say otherwise. */
export const isFact = (line: string, opens = false) => (!opens || /\d/u.test(line)) && [DAY, HOUR, PHONE, LINK, PRICE, PLACE, LABEL].some((mark) => mark.test(line))

interface Line {
  text: string
  /** Which paragraph it stands in. */
  block: number
  heading: boolean
  /** All the copy is one line, whose parts stand beside one another and not under it. */
  beside?: boolean
  part?: LayoutText
}

/** The parts of a line written in one go: 夜读 · 12.24 · 上海, or with wide spaces between. Marks between the figures of a date part nothing. */
const pieces = (line: string) => line.split(/\s*[·|｜•]\s*|\t+|\s{3,}|\u3000+/u).map((piece) => piece.trim()).filter(Boolean)

/** A Chinese title with its Latin name behind it on one line. One word may belong to the title. */
function bilingual(line: string): [string, string] | undefined {
  const [, han, latin] = /^([^A-Za-z]*\p{Script=Han}[^A-Za-z]*?)\s*[/／|—–-]?\s*([A-Z][A-Za-z'’&,.:!?\s-]{3,})$/u.exec(line) ?? []
  return latin && (/\s/.test(latin.trim()) || /\s$|[/／|—–-]\s*$/u.test(line.slice(0, line.length - latin.length))) ? [han.replace(/[/／|—–-]\s*$/u, '').trim(), latin.trim()] : undefined
}

/** The copy in the four fields the engine reads; one with nothing for it is empty. */
export function splitCopy(copy: string): Record<LayoutText, string> {
  let lines: Line[] = []
  copy.replace(/\r\n?/gu, '\n').split(/\n[^\S\n]*\n/u).forEach((paragraph, block) => {
    for (const raw of paragraph.split('\n')) {
      const text = plain(raw.trim())
      if (text) lines.push({ text, block, heading: /^#{1,6}\s/u.test(raw.trim()) })
    }
  })
  // All in one line: its sentences and what stands between its marks are the lines.
  if (lines.length === 1) {
    const [{ text }] = lines
    const parts = pieces(text)
    const said = parts.length > 1 ? parts : text.split(/(?<=[。！？])\s*|(?<=[a-z][.!?])\s+/u).filter(Boolean)
    const listed = said.length > 1 ? said : text.split(/[，,]\s*/u).filter(Boolean)
    // A comma parts facts, not the clauses of a sentence.
    lines = (said.length > 1 || (listed.some((one) => isFact(one)) && listed.every((one) => wide(one) <= SHORT)) ? (said.length > 1 ? said : listed) : [text]).map((part) => ({ text: part, block: 0, heading: false, beside: true }))
  }

  // A name on a line of its own is for what comes next: one line, and for the running text all of them up to another name.
  let under: LayoutText | undefined
  lines = lines.filter((line) => {
    const [part, name] = NAMED.find(([, one]) => one.test(line.text)) ?? []
    if (part && lines.length > 1 && !line.text.replace(name!, '')) {
      under = part
      return false
    }
    if (part) under = undefined
    else if (under) line.part = under
    if (under !== 'body') under = undefined
    return true
  })
  const [opening] = lines
  for (const line of lines) {
    if (line.part) continue
    const named = NAMED.find(([, name]) => name.test(line.text))
    if (named && line.text.replace(named[1], '')) [line.text, line.part] = [line.text.replace(named[1], ''), named[0]]
    else if (wide(line.text) > LONG && !pieces(line.text).every((piece) => wide(piece) <= SHORT)) line.part = 'body'
    else if (isFact(line.text, line === opening) && !(SENTENCE.test(line.text) && wide(line.text) > SHORT)) line.part = 'meta'
    else if (SENTENCE.test(line.text) && (wide(line.text) > SHORT / 2 || (line !== opening && line.text.endsWith('。')))) line.part = 'body'
  }

  const open = () => lines.filter(({ part, text }) => !part && wide(text) <= SHORT)
  const has = (part: LayoutText) => lines.some((line) => line.part === part)
  if (!has('title')) {
    // Without a line that could be one, the first of all is the title: a page needs one.
    const title = open().find(({ heading }) => heading) ?? open().find(({ text }) => /^《.+》$/u.test(text)) ?? open().at(0) ?? lines.at(0)
    if (title) {
      title.part = 'title'
      const [first, ...rest] = pieces(title.text)
      const both = bilingual(first)
      if (rest.length || both) {
        const at = lines.indexOf(title)
        lines.splice(at, 1, { ...title, text: both?.[0] ?? first }, ...(both ? [{ ...title, text: both[1], part: has('subtitle') ? ('meta' as const) : ('subtitle' as const) }] : []), ...rest.map((text): Line => ({ ...title, text, part: HAN.test(first) && !HAN.test(text) && !isFact(text) ? undefined : 'meta' })))
      }
    }
  }
  // A short line right over running text, away from the title, is the head of it.
  const titled = lines.find(({ part }) => part === 'title')?.block
  for (const [i, line] of lines.entries()) if (!line.part && line.block !== titled && lines[i + 1]?.part === 'body' && lines[i + 1].block === line.block) line.part = 'body'
  if (!has('subtitle')) {
    // A Latin line under a Chinese title is its name again; else the line that comes next.
    const at = lines.findIndex(({ part }) => part === 'title')
    const after = open().filter((line) => lines.indexOf(line) > at)
    const latin = HAN.test(lines[at]?.text ?? '') ? open().find(({ text }) => !HAN.test(text) && /[a-z]{3}/iu.test(text)) : undefined
    const next = latin ?? after.find(({ beside }) => !beside)
    if (next) next.part = 'subtitle'
  }

  const of = (part: LayoutText) => lines.filter((line) => (line.part ?? 'meta') === part)
  const facts = of('meta').flatMap(({ text }) => pieces(text))
  // The engine sets the first date large, so the day goes before the hours, and both before a number that only looks like one.
  const rank = (fact: string) => (PHONE.test(fact) || LINK.test(fact) ? 2 : DAY.test(fact) ? 0 : 1)
  const body = of('body').reduce((said, line, i, all) => said + (i ? (all[i - 1].block === line.block ? '\n' : '\n\n') : '') + line.text, '')
  return {
    title: of('title').map(({ text }) => text).join('\n'),
    subtitle: of('subtitle').map(({ text }) => text).join(' '),
    meta: facts.map((fact, i) => ({ fact, i })).sort((a, b) => rank(a.fact) - rank(b.fact) || a.i - b.i).map(({ fact }) => fact).join(' · '),
    body,
  }
}

import { breakStrength } from './phrases'

const HAN = /[\u3400-\u9fff\uf900-\ufaff]/u
const LATIN = /[A-Za-z0-9]/
const NO_START = new Set([...'，。、；：！？）」』》〉…'])
/** Opening brackets: never the end of a piece (clreq 行尾禁则). */
const NO_END = new Set([...'（「『《〈【〔'])

/** Splits a title into up to n pieces at word breaks, as even as the breaks allow. */
export function titlePieces(title: string, n: number): string[] {
  const text = title.trim()
  const chars = [...text]
  if (n <= 1 || chars.length < 2) return text ? [text] : []
  const cuts: { i: number; cost: number }[] = []
  // A title with Latin words breaks only at its spaces: a Han word beside them stays whole.
  const words = LATIN.test(text) && text.includes(' ')
  for (let i = 1; i < chars.length; i += 1) {
    if (words && chars[i - 1] !== ' ') continue
    if (LATIN.test(chars[i - 1]) && LATIN.test(chars[i])) continue
    if (chars[i] === ' ') continue
    if (NO_START.has(chars[i]) || NO_END.has(chars[i - 1])) continue
    const space = chars[i - 1] === ' '
    const strength = space ? 2 : breakStrength(text, i)
    if (strength >= 1 || HAN.test(chars[i - 1])) cuts.push({ i, cost: strength >= 1 ? 2 - Math.min(2, strength) : 4 })
  }
  const want = Math.min(n, cuts.length + 1)
  let best: number[] = []
  let bestCost = Infinity
  const choose = (from: number, picked: number[]) => {
    if (picked.length === want - 1) {
      const bounds = [0, ...picked.map((k) => cuts[k].i), chars.length]
      const lengths = bounds.slice(1).map((end, j) => chars.slice(bounds[j], end).join('').trim().length)
      const cost = Math.max(...lengths) - Math.min(...lengths) * 0.25 + picked.reduce((sum, k) => sum + 1.5 * cuts[k].cost, 0)
      if (cost < bestCost) [best, bestCost] = [picked.slice(), cost]
      return
    }
    for (let k = from; k < cuts.length; k += 1) choose(k + 1, [...picked, k])
  }
  choose(0, [])
  const bounds = [0, ...best.map((k) => cuts[k].i), chars.length]
  return bounds
    .slice(1)
    .map((end, j) => chars.slice(bounds[j], end).join('').trim())
    .filter(Boolean)
}

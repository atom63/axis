/*
 * Where each poster stands on the library's canvas. The canvas shows every poster several times, so that it has no
 * edge: a block of `COLUMNS` by `rows` places that repeats, in three parts with the same posters, each part lower than
 * the one before, so a poster and its copies are never near each other.
 */

/** Columns of a part; even, as every other column stands half a poster lower. */
const PART = 12
const PARTS = 3
export const COLUMNS = PART * PARTS

export interface Place {
  /** The poster there, by its index. */
  poster: number
  column: number
  row: number
  part: number
  /** Its place within the part, the same for all copies of a poster. */
  within: number
}

/** The same order every time: a small generator with a fixed start. */
export function sequence(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
}

/** What a poster is kept apart from: the others of its set, and the other versions of the same poster. */
export interface Kin {
  set: string
  family: string
}

/**
 * Gives every poster its places. The versions of one poster are spread over the whole part, and posters that are kin
 * are kept from standing side by side while there are others left.
 */
export function scatter(posters: readonly Kin[]): { rows: number; places: Place[] } {
  if (!posters.length) return { rows: 0, places: [] }
  const rows = Math.ceil(posters.length / PART)
  const next = sequence(posters.length)
  const families = new Map<string, number[]>()
  posters.forEach(({ family }, poster) => families.set(family, [...(families.get(family) ?? []), poster]))
  const left = [...families.values()]
    .flatMap((family) => {
      const start = next()
      return family.map((poster, at) => ({ poster, at: (at + start) / family.length }))
    })
    .sort((a, b) => a.at - b.at)
    .map(({ poster }) => poster)
  const part: number[] = []
  while (part.length < PART * rows) {
    const at = part.length
    const column = at % PART
    /** Posters already standing up to two places away, in this row and the two before. */
    const near = [0, 1, 2].flatMap((up) => [-2, -1, 0, 1, 2].map((over) => ({ up, over, at: at - up * PART + over }))).filter(({ over, at: other }) => column + over >= 0 && column + over < PART && other >= 0 && other < at)
    const fits = (poster: number, close: boolean) =>
      near.every(({ up, over, at: other }) => {
        const kin = posters[part[other]]
        if (kin.family === posters[poster].family) return false
        return !close || up > 1 || Math.abs(over) > 1 || kin.set !== posters[poster].set
      })
    const free = [true, false].map((close) => left.findIndex((poster) => fits(poster, close))).find((found) => found >= 0) ?? 0
    // The last row is filled up with the posters half way up.
    part.push(left.length ? left.splice(free, 1)[0] : (part[at - PART * Math.floor(rows / 2)] ?? part[0]))
  }
  const drop = Math.round(rows / PARTS)
  const places = Array.from({ length: COLUMNS * rows }, (_, at): Place => {
    const column = at % COLUMNS
    const row = Math.floor(at / COLUMNS)
    const number = Math.floor(column / PART)
    const within = ((row + rows * PARTS - number * drop) % rows) * PART + (column % PART)
    return { poster: part[within], column, row, part: number, within }
  })
  return { rows, places }
}

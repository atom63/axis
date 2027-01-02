import { paperUniforms, type PaperValues } from '../paper/paper'

/*
 * Three more layers of a finished page, each computed in its shader without a picture. `ink` is how the ink was laid:
 * rolled by hand or brushed on, it leaves bare sheet, so it comes before the paper. `slide` is the page as an old
 * photograph, over all of the sheet. `drops` is water that stands on it, last of all but acrylic. They lie still while the page
 * moves, and their lengths are for a page 1200 units across its short side, like the paper's.
 */

/** The ways to lay ink. */
export const INK_KINDS = ['rolled', 'brushed'] as const
export type InkKind = (typeof INK_KINDS)[number]

const seed = { min: 1, max: 9999, step: 1, value: 1 }
/** How far a layer keeps off small type. */
const clear = { min: 0, max: 1, step: 0.05, value: 1 }

export const INK = {
  /** How much of the sheet stays bare. */
  amount: { min: 0, max: 2, step: 0.05, value: 1 },
  clear,
  seed,
} as const
export type InkValues = Record<keyof typeof INK, number> & { kind: InkKind }

export const SLIDE = {
  /** Light that got in at the edge. */
  leak: { min: 0, max: 2, step: 0.05, value: 1 },
  /** Dust, hairs and scratches. */
  dust: { min: 0, max: 2, step: 0.05, value: 1 },
  /** Grain, faded colours and dark corners. */
  age: { min: 0, max: 2, step: 0.05, value: 1 },
  seed,
} as const
export type SlideValues = Record<keyof typeof SLIDE, number>

export const DROPS = {
  /** How many there are. */
  amount: { min: 0, max: 2, step: 0.05, value: 1 },
  size: { min: 0.5, max: 2, step: 0.05, value: 1 },
  clear,
  seed,
} as const
export type DropValues = Record<keyof typeof DROPS, number>

const defaults = <K extends string>(ranges: Record<K, { value: number }>) => Object.fromEntries(Object.entries<{ value: number }>(ranges).map(([name, { value }]) => [name, value])) as Record<K, number>
export const inkDefaults = (kind: InkKind): InkValues => ({ kind, ...defaults(INK) })
export const slideDefaults = (): SlideValues => defaults(SLIDE)
export const dropDefaults = (): DropValues => defaults(DROPS)

interface Sheet {
  width: number
  height: number
  background: string
  ink: string
}

/** The sheet where no paper is chosen and the ground is printed. */
const PLAIN_SHEET = [0.953, 0.937, 0.894]

/** What a bare place is before the paper is drawn: what the paper's shader takes for its own stock, or a plain sheet. */
function bareSheet(page: Sheet, paper?: PaperValues) {
  const { uWhite } = paperUniforms(paper ?? { kind: 'cotton', amount: 1, seed: 1 }, page)
  return paper || uWhite.some((value) => value < 1) ? uWhite : PLAIN_SHEET
}

export const inkUniforms = ({ amount, clear, seed }: InkValues, page: Sheet, paper?: PaperValues, reads = false): Record<string, number[]> => ({
  uReads: [Number(reads), 0],
  uPage: [page.width, page.height],
  uLaid: [amount, clear, seed],
  uBare: bareSheet(page, paper),
})

export const slideUniforms = ({ leak, dust, age, seed }: SlideValues, page: Pick<Sheet, 'width' | 'height'>): Record<string, number[]> => ({
  uPage: [page.width, page.height],
  uSlide: [leak, dust, seed],
  uAge: [age, 0],
})

export const dropUniforms = ({ amount, size, clear, seed }: DropValues, page: Pick<Sheet, 'width' | 'height'>, reads = false): Record<string, number[]> => ({
  uReads: [Number(reads), 0],
  uPage: [page.width, page.height],
  uDrops: [amount, size, seed],
  uClear: [clear, 0],
})

import { paintPixels, type PaintSettings } from '../../src/tools/pieces/paint'
import { PAINT_KINDS, PAINTS } from '../../src/tools/pieces/places'
import { assert, fc, holds, type Property } from './harness'

const setting: fc.Arbitrary<PaintSettings> = fc.record({ weight: fc.double({ min: 0.5, max: 1.6, noNaN: true }), loose: fc.double({ min: 0, max: 2, noNaN: true }), drips: fc.double({ min: 0, max: 2, noNaN: true }) })
const FINE = 0.4
const cover = (kind: (typeof PAINT_KINDS)[number], seed: number, settings: PaintSettings) => {
  const { data, width, height } = paintPixels(kind, seed, settings, '#1040c0', FINE)
  return { width, height, alpha: Array.from({ length: width * height }, (_, at) => data[at * 4 + 3]) }
}
const mark = { kind: fc.constantFrom(...PAINT_KINDS), seed: fc.integer({ min: 1, max: 9999 }) }

export const properties: Property[] = [
  {
    name: 'paint mark: whatever is set, there is paint, none of it is cut off at the edge of the picture, and a seed gives the same mark again',
    fix: 'no past bug: written with the tool',
    check: () =>
      holds(fc.record({ ...mark, settings: setting }), 24, ({ kind, seed, settings }) => {
        const { width, height, alpha } = cover(kind, seed, settings)
        assert(width === Math.round(PAINTS[kind].w * FINE) && height === Math.round(PAINTS[kind].h * FINE), 'the picture is not as large as its place')
        const painted = alpha.filter((value) => value > 128).length / alpha.length
        assert(painted > 0.004 && painted < 0.8, `${kind}: ${painted.toFixed(4)} of the picture is paint`)
        const rim = alpha.filter((_, at) => at % width === 0 || at % width === width - 1 || at < width || at >= width * (height - 1))
        assert(Math.max(...rim) < 40, `${kind}: paint of ${Math.max(...rim)} is cut off at the edge`)
        assert(JSON.stringify(cover(kind, seed, settings).alpha) === JSON.stringify(alpha), 'one seed gives two marks')
      }),
  },
  {
    name: 'paint mark: as it drips more, no paint goes that was there, and another seed is another mark',
    fix: 'no past bug: written with the tool, so that keys on the drips let the paint run',
    check: () =>
      holds(fc.record({ ...mark, settings: setting, more: fc.double({ min: 0, max: 1, noNaN: true }) }), 20, ({ kind, seed, settings, more }) => {
        const drips = settings.drips / 2
        const [less, now] = [cover(kind, seed, { ...settings, drips }), cover(kind, seed, { ...settings, drips: drips + more })]
        // A run that reaches further is as thick higher up for longer, so none of it goes but the bead at its end, which moved on.
        const gone = less.alpha.filter((value, at) => value > 200 && now.alpha[at] < 60).length
        assert(gone < 24 * 8, `${kind}: ${gone} pixels of paint are gone`)
        assert(JSON.stringify(cover(kind, seed + 1, settings).alpha) !== JSON.stringify(cover(kind, seed, settings).alpha), 'two seeds give one mark')
      }),
  },
]

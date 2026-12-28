import { SAMPLE_IMAGES } from '../../src/tools/image/store'
import { getGlyphFont } from '../../src/tools/glyph-fill/font'
import { buildToolRequest } from '../../src/tools/request'
import { brightness } from '../../src/tools/sign-wall/neon'
import { streetBook, tradeWords } from '../../src/tools/sign-wall/scene'
import { assert, fc, holds, type Property } from './harness'
import { option, prepareTools, sampleKey, stop, tool, toolSeed } from './harness-tools'

/** The boards' colours and the glyphs they draw, in order: what flickers when a discrete choice flips. */
const fills = (svg: string) => Array.from(svg.matchAll(/<rect x="[\d.-]+" y="[\d.-]+" width="[\d.-]+" height="[\d.-]+" fill="([^"]+)"/g), (m) => m[1]).join(' ')
const glyphs = (svg: string) => Array.from(svg.matchAll(/<use href="#(s[ab]?w?\d+)"/g), (m) => m[1]).join(' ')

export const properties: Property[] = [
  {
    name: 'sign-wall: animating Skew or gliding the seed before the push only moves boards (no flicker)',
    fix: 'fix(tools): stop Sign Wall flicker in animation',
    check: async () => {
      await prepareTools()
      const t = tool('sign-wall')
      const settings = fc.record({
        seed: toolSeed,
        subject: sampleKey,
        layout: option(t, 'sign.layout'),
        count: stop(t, 'sign.count'),
        skews: fc.tuple(stop(t, 'sign.skew'), stop(t, 'sign.skew')),
        // The next wall starts pushing in at amount 0.12; before that the wall is the start seed's.
        amount: fc.double({ min: 0, max: 0.119, noNaN: true }),
      })
      holds(settings, 30, (s) => {
        const at = (skew: number, amount: number) =>
          t.run(
            buildToolRequest(t, {
              seed: s.seed,
              seedBlend: amount > 0 ? { to: s.seed + 1, amount } : undefined,
              inputs: { subject: s.subject },
              parameters: {
                'sign.layout': s.layout,
                'sign.count': s.count,
                'sign.skew': skew,
              },
            }),
          ).svg
        const base = at(s.skews[0], 0)
        const moved = at(s.skews[1], s.amount)
        assert(fills(moved) === fills(base), `board colours changed between skew ${s.skews[0]} and ${s.skews[1]} (glide ${s.amount})`)
        assert(glyphs(moved) === glyphs(base), `board glyphs changed between skew ${s.skews[0]} and ${s.skews[1]} (glide ${s.amount})`)
      })
    },
  },
  {
    name: 'sign-wall: a whole walk down the street and a whole round of the neon end on the picture they began with',
    fix: 'no past bug: written with the forms',
    check: async () => {
      await prepareTools()
      const t = tool('sign-wall')
      const loops = fc.constantFrom({ form: 'street', id: 'street.walk' }, { form: 'neon', id: 'neon.blink' })
      holds(fc.record({ seed: toolSeed, subject: sampleKey, loop: loops, mid: fc.integer({ min: 20, max: 80 }) }), 12, ({ seed, subject, loop, mid }) => {
        const at = (value: number) => t.run(buildToolRequest(t, { seed, inputs: { subject }, parameters: { 'sign.form': loop.form, [loop.id]: value } }))
        const first = at(0)
        assert(first.stats.signs > 8 && first.stats.missingImage === 0, `${loop.form}: only ${first.stats.signs} signs`)
        assert(at(1).svg === first.svg, `${loop.form}: the loop does not close`)
        assert(at(mid / 100).svg !== first.svg, `${loop.form}: nothing moves on the way`)
      })
    },
  },
  {
    name: 'sign-wall: in every new form a seed glide starts and ends on the pictures of the seeds themselves',
    fix: 'no past bug: written with the forms',
    check: async () => {
      await prepareTools()
      const t = tool('sign-wall')
      holds(fc.record({ form: fc.constantFrom('street', 'neon', 'giant'), from: toolSeed, to: toolSeed, subject: sampleKey }), 9, ({ form, from, to, subject }) => {
        const at = (seed: number, amount?: number) => t.run(buildToolRequest(t, { seed, seedBlend: amount === undefined ? undefined : { to, amount }, inputs: { subject }, parameters: { 'sign.form': form } })).svg
        assert(at(from, 0) === at(from), `${form}: amount 0 is another picture`)
        assert(at(from, 1).replace(`grain-sign-wall-${from}`, '') === at(to).replace(`grain-sign-wall-${to}`, ''), `${form}: amount 1 is another picture`)
      })
    },
  },
  {
    name: 'sign-wall: while the giant board grows, the small boards keep their names, faces and colours',
    fix: 'no past bug: written with the form',
    check: async () => {
      await prepareTools()
      const t = tool('sign-wall')
      holds(fc.record({ seed: toolSeed, subject: sampleKey, count: stop(t, 'giant.count'), shares: fc.tuple(stop(t, 'giant.share'), stop(t, 'giant.share')) }), 12, ({ seed, subject, count, shares }) => {
        const says = (share: number) => {
          const { svg } = t.run(buildToolRequest(t, { seed, inputs: { subject }, parameters: { 'sign.form': 'giant', 'giant.count': count, 'giant.share': share } }))
          return [...svg.matchAll(/<use href="#(s[^"]+)"|<rect x[^>]* fill="([^"]+)"/g)].map((met) => met[1] ?? met[2]).join(' ')
        }
        assert(says(shares[0]).length > 60 && says(shares[0]) === says(shares[1]), `the boards change between ${shares.join(' and ')}`)
      })
    },
  },
  {
    name: 'sign-wall: a lamp dims and lights without a jump, and the share that is off is the share asked for',
    fix: 'no past bug: written with the form',
    check: () =>
      holds(fc.record({ turn: fc.double({ min: 0, max: 1, noNaN: true }), blink: fc.double({ min: 0, max: 1, noNaN: true }), off: fc.integer({ min: 2, max: 40 }).map((n) => n / 50) }), 300, ({ turn, blink, off }) => {
        assert(Math.abs(brightness(turn, blink, off) - brightness(turn, blink + 0.0005, off)) < 0.1, 'it jumps')
        const steps = Array.from({ length: 400 }, (_, step) => brightness(step / 400, blink, off))
        const dark = steps.reduce((sum, light) => sum + 1 - light, 0) / 400
        assert(dark <= off + 0.01 && dark >= off * 0.6, `${dark} is off, not ${off}`)
      }),
  },
  {
    name: "sign-wall: every sample has a trade of its own, and the sign font has all its words",
    fix: 'shoes, cameras and food hung in a street of 杂货',
    check: async () => {
      await prepareTools()
      const font = getGlyphFont('noto')!
      for (const word of tradeWords()) for (const char of word) assert(font.has(char), `${word}: no ${char} in the sign font`)
      for (const { key } of SAMPLE_IMAGES) assert(streetBook(font, { subject: key }, '').subject !== '杂货', `${key} has no trade`)
    },
  },
]

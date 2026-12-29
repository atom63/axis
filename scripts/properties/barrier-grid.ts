import { buildToolRequest } from '../../src/tools/request'
import { barrierGridTool, cardAt } from '../../src/tools/barrier-grid'
import { loadAllSampleImages } from '../../src/tools/image/store'
import { readToolAsset } from '../toolAssets'
import { assert, fc, holds, type Property } from './harness'

const asked = fc.record({
  form: fc.constantFrom('words', 'figure', 'photo'),
  words: fc.constantFrom('开 关', 'YES NO', '3 2 1', 'I', 'ONE LONGWORD x 四', 'a b c d e f'),
  figure: fc.constantFrom('birds', 'eye', 'walker'),
  motion: fc.constantFrom('swing', 'turn', 'jump', 'near'),
  frames: fc.integer({ min: 2, max: 5 }),
  amount: fc.integer({ min: 8, max: 30 }).map((share) => share / 20),
  count: fc.integer({ min: 20, max: 90 }),
  cover: fc.integer({ min: 8, max: 20 }).map((share) => share / 20),
  slide: fc.integer({ min: 0, max: 99 }).map((share) => share / 100),
  ratio: fc.constantFrom('4:5' as const, '1:1' as const, '16:9' as const, '9:16' as const),
})
type Asked = typeof asked extends fc.Arbitrary<infer T> ? T : never

const draw = ({ ratio, words, ...settings }: Asked) =>
  barrierGridTool.run(buildToolRequest(barrierGridTool, {
    seed: 1, ratio, inputs: { words },
    parameters: Object.fromEntries(Object.entries(settings).map(([key, value]) => [`grid.${key}`, value])),
  }))
const prepare = () => Promise.all([
  loadAllSampleImages(readToolAsset),
  barrierGridTool.prepareFor?.({}, readToolAsset, { words: '开关YESNO321ILGWRDx四abcdef' }),
])

const all = (text: string, find: RegExp) => [...text.matchAll(find)].map((match) => match.slice(1).map(Number))

/** What the picture is made of, read back out of it: the grid's stripes, the card round them and the strips of each picture. */
function read(svg: string) {
  const [[by]] = all(svg, /<g transform="translate\(([\d.]+) 0\)">/g)
  const over = svg.slice(svg.indexOf('<g transform="translate('))
  const stripes = all(over, /M(\d+) (\d+)h(\d+)v(\d+)h-\d+z/g).map(([x, y, w, h]) => ({ x, y, w, h }))
  const [[left, top, right, , , , foot]] = all(over, /d="M([\d.]+) ([\d.]+)H([\d.]+)Q([\d.]+) ([\d.]+) ([\d.]+) [\d.]+V([\d.]+)/g)
  const corner = all(over, /H[\d.]+Q([\d.]+) [\d.]+ [\d.]+ ([\d.]+)V/g)[0]
  const slits = [...svg.matchAll(/<clipPath id="slits\d+"><path d="([^"]+)"/g)].map(([, d]) => all(d, /M(-?\d+) 0h(\d+)/g))
  return { by, stripes, card: { left: left - (corner[1] - top), top, right: corner[0], foot: foot + (corner[1] - top) }, wide: right - left, slits }
}

export const properties: Property[] = [
  {
    name: 'barrier grid: whole stripes, in the middle of their card, which stays on the page',
    fix: 'the stripes stood off the middle of the card, with a clear edge on one side only',
    check: async () => {
      await prepare()
      holds(asked, 150, (given) => {
        const { svg, width } = draw(given)
        assert(!/NaN|undefined|Infinity/.test(svg), 'a number is missing')
        const { by, stripes, card } = read(svg)
        const last = stripes[stripes.length - 1]
        const margins = [stripes[0].x - card.left, card.right - (last.x + last.w), stripes[0].y - card.top, card.foot - (last.y + last.h)]
        assert(margins.every((margin) => Math.abs(margin - margins[0]) < 0.01) && margins[0] > 0, `the margins are ${margins}`)
        assert(stripes.every(({ w }) => w === last.w), 'a stripe is cut')
        assert(card.left > 0 && card.right + by < width, 'the card leaves the page')
      })
    },
  },
  {
    name: 'barrier grid: at rest the slits show one picture and the grid covers every other',
    fix: 'no past bug: written with the tool',
    check: async () => {
      await prepare()
      holds(asked, 150, (given) => {
        const count = given.form === 'words' ? Math.min(4, given.words.split(' ').length) : given.frames
        for (let picture = 0; picture < count; picture += 1) {
          const { by, stripes, slits } = read(draw({ ...given, slide: count > 1 ? picture / (2 * (count - 1)) : 0 }).svg)
          assert(slits.length === count, `${slits.length} pictures are woven, not ${count}`)
          const strip = slits[0][0][1]
          assert(Math.abs(by - picture * strip) < 0.01, 'the card does not rest on a picture')
          for (const [k, own] of slits.entries()) {
            const inside = own.filter(([x]) => x >= stripes[0].x + by && x + strip <= stripes[stripes.length - 1].x + stripes[0].w + by)
            const bare = inside.filter(([x]) => !stripes.some((stripe) => x >= stripe.x + by - 0.01 && x + strip <= stripe.x + by + stripe.w + 0.01))
            assert(k === picture ? bare.length === inside.length : bare.length === 0, `picture ${k} shows wrongly while ${picture} is on`)
          }
        }
      })
    },
  },
  {
    name: 'barrier grid: there and back is the same picture, and the card never jumps',
    fix: 'no past bug: written with the tool',
    check: async () => {
      await prepare()
      holds(asked, 60, (given) => assert(draw({ ...given, slide: 0 }).svg === draw({ ...given, slide: 1 }).svg, 'the loop ends on another picture'))
      holds(fc.record({ frames: fc.integer({ min: 1, max: 5 }), rest: fc.constantFrom(0.3, 0.72) }), 20, ({ frames, rest }) => {
        for (let i = 0; i < 400; i += 1) {
          const [a, b] = [cardAt(i / 400, frames, rest), cardAt((i + 1) / 400, frames, rest)]
          assert(a >= 0 && a <= frames - 1 && Math.abs(a - b) < 0.12, `it goes from ${a} to ${b} at once`)
        }
      })
    },
  },
]

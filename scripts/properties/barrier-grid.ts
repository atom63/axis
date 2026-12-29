import { buildToolRequest } from '../../src/tools/request'
import { mainGraphic, photoOf, withPhoto } from '../../src/layout-editor/flow'
import type { GraphicElement, PageVersion } from '../../src/page/types'
import { parsePath, transformPath, type Matrix } from '../../src/shape/path'
import { formOf } from '../../src/tools/forms'
import { barrierGridTool, cardAt, wordsOf } from '../../src/tools/barrier-grid'
import { loadAllSampleImages } from '../../src/tools/image/store'
import { readToolAsset } from '../toolAssets'
import { assert, fc, holds, type Property } from './harness'

const asked = fc.record({
  form: fc.constantFrom('words', 'figure', 'photo'),
  words: fc.constantFrom('开 关', 'YES NO', '3 2 1', '开关', 'I', 'ONE LONGWORD x 四', 'a b c d e f'),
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

const showsPhoto = ({ preset, parameters }: GraphicElement) => formOf(barrierGridTool, { ...barrierGridTool.presets.find(({ id }) => id === preset)?.parameters, ...parameters }) === 'photo'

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
        const count = given.form === 'words' ? wordsOf({ words: given.words }).length : given.frames
        for (let picture = 0; picture < count; picture += 1) {
          const { by, stripes, slits } = read(draw({ ...given, slide: picture / (2 * (count - 1)) }).svg)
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
      holds(fc.record({ frames: fc.integer({ min: 2, max: 5 }), rest: fc.constantFrom(0.3, 0.72) }), 20, ({ frames, rest }) => {
        for (let i = 0; i < 400; i += 1) {
          const [a, b] = [cardAt(i / 400, frames, rest), cardAt((i + 1) / 400, frames, rest)]
          assert(a >= 0 && a <= frames - 1 && Math.abs(a - b) < 0.12, `it goes from ${a} to ${b} at once`)
        }
      })
    },
  },
  {
    name: 'barrier grid: every picture is another one, and what moves goes far enough to be seen',
    fix: 'a movement too small to notice, and one word alone that never changed',
    check: async () => {
      await prepare()
      holds(asked, 100, (given) => {
        const { svg, width, height } = draw(given)
        const shapes = new Map([...svg.matchAll(/<path id="(shape\d+)" d="([^"]*)"/g)].map(([, id, d]) => [id, d]))
        const pictures = [...svg.matchAll(/<g clip-path="url\(#slits\d+\)">(.*?)<\/g>/g)].map(([, body]) =>
          [...body.matchAll(/<use href="#(shape\d+)" transform="matrix\(([^)]+)\)"/g)].map(([, id, at]) => transformPath(parsePath(shapes.get(id)!) ?? [], at.split(' ').map(Number) as Matrix)))
        assert(pictures.length > 1 && new Set(pictures.map((picture) => JSON.stringify(picture))).size === pictures.length, 'two pictures are the same')
        if (given.form === 'words' || given.amount < 1) return
        // A photo keeps its outline, so each point is followed: one that turns fills the same box. A figure is drawn anew, so its box is measured.
        const points = (picture: typeof pictures[number]) => picture.flat().flatMap(({ points }) => points)
        const reach = (picture: typeof pictures[number]) => {
          const all = points(picture)
          return [Math.min, Math.max].flatMap((far) => [all.reduce((most, { x }) => far(most, x), all[0].x), all.reduce((most, { y }) => far(most, y), all[0].y)])
        }
        const [first, last] = [pictures[0], pictures[pictures.length - 1]]
        const [from, to] = given.form === 'photo' ? [first, last].map((picture) => points(picture).flatMap(({ x, y }) => [x, y])) : [reach(first), reach(last)]
        const moved = from.reduce((most, value, i) => Math.max(most, Math.abs(value - to[i])), 0)
        assert(moved > Math.min(width, height) * 0.1, `from the first picture to the last it moves ${Math.round(moved)} px`)
      })
    },
  },
  {
    name: 'barrier grid: a photo handed to it is drawn, whatever it showed',
    fix: 'a photo given to a grid of words was kept and never drawn',
    check: () =>
      holds(fc.record({ preset: fc.constantFrom(...barrierGridTool.presets.map(({ id }) => id)), form: fc.constantFrom(undefined, 'words', 'figure', 'photo') }), 60, ({ preset, form }) => {
        const page: PageVersion = { format: 'axis/2', canvas: '4:5', elements: [{ id: 'main', tool: 'barrier-grid', preset, parameters: form && { 'grid.form': form } }] }
        const given = mainGraphic(withPhoto(page, 'sample:chair'))!
        const shown = photoOf(given)
        assert(showsPhoto(given) && shown && JSON.stringify(shown.photo) === '{"sample":"chair"}', 'the photo does not show')
      }),
  },
]

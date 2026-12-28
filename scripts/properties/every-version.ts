import { voiceOf } from '../../src/tools/data-chart/type'
import { everyVersionTool } from '../../src/tools/every-version'
import { inkBox, pileOf } from '../../src/tools/every-version/sheets'
import { buildToolRequest } from '../../src/tools/request'
import { readToolAsset } from '../toolAssets'
import { assert, fc, holds, type Property } from './harness'

const copies = [
  { title: 'Birds Leave Early', text: 'The field is empty by six. Bring a coat and count what is left.', facts: 'Morning Walk\nSat 13 March / 05:40\nSheet #' },
  { title: '退潮 以后', text: '鞋留在台阶上，往灯塔的方向走。天黑之前回来。', facts: '第 # 版\n东码头' },
  { title: '雨', text: '', facts: '' },
  { title: 'A TITLE OF MANY WORDS THAT GOES ON AND ON', text: 'Typography, gym, quay. '.repeat(10).trim(), facts: 'a\nb / c / d\ne\nf\ng\n#' },
]
const PAGES = { '4:5': [1600, 2000], '16:9': [1920, 1080], '9:16': [1080, 1920] } as const
const asked = fc.record({
  copy: fc.constantFrom(...copies),
  seed: fc.integer({ min: 1, max: 9999 }),
  count: fc.integer({ min: 1, max: 24 }),
  ratio: fc.constantFrom('4:5' as const, '16:9' as const, '9:16' as const),
})
type Asked = typeof asked extends fc.Arbitrary<infer T> ? T : never

const prepare = () => everyVersionTool.prepareFor?.({}, readToolAsset, { title: copies.map(({ title }) => title).join(' '), text: copies.map(({ text }) => text).join(' '), facts: copies.map(({ facts }) => facts).join('\n') })
const pile = ({ copy, seed, count, ratio }: Asked) => {
  const [w, h] = PAGES[ratio]
  return { w, h, sheets: pileOf(voiceOf('sans'), copy, seed, count, { x: 0, y: 0, w, h }, [Math.min(w, h) * 0.05]).sheets }
}

export const properties: Property[] = [
  {
    name: 'every version: all the words are on every sheet, inside the page, and none over another',
    fix: 'no past bug: written with the tool',
    check: async () => {
      await prepare()
      holds(asked, 60, (given) => {
        const { w, h, sheets } = pile(given)
        const blocks = given.copy.facts.split('\n').filter(Boolean).length + (given.copy.text ? 1 : 0)
        assert(sheets.length === given.count, `${sheets.length} sheets of ${given.count}`)
        for (const sheet of sheets) {
          assert(sheet.filter(({ unit }) => !unit.main).length === blocks && sheet.some(({ unit }) => unit.main), 'a text is not on its sheet')
          const boxes = sheet.map(inkBox)
          boxes.forEach((a, i) => {
            assert(a.x > 0 && a.y > 0 && a.x + a.w < w && a.y + a.h < h, `a text leaves the page at ${a.x}, ${a.y}`)
            // Two lines of one title may interlock; small type keeps clear of everything.
            for (const [j, b] of boxes.entries()) if (j > i && !sheet[j].unit.main) assert(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h, 'two texts lie over each other')
          })
        }
      })
    },
  },
  {
    name: 'every version: a pile of fewer is the start of the larger one, and its versions differ',
    fix: 'no past bug: written with the tool',
    check: async () => {
      await prepare()
      holds(fc.record({ given: asked, more: fc.integer({ min: 1, max: 12 }) }), 40, ({ given, more }) => {
        const places = (count: number) => pile({ ...given, count }).sheets.map((sheet) => JSON.stringify(sheet.map(({ x, y, k }) => [x, y, k])))
        const [few, all] = [places(given.count), places(given.count + more)]
        assert(few.every((sheet, i) => sheet === all[i]), 'an earlier version is another one in the larger pile')
        assert(new Set(all).size === all.length, 'two versions are the same')
      })
    },
  },
  {
    name: 'every version: however far it is open, the pile stays on the page',
    fix: 'no past bug: written with the tool',
    check: async () => {
      await prepare()
      holds(fc.record({ given: asked, open: fc.integer({ min: 0, max: 100 }) }), 40, ({ given, open }) => {
        const { svg, width, height } = everyVersionTool.run(buildToolRequest(everyVersionTool, { seed: given.seed, ratio: given.ratio, inputs: given.copy, parameters: { 'version.count': given.count, 'version.open': open / 100 } }))
        assert(!/NaN|undefined|Infinity/.test(svg), 'a number is missing')
        const sheets = [...svg.matchAll(/matrix\(([^)]+)\)/g)].map(([, numbers]) => numbers.split(' ').map(Number))
        assert(sheets.length === given.count, `${sheets.length} sheets are drawn`)
        for (const [a, b, c, d, e, f] of sheets) {
          for (const [x, y] of [[0, 0], [width, 0], [0, height], [width, height]]) {
            const [px, py] = [a * x + c * y + e, b * x + d * y + f]
            assert(px > -1 && py > -1 && px < width + 1 && py < height + 1, `a corner is at ${px}, ${py}`)
          }
        }
      })
    },
  },
]

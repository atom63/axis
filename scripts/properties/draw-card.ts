import { DRAWN_PARTS } from '../../src/lib/drawnParts'
import { DRAWN_PAPERS, dress, drawnPalettes, remember, NONE_DRAWN, stillSaid, waysToArrange } from '../../src/layout-editor/draw'
import { mainGraphic, photoOf } from '../../src/layout-editor/flow'
import { photoInput } from '../../src/layout-editor/photo'
import { removeElement } from '../../src/layout-editor/document'
import { DENSE_FACES } from '../../src/layout-editor/dense'
import { GENERATE_FACES, generateLayout } from '../../src/layout-editor/generate'
import { composePage } from '../../src/page/render'
import { resolvePage } from '../../src/page/resolve'
import type { AxisPage, PageLayout } from '../../src/page/types'
import { sameText } from '../../src/page/versions'
import { tools } from '../../src/tools'
import { formOf } from '../../src/tools/forms'
import { loadFaces } from '../../src/tools/layout/face'
import { loadPhrases } from '../../src/tools/layout/phrases'
import { readToolAsset } from '../toolAssets'
import { assert, fc, holds, reached, type Property } from './harness'

/* What a drawn card may be, over every run of chance: the engine's own arranging is in layout-generate.ts. */

const chances = fc.array(fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), { minLength: 12, maxLength: 12 })
const from = (list: number[]) => {
  let at = 0
  return () => list[at++ % list.length]
}
const PAGE: AxisPage = {
  format: 'axis/2',
  elements: [
    { id: 'picture', tool: 'subject-mask', preset: 'cutout', inputs: { [photoInput('subject-mask')!]: { sample: 'chair' } }, frame: { columns: [1, 6], rows: [1, 6] } },
    { id: 'words', text: 'Echo', frame: { columns: [7, 12], rows: [1, 2] } },
  ],
}

export const properties: Property[] = [
  {
    name: 'a drawn card changes the parts it was asked for and nothing else',
    fix: 'new rule: one-press draw',
    check: () =>
      holds(fc.tuple(chances, fc.subarray([...DRAWN_PARTS]), fc.boolean(), fc.integer({ min: 0, max: 6 })), 200, ([list, parts, locked, before]) => {
        const page: AxisPage = locked ? { ...PAGE, overrides: { picture: { locked: true } } } : PAGE
        const seen = drawnPalettes().slice(0, before).reduce((drawn, { id }) => remember(drawn, { ...page, palette: id }), NONE_DRAWN)
        const next = dress(page, parts, from(list), seen.palettes)
        const has = (part: (typeof DRAWN_PARTS)[number]) => parts.includes(part)
        assert((next.palette !== page.palette) === has('palette') && !(has('palette') && seen.palettes.includes(next.palette!)), 'the palette')
        assert(has('paper') ? DRAWN_PAPERS.includes(next.paper!.kind) : next.paper === page.paper, 'the paper')
        const [was, is] = [mainGraphic(page)!, mainGraphic(next)!]
        assert((is.tool !== was.tool) === (has('picture') && !locked), 'the picture')
        assert(sameText(photoOf(is)!.photo) === sameText(photoOf(was)!.photo), 'another photo')
        assert(sameText(next.elements[1]) === sameText(page.elements[1]), 'the words')
        const read = resolvePage(next, tools)
        assert('elements' in read && !read.issues.length, 'a page that does not read')
      }),
  },
  {
    name: 'a drawn picture shows the photo of the page, in a form that draws it',
    fix: 'a card could draw a grid of words, and the photo was gone',
    check: () =>
      holds(fc.integer({ min: 0, max: 100000 }), 3000, (seed) => {
        // A draw reads a few numbers, spread by a small generator so that every preset comes up.
        let state = seed * 2654435761 % 4294967296
        const chance = () => (state = (state * 1664525 + 1013904223) % 4294967296) / 4294967296
        const drawn = mainGraphic(dress(PAGE, ['picture'], chance, []))!
        const tool = tools.find(({ id }) => id === drawn.tool)!
        const { form } = tool.inputs.find(({ id }) => id === photoInput(tool.id))!
        assert(!form || form === formOf(tool, { ...tool.presets.find(({ id }) => id === drawn.preset)?.parameters, ...drawn.parameters }), `${drawn.preset} of ${tool.name} draws no photo`)
      }),
  },
  {
    name: 'a card is always tried the plain way too, and woven only with a picture',
    fix: 'new rule: one-press draw',
    check: () =>
      holds(fc.tuple(chances, fc.boolean(), fc.boolean()), 200, ([list, picture, long]) => {
        const ways = waysToArrange(PAGE, { title: 'Echo', ...(long ? { subtitle: 'Field notes', meta: 'One · Two', body: 'A room.' } : {}), ...(picture ? { picture: 'picture' } : {}) }, from(list))
        assert(ways.some(({ style, look }) => style === 'plain' && !look), 'no plain way')
        assert(ways.slice(1).every(({ look }) => !look), 'a look on a way that is tried after another')
        assert(picture || !ways.some(({ style }) => style === 'woven'), 'woven without a picture')
        assert(long || !ways.some(({ style }) => style === 'dense'), 'dense with too few words')
      }),
  },
  {
    name: 'a drawn card keeps the words of the one before, but for those taken off it since',
    fix: 'new rule: one-press draw',
    check: async () => {
      await Promise.all([loadFaces([...GENERATE_FACES, ...DENSE_FACES], readToolAsset, '夜读慢慢发开'), loadPhrases(readToolAsset)])
      const words = fc.record({
        title: fc.constantFrom('夜读', 'Slow Lane', '慢慢\n发开', 'Echo'),
        subtitle: fc.constantFrom('Lights of the City', '一只可颂要花一整夜'),
        meta: fc.constantFrom('上海 · 2026.12.24', '1 月 17 日 · 周日 22:00 到天亮 · 旧锅炉房 · 每人 38 元'),
        body: fc.constantFrom(undefined, 'The rules\nOne foot down, the other wherever you like. Wobbling is allowed.'),
      })
      const reachedKinds = { words: false, taken: false }
      holds(fc.tuple(words, fc.constantFrom('plain' as const, 'dense' as const), fc.integer({ min: 1, max: 40 }), fc.nat(20)), 40, ([said, style, pick, taken]) => {
        const layout = JSON.parse(JSON.stringify({ ...said, style }))
        const source: AxisPage = { format: 'axis/2', canvas: '4:5', layout, elements: [] }
        const read = resolvePage(source, tools)
        assert('elements' in read, 'a page that does not read')
        const made = generateLayout(source, read, composePage(read, {}).layers, pick)
        if (!('page' in made)) return
        reachedKinds.words = true
        const say = (one: PageLayout | undefined) => [one?.title, one?.subtitle, one?.meta, one?.body]
        assert(sameText(say(stillSaid(made.page))) === sameText(say(made.page.layout)), `words lost: ${JSON.stringify([say(stillSaid(made.page)), say(made.page.layout)])}`)
        // Its title taken off, it is read afresh; its small text taken off, that does not come back.
        const of = (part: string) => Object.entries(made.page.layout!.made!).flatMap(([id, item]) => (item === part ? [id] : []))
        assert(stillSaid(of('title').reduce(removeElement, made.page)) === undefined, 'a title that is gone')
        const small = made.page.elements.filter((element) => 'text' in element && of('meta').includes(element.id))
        const gone = small[taken % Math.max(1, small.length)]
        if (!gone || !('text' in gone) || !layout.meta.split(' · ').includes(gone.text)) return
        reachedKinds.taken = true
        assert(!stillSaid(removeElement(made.page, gone.id))?.meta?.includes(gone.text), 'words that were taken off come back')
      })
      reached(reachedKinds.words && reachedKinds.taken, 'no page with small text to take off')
    },
  },
]

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { caretBox, indexAt, lineEnd, lineFrom, spansOf, stopsOf, type Piece } from '../../src/layout-editor/caret'
import { facesIn, keepTitle, lettersOf, refaceTitle, resizeTitle, titleIn, typedTitle, wordsIn, writeLetters } from '../../src/layout-editor/letters'
import { resolvePage, TEXT_DEFAULTS } from '../../src/page/resolve'
import { setText } from '../../src/page/text'
import type { Align, AxisPage } from '../../src/page/types'
import { tools } from '../../src/tools'
import { loadFaces, type FaceName } from '../../src/tools/layout/face'
import { loadPhrases } from '../../src/tools/layout/phrases'
import { readToolAsset } from '../toolAssets'
import { assert, fc, holds, holdsAsync, type Property } from './harness'

const FACES: FaceName[] = ['hanSans', 'hanSongLight']
const LIBRARY = fileURLToPath(new URL('../../public/library/', import.meta.url))
const titled = () =>
  readdirSync(LIBRARY, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.axis.json'))
    .map((file) => ({ file, page: JSON.parse(readFileSync(join(LIBRARY, file), 'utf8')) as AxisPage }))
    .map((item) => ({ ...item, ids: lettersOf(item.page, item.page.elements) }))
    .filter(({ ids }) => ids.length)

const words = fc.array(fc.constantFrom('旧', '书', '市', '集', '，', '「', '」', 'a', 'W', 'night', ' ', '  ', '18:05', '\n', '—', '。'), { minLength: 1, maxLength: 24 }).map((parts) => parts.join('')).filter((text) => !!text.trim())

export const properties: Property[] = [
  {
    name: 'typing on the page: every place in the words has a caret where they are drawn, and a press on it means it',
    fix: 'no past bug: written with typing on the page itself',
    check: async () => {
      await Promise.all([loadFaces(FACES, readToolAsset), loadPhrases(readToolAsset)])
      await holdsAsync(
        fc.record({ text: words, face: fc.constantFrom(...FACES), size: fc.integer({ min: 20, max: 200 }), vertical: fc.boolean(), align: fc.constantFrom<Align>('start', 'center', 'end'), w: fc.integer({ min: 200, max: 1400 }) }),
        200,
        async ({ text, face, size, vertical, align, w }) => {
          const { runs } = setText({ ...TEXT_DEFAULTS, text, face, size, vertical }, { x: 100, y: 100, w, h: 1400 }, align, 'start')
          const piece: Piece = { text, runs, align, step: size * TEXT_DEFAULTS.leading }
          const stops = stopsOf([piece])
          assert(stops.length === text.length + 1, `${stops.length} places for ${text.length} characters`)
          assert(stops.every(({ at, base, line }) => Number.isFinite(at) && Number.isFinite(base) && line >= 0), 'a caret is nowhere')
          stops.forEach((stop, index) => {
            const { x1, y1, x2, y2 } = caretBox(stop)
            const meant = stops[indexAt(stops, [{ x: (x1 + x2) / 2, y: (y1 + y2) / 2 }])]
            assert(Math.abs(meant.at - stop.at) < 1, `a press on ${index} means a place ${Math.abs(meant.at - stop.at)} px off`)
            assert(stops[lineEnd(stops, index, 'start')].line === stop.line && stops[lineEnd(stops, index, 'end')].line === stop.line, `${index}: the ends of its line are on another`)
            for (const by of [-1, 1] as const) {
              const to = lineFrom(stops, index, by)
              assert(to >= 0 && to < stops.length && (stops[to].line - stop.line) * by >= 0, `${index}: a line ${by} goes to ${to}`)
            }
          })
          const marked = spansOf([piece], 0, text.length)
          assert(marked.length > 0 && marked.every(({ box }) => box.w >= 0 && box.h >= 0), 'all the words chosen mark nothing')
        },
      )
    },
  },
  {
    name: 'typing on the page: a title in single characters says what is typed, and typing its own words again leaves the page as it was',
    fix: 'the characters of such a title could only be changed one by one',
    check: () => {
      const pages = titled()
      assert(pages.length > 5, `${pages.length} library posters have such a title`)
      holds(fc.record({ at: fc.nat(), typed: fc.array(words, { minLength: 1, maxLength: 3 }) }), 60, ({ at, typed }) => {
        const { file, page, ids } = pages[at % pages.length]
        const said = (now: AxisPage) => ids.flatMap((id) => now.elements.find((element) => element.id === id && !now.overrides?.[id]?.hidden) ?? []).map((element) => ('text' in element ? element.text.trim() : '')).join('')
        const own = said(page)
        let now = page
        for (const text of typed) {
          now = writeLetters(now, ids, text)
          assert(said(now) === text.replace(/\s+/gu, ''), `${file}: ${JSON.stringify(text)} reads ${said(now)}`)
          if (Array.from(text.replace(/\s+/gu, '')).length <= ids.length && /^\p{L}+$/u.test(text.replace(/\s+/gu, ''))) assert(lettersOf(now, now.elements).join() === ids.join(), `${file}: ${text} is no longer one title`)
          const result = resolvePage(now, tools)
          assert('elements' in result && !result.issues.some(({ level }) => level === 'error'), `${file}: ${JSON.stringify(result.issues)}`)
        }
        const back = writeLetters(now, ids, own)
        const plain = ({ elements, overrides }: AxisPage) => JSON.stringify([elements.map((element) => ('text' in element ? { ...element, text: element.text.trim() } : element)), Object.entries(overrides ?? {}).filter(([, own]) => Object.keys(own).length).sort(([a], [b]) => (a < b ? -1 : 1))])
        assert(plain(back) === plain(page), `${file}: its own words do not bring the page back`)
      })
    },
  },
  {
    name: 'typing on the page: a title in single characters that gets another face keeps it, and is still one title, however long it is',
    fix: 'the next character typed brought the face back that the title had before',
    check: () => {
      const pages = titled()
      holds(fc.record({ at: fc.nat(), text: words, face: fc.constantFrom(...FACES) }), 60, ({ at, text, face }) => {
        const { file, page, ids } = pages[at % pages.length]
        const before = new Map(ids.flatMap((id) => page.elements.flatMap((own) => (own.id === id && 'text' in own ? [[id, { own, text: { ...TEXT_DEFAULTS, text: own.text, size: own.size ?? TEXT_DEFAULTS.size, face: own.face ?? TEXT_DEFAULTS.face } }] as const] : []))))
        const typed = writeLetters(page, ids, text)
        const title = keepTitle({ ids, before, said: new Set([wordsIn(page, ids), wordsIn(typed, ids)]), faces: new Set([facesIn(page, ids), facesIn(typed, ids)]) })
        const faced = { ...typed, elements: typed.elements.map((element) => (ids.includes(element.id) ? { ...element, face } : element)) } as AxisPage
        assert(titleIn(faced, faced.elements).join() === ids.join(), `${file}: ${JSON.stringify(text)} in ${face} is no longer one title`)
        refaceTitle(title, faced, new Map(faced.elements.flatMap((own) => (ids.includes(own.id) && 'text' in own ? [[own.id, { own, text: { ...TEXT_DEFAULTS, text: own.text, face } }] as const] : []))))
        assert([...typedTitle(faced, ids)!.before.values()].every(({ own, text }) => own.face === face && text.face === face), `${file}: the next character would not be in ${face}`)
        // A drag through many sizes is one more title, and a step back from it finds the one before.
        const sized = (now: AxisPage, size: number) => ({ ...now, elements: now.elements.map((element) => (ids.includes(element.id) ? { ...element, size } : element)) }) as AxisPage
        let dragged = faced
        for (let size = 200; size < 240; size += 1) {
          resizeTitle(dragged, ids, size)
          dragged = sized(dragged, size)
        }
        for (const now of [dragged, faced]) assert(titleIn(now, now.elements).join() === ids.join(), `${file}: ${JSON.stringify(text)} is no longer one title after its size was dragged`)
      })
    },
  },
]

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { arrangeCopy, contentOf, copyOf, dropCopy } from '../../src/layout-editor/copy'
import { resolvePage } from '../../src/page/resolve'
import type { AxisPage } from '../../src/page/types'
import { tools } from '../../src/tools'
import { assert, fc, holds, type Property } from './harness'

const LIBRARY = fileURLToPath(new URL('../../public/library/', import.meta.url))
const FILES = readdirSync(LIBRARY, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.axis.json'))
const read = (file: string) => JSON.parse(readFileSync(join(LIBRARY, file), 'utf8')) as AxisPage

export const properties: Property[] = [
  {
    name: 'page copy: a place stays in the list whatever is typed first, and the same words in two places are two fields, in two prints one on the other one',
    fix: 'a field went away under the hand when a mark was typed first, and every 18:05 of a page was one field',
    check: () =>
      holds(fc.record({ mark: fc.constantFrom('¥', '「', '(', '#', '—'), x: fc.integer({ min: 0, max: 900 }), y: fc.integer({ min: 0, max: 900 }) }), 60, ({ mark, x, y }) => {
        const text = (id: string, at: { x: number; y: number }, words = '18:05') => ({ id, text: words, size: 100, frame: { ...at, w: 800, h: 200 } }) as AxisPage['elements'][number]
        const typed = [text('a', { x: 0, y: 0 }, mark)]
        assert(copyOf({}, typed, new Set(['a'])).length === 1 && copyOf({}, typed).length === 0, `${mark} typed first takes the field away`)
        const elements = [text('a', { x: 0, y: 0 }), text('b', { x, y })]
        const fields = arrangeCopy(copyOf({}, elements), { elements }).length
        assert(fields === (Math.max(x, y) <= 35 ? 1 : 2), `${x}, ${y} apart: ${fields} fields`)
      }),
  },
  {
    name: 'page copy: every word of a library poster is in the list once, and what is deleted there is gone and leaves a page that opens',
    fix: 'no past bug: written with the list of all the words of a page',
    check: () =>
      holds(fc.record({ file: fc.constantFrom(...FILES), at: fc.nat() }), 120, ({ file, at }) => {
        const page = read(file)
        const spots = copyOf(page, page.elements)
        const groups = arrangeCopy(spots, page)
        const listed = groups.flatMap(({ spots }) => spots.map(({ key }) => key))
        assert(listed.length === spots.length && new Set(listed).size === spots.length, `${file}: ${listed.length} of ${spots.length} places are listed`)
        for (const element of page.elements) {
          if ('text' in element && /[\p{L}\p{N}]/u.test(element.text) && !page.overrides?.[element.id]?.hidden) assert(spots.some((spot) => spot.element === element.id && spot.text === element.text), `${file}: ${element.id} is not listed`)
        }
        const said = contentOf(page)
        assert(spots.every(({ text }) => said.includes(text)), `${file}: a word is not remembered`)
        const going = groups.filter(({ spots }) => spots.every(({ goes }) => goes))
        if (!going.length) return
        const gone = going[at % going.length].spots
        const next = dropCopy(page, gone)
        const left = copyOf(next, next.elements).map(({ key }) => key)
        assert(left.length === spots.length - gone.length && !gone.some(({ key }) => left.includes(key)), `${file}: deleting ${gone[0].text} left ${left.length} of ${spots.length}`)
        const result = resolvePage(next, tools)
        assert('elements' in result && !result.issues.some(({ level }) => level === 'error'), `${file}: ${JSON.stringify(result.issues)}`)
      }),
  },
]

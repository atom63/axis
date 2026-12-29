import { freeFrame, HANDLES, turnBack, type Handle, type Point } from '../../src/layout-editor/frames'
import { scaleText, widenText, wordsBox } from '../../src/layout-editor/textBox'
import { pageGrid, type Rect } from '../../src/page/grid'
import { TEXT_DEFAULTS, TEXT_RANGES } from '../../src/page/resolve'
import { setText } from '../../src/page/text'
import type { Align } from '../../src/page/types'
import { loadFaces, type FaceName } from '../../src/tools/layout/face'
import { loadPhrases } from '../../src/tools/layout/phrases'
import { readToolAsset } from '../toolAssets'
import { assert, fc, holdsAsync, type Property } from './harness'

const FACES: FaceName[] = ['hanSans', 'hanSongLight', 'monoBold']
const grid = pageGrid('4:5')!
const align = fc.constantFrom<Align>('start', 'center', 'end')
const cases = fc.record({
  said: fc.constantFrom('1', '旧书', '今晚当猪', 'Echo', 'Night market', '每周五晚上的旧书市集', 'A lamp does more than light a room', '便利店门口，04:12'),
  face: fc.constantFrom(...FACES),
  size: fc.integer({ min: 24, max: 260 }),
  leading: fc.constantFrom(1, 1.2, 1.6),
  tracking: fc.constantFrom(0, 40, -20),
  vertical: fc.boolean(),
  frame: fc.record({ x: fc.integer({ min: -400, max: 600 }), y: fc.integer({ min: -400, max: 900 }), w: fc.integer({ min: 500, max: 3000 }), h: fc.integer({ min: 500, max: 1800 }) }),
  align,
  anchor: align,
  rotate: fc.constantFrom(0, 0, 90, -15, 8),
}).filter(({ said, face }) => face !== 'monoBold' || /^[ -~]+$/.test(said))
type Case = typeof cases extends fc.Arbitrary<infer T> ? T : never
const ready = () => Promise.all([loadFaces(FACES, readToolAsset), loadPhrases(readToolAsset)])
const wordsOf = ({ said, face, size, leading, tracking, vertical, align, anchor }: Case) => ({ text: { ...TEXT_DEFAULTS, text: said, face, size, leading, tracking, vertical }, align, anchor })
const middle = ({ x, y, w, h }: Rect): Point => ({ x: x + w / 2, y: y + h / 2 })
/** A point of a box as it is on the page, turned about the box's middle. */
function onPage(box: Rect, point: Point, rotate: number): Point {
  const at = middle(box)
  const arm = turnBack({ x: point.x - at.x, y: point.y - at.y }, -rotate)
  return { x: at.x + arm.x, y: at.y + arm.y }
}
const near = (a: Point, b: Point, by: number) => Math.hypot(a.x - b.x, a.y - b.y) <= by
const corner = (box: Rect, { x, y }: Handle, way: 1 | -1): Point => ({ x: middle(box).x + (way * x * box.w) / 2, y: middle(box).y + (way * y * box.h) / 2 })

export const properties: Property[] = [
  {
    name: 'text box: the box round the words is no larger than their frame, and in it they stand where they stood',
    fix: 'words in a frame far larger than they are were marked by that frame, and had no handles when it ran off the page',
    check: async () => {
      await ready()
      await holdsAsync(cases, 200, async (given) => {
        const words = wordsOf(given)
        const box = wordsBox(words, given.frame, given.rotate)
        const before = setText(words.text, given.frame, given.align, given.anchor)
        // Words that fill or overrun their frame need no other.
        if (before.over.w || before.over.h || before.cut.length) return
        assert(box, 'there is no box round the words')
        const now = setText(words.text, box!, given.align, given.anchor)
        assert(now.runs.length === before.runs.length, 'the lines break elsewhere')
        now.runs.forEach((run, i) => assert(near(onPage(box!, run, given.rotate), onPage(given.frame, before.runs[i], given.rotate), 1), `a line moved: ${JSON.stringify([run.x, run.y, before.runs[i].x, before.runs[i].y])}`))
        const long = given.vertical ? [box!.h, now.box.h] : [box!.w, now.box.w]
        // Several words are broken for the length of their frame, and may need all of it.
        assert(long[0] <= long[1] + given.size || given.said.includes(' '), `the box is longer than its lines: ${long.join()}`)
      })
    },
  },
  {
    name: 'text box: a corner sizes the type with the lines breaking where they did, and the corner across stays',
    fix: 'companion',
    check: async () => {
      await ready()
      await holdsAsync(fc.record({ given: cases, corner: fc.constantFrom(...HANDLES.filter(({ x, y }) => x && y)), by: fc.record({ x: fc.integer({ min: -500, max: 500 }), y: fc.integer({ min: -500, max: 500 }) }) }), 200, async ({ given, corner: handle, by }) => {
        const words = wordsOf(given)
        const box = wordsBox(words, given.frame, given.rotate)
        if (!box) return
        const scaled = scaleText(words, box, handle, by, given.rotate, TEXT_RANGES.size)
        assert(scaled.size >= TEXT_RANGES.size[0] && scaled.size <= TEXT_RANGES.size[1], `the size leaves its range: ${scaled.size}`)
        // Moved by a hand afterwards, a box goes by whole px.
        const whole = freeFrame(grid, scaled.frame) as Rect
        const lines = (size: number, at: Rect) => setText({ ...words.text, size }, at, given.align, given.anchor).runs.map(({ text }) => text).join('|')
        assert(lines(given.size, box) === lines(scaled.size, scaled.frame), 'the lines break elsewhere')
        assert(lines(scaled.size, whole) === lines(scaled.size, scaled.frame), 'the lines break elsewhere once the box is moved')
        assert(near(onPage(box, corner(box, handle, -1), given.rotate), onPage(scaled.frame, corner(scaled.frame, handle, -1), given.rotate), 1), 'the corner across moved')
      })
    },
  },
  {
    name: 'text box: a side changes how long the lines are, the box is as deep as they are, and the type keeps its size',
    fix: 'companion',
    check: async () => {
      await ready()
      await holdsAsync(fc.record({ given: cases, end: fc.constantFrom(1 as const, -1 as const), by: fc.integer({ min: -900, max: 600 }) }), 150, async ({ given, end, by }) => {
        const words = wordsOf(given)
        const box = wordsBox(words, given.frame, given.rotate)
        if (!box) return
        const handle: Handle = given.vertical ? { x: 0, y: end } : { x: end, y: 0 }
        const wide = widenText(words, box, handle, { x: by, y: by }, given.rotate)
        const { over } = setText(words.text, wide, given.align, given.anchor)
        assert(!(given.vertical ? over.w : over.h), `the lines run out of the box: ${JSON.stringify(over)}`)
        const [was, now] = given.vertical ? [box.h, wide.h] : [box.w, wide.w]
        assert(Math.abs(now - Math.max(Math.min(given.size, was), was + by * end)) <= 0.51, `the side is not where it was pulled to: ${now}`)
      })
    },
  },
]

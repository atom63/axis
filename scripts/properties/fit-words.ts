import { besideFrame, onGrid } from '../../src/layout-editor/frames'
import { faceFor, fitWords, type Standing } from '../../src/layout-editor/fitWords'
import { frameRect, pageGrid, type Rect } from '../../src/page/grid'
import { resolvePage, TEXT_DEFAULTS } from '../../src/page/resolve'
import { setText } from '../../src/page/text'
import type { Align, Frame } from '../../src/page/types'
import { loadFaces, type FaceName } from '../../src/tools/layout/face'
import { missingIn } from '../../src/tools/layout/type/setter'
import { tools } from '../../src/tools'
import { loadPhrases } from '../../src/tools/layout/phrases'
import { readToolAsset } from '../toolAssets'
import { assert, fc, holdsAsync, type Property } from './harness'

const FACES: FaceName[] = ['hanSans', 'hanSongLight']
const grid = pageGrid('4:5')!
const said = fc.constantFrom('旧书', '今晚当猪', 'Echo', 'Night market', '唱片交换', '海上末班船')
const typed = fc.constantFrom('唱片', '今晚一起去海边当猪吧', 'Night market by the harbour', '每周五晚上的旧书市集', 'Saturday, all night long', 'A lamp does more than light a room. It also decides where the room begins to go dark.')
const align = fc.constantFrom<Align>('start', 'center', 'end')
/** On the grid, free within the margins, or far larger than the page from a corner on it, as one line is set. */
const frames: fc.Arbitrary<Frame> = fc.oneof(
  fc.tuple(fc.integer({ min: 1, max: 7 }), fc.integer({ min: 3, max: 5 }), fc.integer({ min: 1, max: 8 }), fc.integer({ min: 2, max: 6 })).map(([x, w, y, h]): Frame => ({ columns: [x, x + w], rows: [y, y + h] })),
  fc.record({ x: fc.integer({ min: 96, max: 600 }), y: fc.integer({ min: 96, max: 900 }), w: fc.integer({ min: 400, max: 900 }), h: fc.integer({ min: 200, max: 900 }) }),
  fc.record({ x: fc.integer({ min: 96, max: 300 }), y: fc.integer({ min: 96, max: 900 }), w: fc.constant(3000), h: fc.constant(1500) }),
)
const cases = fc.record({ said, typed, face: fc.constantFrom(...FACES), size: fc.integer({ min: 30, max: 260 }), leading: fc.constantFrom(1, 1.2, 1.6), vertical: fc.boolean(), frame: frames, align, anchor: align, below: fc.boolean() })
const around = (a: Rect, b: Rect) => ({ l: Math.min(a.x, b.x), t: Math.min(a.y, b.y), r: Math.max(a.x + a.w, b.x + b.w), b: Math.max(a.y + a.h, b.y + b.h) })
const loose = (frame: Frame) => !onGrid(frame) && frame.w === 3000
const ready = () => Promise.all([loadFaces(FACES, readToolAsset), loadPhrases(readToolAsset)])

function stand({ said, face, size, leading, vertical, frame, align, anchor, below }: { said: string; face: FaceName; size: number; leading: number; vertical: boolean; frame: Frame; align: Align; anchor: Align; below: boolean }) {
  // A frame larger than the page holds its words at the corner it starts from, and one line of them.
  const own = loose(frame) ? { vertical: false, align: 'start' as const, anchor: 'start' as const } : { vertical, align, anchor }
  const text = { ...TEXT_DEFAULTS, text: said, face, size, leading, vertical: own.vertical }
  const before = setText(text, frameRect(grid, frame), own.align, own.anchor)
  const { x, y, w, h } = before.box
  const next: Rect = { x, y: y + h + 40, w: Math.max(w, 400), h: 80 }
  const standing: Standing = { text, frame, align: own.align, anchor: own.anchor, rotate: 0, grid, others: below ? [next] : [] }
  return { standing, before, next }
}

export const properties: Property[] = [
  {
    name: 'fit words: words typed over others run no further off the page, out of the frame or over a neighbour, unless they are already at their smallest',
    fix: 'words typed over others kept their size and frame, ran off the page and over what stood beside them',
    check: async () => {
      await ready()
      await holdsAsync(cases, 400, async (given) => {
        const { standing, before, next } = stand(given)
        const fit = fitWords(standing, given.typed)
        assert(fit.size <= given.size, 'typing makes the type larger')
        const now = setText({ ...standing.text, text: given.typed, size: fit.size }, frameRect(grid, fit.frame!), standing.align, standing.anchor)
        // At the least size there is nothing more to give.
        if (fit.size <= Math.max(8, given.size * 0.16)) return
        const room = around(grid.area, before.box)
        const { x, y, w, h } = now.box
        assert(x >= room.l - 2 && y >= room.t - 2 && x + w <= room.r + 2 && y + h <= room.b + 2, `the words run off the page: ${JSON.stringify(now.box)}`)
        assert(now.over.w <= before.over.w + 2 && now.over.h <= before.over.h + 2, `the words run out of their frame: ${JSON.stringify(now.over)}`)
        assert(before.cut.length > 0 || !now.cut.length, `a word is cut in two: ${now.cut.join()}`)
        const over = Math.min(x + w, next.x + next.w) - Math.max(x, next.x) > 2 && Math.min(y + h, next.y + next.h) - Math.max(y, next.y) > 2
        assert(!given.below || !over, 'the words run over what stands under them')
      })
    },
  },
  {
    name: 'fit words: the words that were there keep their size and frame, whatever was typed between',
    fix: 'companion',
    check: async () => {
      await ready()
      await holdsAsync(cases, 200, async (given) => {
        const { standing } = stand(given)
        const fit = fitWords(standing, given.said)
        assert(fit.size === given.size && JSON.stringify(fit.frame) === JSON.stringify(given.frame), `${JSON.stringify(fit)} is not what it was`)
      })
    },
  },
  {
    name: 'fit words: words on a card stay on it, and a turned line stays whole, about the middle it had',
    fix: 'words typed on a card ran out of it, and turned ones were fitted as if they stood upright',
    check: async () => {
      await ready()
      await holdsAsync(fc.record({ typed, size: fc.integer({ min: 40, max: 120 }), align, anchor: align, w: fc.integer({ min: 500, max: 900 }), turn: fc.constantFrom(90, -90, 270) }), 200, async ({ typed, size, align, anchor, w, turn }) => {
        const text = { ...TEXT_DEFAULTS, text: '旧书', face: FACES[0], size, leading: 1.2 }
        const card: Rect = { x: 300, y: 500, w: w + 60, h: 300 }
        const frame = { x: 330, y: 530, w, h: 240 }
        const fit = fitWords({ text, frame, align, anchor, rotate: 0, grid, others: [card] }, typed)
        const { box } = setText({ ...text, text: typed, size: fit.size }, frameRect(grid, fit.frame!), align, anchor)
        assert(fit.size < 0.16 * size || (box.y >= card.y - 2 && box.y + box.h <= card.y + card.h + 2), `the words leave their card: ${JSON.stringify(box)}`)
        // A line up the middle of the page: turned, it has the page's height, and not its width, to stand in.
        const line = { x: 800 - 1300, y: 900, w: 2600, h: 200 }
        const now = fitWords({ text: { ...text, size: 100 }, frame: line, align: 'center', anchor: 'center', rotate: turn, grid, others: [] }, '今晚一起去海边当猪吧还要吃宵夜呢')
        assert(now.size === 100 && JSON.stringify(now.frame) === JSON.stringify(line), `a turned line with room is set anew: ${JSON.stringify(now)}`)
      })
    },
  },
  {
    name: 'fit words: Chinese typed over Latin is seen, in a Chinese face of the page, about as large as what it replaces',
    fix: 'Chinese typed into a text set in a Latin face was not drawn at all',
    check: async () => {
      await Promise.all([ready(), loadFaces(['bebas', 'interTight', 'poppinsBold'], readToolAsset)])
      await holdsAsync(fc.record({ face: fc.constantFrom<FaceName>('bebas', 'interTight', 'poppinsBold'), size: fc.integer({ min: 60, max: 260 }), typed: fc.constantFrom('旧书', '春天', '唱片 2'), own: fc.boolean() }), 60, async ({ face, size, typed, own }) => {
        const frame = { x: 96, y: 96, w: 1400, h: 900 }
        const read = resolvePage({ format: 'axis/2', canvas: '4:5', elements: [{ id: 'latin', text: 'Night market', face, size, frame }, ...(own ? [{ id: 'han', text: '夜市', face: 'hanSongLight' as const, size: 90 }] : [])] }, tools)
        assert('elements' in read, 'the page does not open')
        const text = { ...TEXT_DEFAULTS, text: 'Night market', face, size, leading: 1 }
        const next = faceFor(read, text, typed)
        assert(next === (own ? 'hanSongLight' : 'hanSans') && faceFor(read, text, 'Spring') === face, `${typed} is set in ${next}`)
        assert(!missingIn({ role: 'row', text: typed.replace(/\s/g, ''), face: next, size, x: 0, y: 0 }).length, `${next} has no ${typed}`)
        const fit = fitWords({ text, frame, align: 'start', anchor: 'start', rotate: 0, grid, others: [] }, typed, next)
        assert(fit.size > 0.85 * size, `${typed} is set at ${fit.size} and not ${size}`)
      })
    },
  },
  {
    name: 'layout frames: a copy never lies on its original while the grid has another place for it',
    fix: 'a copy was put exactly over its original, so nothing seemed to happen',
    check: () =>
      holdsAsync(frames, 300, async (frame) => {
        const next = besideFrame(grid, frame)
        assert(onGrid(frame) === onGrid(next), 'a copy leaves the grid')
        const [a, b] = [frameRect(grid, frame), frameRect(grid, next)]
        assert(a.x !== b.x || a.y !== b.y, `the copy is not seen: ${JSON.stringify(next)}`)
        assert(Math.abs(a.w - b.w) < 1e-6 && Math.abs(a.h - b.h) < 1e-6, 'a copy has another size')
      }),
  },
]

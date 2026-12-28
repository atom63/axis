import { createRng } from '../../src/engine/rng'
import { sheetUniforms } from '../../src/page/effects'
import { frameRect } from '../../src/page/grid'
import { resolvePage } from '../../src/page/resolve'
import type { ResolvedPage } from '../../src/page/types'
import { tools } from '../../src/tools'
import { traceEdge, traceMarks, traceMilk, traceWear } from '../../src/tools/pieces/trace'
import { assert, fc, holds, type Property } from './harness'

const GREY: [number, number, number] = [154, 156, 152]
const sheet = fc.record({ w: fc.integer({ min: 60, max: 700 }), h: fc.integer({ min: 60, max: 700 }), cloud: fc.integer({ min: 0, max: 10 }).map((value) => value / 10), salt: fc.integer({ min: 0, max: 999_999 }) })
const alphas = ({ data }: { data: Uint8Array }) => Array.from({ length: data.length / 4 }, (_, i) => data[i * 4 + 3])
const mean = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / list.length
const count = (svg: string) => svg.split('<path').length - 1

export const properties: Property[] = [
  {
    name: 'tracing paper: more haze hides more, a sheet without clouds is even, and another seed is another sheet',
    fix: '(companion) Tracing Paper, new with this check',
    check: () => {
      holds(sheet, 60, ({ w, h, cloud, salt }) => {
        const [thin, thick] = [0.3, 0.6].map((milk) => alphas(traceMilk({ w, h, milk, cloud }, GREY, salt)))
        assert(thin.every((value, i) => value <= thick[i]), 'more haze hides less somewhere')
        assert(mean(thick) > mean(thin) + 20, 'more haze hides no more')
        const even = alphas(traceMilk({ w, h, milk: 0.5, cloud: 0 }, GREY, salt))
        assert(Math.max(...even) - Math.min(...even) <= 5, 'a sheet without clouds is not even')
        const [one, other] = [salt, salt + 1000].map((from) => alphas(traceMilk({ w, h, milk: 0.5, cloud: 1 }, GREY, from)))
        assert(one.some((value, i) => Math.abs(value - other[i]) > 6), 'two sheets are clouded alike')
      })
    },
  },
  {
    name: 'tracing paper: no scratches at 0, more of them further right, and none with a broken number',
    fix: '(companion) Tracing Paper, new with this check',
    check: () => {
      holds(fc.record({ w: fc.integer({ min: 900, max: 2900 }), h: fc.integer({ min: 900, max: 2900 }), seed: fc.integer({ min: 0, max: 9999 }) }), 60, ({ w, h, seed }) => {
        const [none, few, many] = [0, 0.3, 1].map((amount) => traceMarks(w, h, amount, createRng(seed)))
        assert(none === '', 'a clean sheet has marks')
        const there = new Set(many.match(/<path[^>]*>/g))
        assert(count(few) < count(many) && few.match(/<path[^>]*>/g)?.every((mark) => there.has(mark)), 'more scratches are not the fewer ones and some')
        assert(!/NaN|Infinity/.test(many), 'a mark stands nowhere')
      })
    },
  },
  {
    name: 'tracing paper: the more ink wear, the more bare paper, and never all of it',
    fix: '(companion) Tracing Paper, new with this check',
    check: () => {
      const bare = [0.1, 0.3, 0.5, 0.75, 1].map((amount) => mean(alphas(traceWear(amount, GREY))) / 255)
      assert(bare.every((share, i) => !i || share > bare[i - 1]), `more wear takes off less: ${bare.join(' ')}`)
      assert(bare[bare.length - 1] < 0.6, 'nothing is left of the ink')
    },
  },
  {
    name: 'tracing paper: its edge is not ruled, stays inside the frame and leaves it by a few px at most',
    fix: '(companion) Tracing Paper, new with this check',
    check: () => {
      const box = fc.record({ x: fc.integer({ min: -40, max: 400 }), y: fc.integer({ min: -40, max: 400 }), w: fc.integer({ min: 60, max: 2900 }), h: fc.integer({ min: 60, max: 2900 }), seed: fc.integer({ min: 0, max: 9999 }) })
      holds(box, 200, ({ seed, ...frame }) => {
        const points = [...traceEdge(frame, 2, createRng(seed)).matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, a, b]) => [Number(a) - frame.x, Number(b) - frame.y])
        assert(points.length === 20, 'the edge has another number of points')
        const depths = points.map(([a, b]) => Math.min(a, b, frame.w - a, frame.h - b))
        assert(depths.every((depth) => depth >= -0.02 && depth <= 6.02), `the edge leaves its frame by ${Math.min(...depths)} to ${Math.max(...depths)}`)
        assert(new Set(depths.map((depth) => Math.round(depth * 10))).size > 3, 'the edge is ruled')
      })
    },
  },
  {
    name: 'tracing paper: the paper of the page gives way to the whole sheet, whatever the proportions of its frame',
    fix: 'a sheet showed a second edge inside its own where the paper of the page stopped short',
    check: () => {
      const frame = fc.record({ x: fc.integer({ min: 0, max: 700 }), y: fc.integer({ min: 0, max: 900 }), w: fc.integer({ min: 200, max: 1600 }), h: fc.integer({ min: 200, max: 1600 }) })
      holds(frame, 60, (at) => {
        const page = resolvePage({ format: 'axis/2', elements: [{ id: 'sheet', tool: 'tracing-paper', frame: at }] }, tools) as ResolvedPage
        const element = page.elements[0]
        assert(element.frame, 'the sheet has no frame')
        const box = frameRect(page.grid, element.frame)
        const [x, y, halfW, halfH] = sheetUniforms(page, 0).uSheet0
        const off = [x - halfW - box.x, y - halfH - box.y, 2 * halfW - box.w, 2 * halfH - box.h]
        assert(off.every((by) => Math.abs(by) < 0.01), `the paper gives way ${off.map((by) => Math.round(by)).join(', ')} px off the sheet`)
      })
    },
  },
]

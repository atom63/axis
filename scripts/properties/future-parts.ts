import { parsePath } from '../../src/shape/path'
import { futurePartsTool } from '../../src/tools/future-parts'
import { FUTURE_PARTS, type FuturePart } from '../../src/tools/future-parts/kinds'
import { buildToolRequest } from '../../src/tools/request'
import { assert, fc, holds, type Property } from './harness'

const KINDS = Object.keys(FUTURE_PARTS) as FuturePart[]
const asked = fc.record({
  kind: fc.constantFrom(...KINDS),
  // The metal is the same outline under its shine, and much slower with it.
  dense: fc.integer({ min: 0, max: 20 }).map((share) => share / 20),
  line: fc.integer({ min: 2, max: 28 }).map((share) => share / 2),
  run: fc.integer({ min: 0, max: 99 }).map((share) => share / 100),
  seed: fc.integer({ min: 1, max: 500 }),
  size: fc.option(fc.record({ w: fc.integer({ min: 120, max: 1200 }), h: fc.integer({ min: 60, max: 1200 }) }), { nil: undefined }),
})
type Asked = typeof asked extends fc.Arbitrary<infer T> ? T : never

const draw = ({ seed, size, ...settings }: Asked, more: Record<string, string> = {}) => {
  const request = buildToolRequest(futurePartsTool, {
    seed, inputs: {},
    parameters: { 'future.look': 'flat', ...Object.fromEntries(Object.entries(settings).map(([key, value]) => [`future.${key}`, value])), ...more },
  })
  return futurePartsTool.run(size ? { ...request, place: { ...request.place, ...size } as typeof request.place } : request)
}

export const properties: Property[] = [
  {
    name: 'future parts: each draws inside its own box, at any size and setting',
    fix: 'the thorns of a corner ran out of the sheet, and a tall capsule window grew to three times its width',
    check: () =>
      holds(asked, 160, (given) => {
        const { svg, ink } = draw(given)
        assert(!/NaN|undefined|Infinity/.test(svg), 'a number is missing')
        assert(/<path d="M/.test(svg), 'nothing is drawn')
        // What is turned, masked or cut off at an edge is not where it is drawn, so only the rest is measured.
        if (!ink || /mask=|rotate\(/.test(svg)) return
        const scale = [...svg.matchAll(/scale\(([\d.]+)\)/g)].reduce((all, [, s]) => all * Number(s), 1)
        const slack = (given.line * 2 + 1) * scale
        const shown = svg.replace(/<clipPath.*?<\/clipPath><g clip-path=.*?<\/g>/gs, '')
        for (const [, d] of shown.matchAll(/<path d="([^"]+)"/g)) {
          let from = { x: 0, y: 0 }
          for (const segment of parsePath(d) ?? []) {
            if (segment.to === 'Z') continue
            // The middle of a curve, as its handles may lie outside what it draws.
            const end = segment.points[segment.points.length - 1]
            const spots = segment.to === 'C' ? [{ x: (from.x + 3 * segment.points[0].x + 3 * segment.points[1].x + end.x) / 8, y: (from.y + 3 * segment.points[0].y + 3 * segment.points[1].y + end.y) / 8 }, end] : [end]
            from = end
            for (const { x, y } of spots) assert(x * scale >= -slack && x * scale <= ink.w + slack && y * scale >= -slack && y * scale <= ink.h + slack, `a point at ${x} ${y} lies out of the box of ${ink.w / scale} by ${ink.h / scale}`)
          }
        }
      }),
  },
  {
    name: 'future parts: a frame or a strip fills the box it is given, anything else keeps its shape in it',
    fix: 'no past bug: written with the tool',
    check: () =>
      holds(asked, 80, (given) => {
        const { ink } = draw(given)
        const { w, h, cut } = FUTURE_PARTS[given.kind]
        const wanted = cut && given.size ? given.size.w / given.size.h : w / h
        assert(ink && Math.abs(ink.w / ink.h / wanted - 1) < 0.001, `${given.kind} is ${ink!.w} by ${ink!.h}`)
      }),
  },
  {
    name: 'future parts: a round ends as it began and moves in between, and the same settings are the same picture',
    fix: 'no past bug: written with the tool',
    check: () =>
      holds(asked, 60, (given) => {
        const first = draw({ ...given, run: 0 }).svg
        assert(first === draw({ ...given, run: 1 }).svg, 'the loop ends on another picture')
        assert([0.13, 0.37].some((run) => draw({ ...given, run }).svg !== first), 'it stands still')
        assert(draw({ ...given, run: 0 }).svg === first, 'the same settings gave another picture')
      }),
  },
  {
    name: 'future parts: one ink only, the one that was picked',
    fix: 'no past bug: written with the tool',
    check: () =>
      holds(asked, 60, (given) => {
        // Black and white in a mask say what shows; they are not inks.
        const colours = (svg: string) => new Set([...svg.replace(/<mask.*?<\/mask>/gs, '').matchAll(/(?:fill|stroke)="(#[0-9a-f]{3,8})"/gi)].map(([, colour]) => colour))
        const [ink, accent] = ['ink', 'accent'].map((colour) => [...colours(draw(given, { 'future.colour': colour, 'palette.preset': 'paper-moss' }).svg)])
        assert(accent.length <= ink.length && accent.some((colour) => !ink.includes(colour)), `ink ${ink}, accent ${accent}`)
        assert(accent.filter((colour) => !ink.includes(colour)).length === 1, `it is drawn in ${accent}`)
      }),
  },
]

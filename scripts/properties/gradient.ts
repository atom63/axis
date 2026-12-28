import { decodeJpegBytes } from '../../src/tools/image/raster'
import { makeToolCanvas } from '../../src/tools/canvas'
import { gradientTool } from '../../src/tools/gradient'
import { tubeLine } from '../../src/tools/gradient/tube'
import { createRng } from '../../src/engine/rng'
import { buildToolRequest } from '../../src/tools/request'
import { assert, fc, holds, type Property } from './harness'

const SHAPES = ['arc', 'bands', 'silk', 'tube', 'fold', 'metal'] as const
const asked = fc.record({
  shape: fc.constantFrom(...SHAPES),
  size: fc.constantFrom(0.5, 1, 2),
  bend: fc.constantFrom(0, 0.5, 1),
  turn: fc.integer({ min: -180, max: 180 }),
  grain: fc.constantFrom(0, 0.5, 1),
  palette: fc.constantFrom(...gradientTool.palettes.map(({ id }) => id)),
  page: fc.constantFrom([120, 150] as const, [214, 120] as const, [120, 214] as const),
  seed: fc.integer({ min: 1, max: 9999 }),
})
type Asked = typeof asked extends fc.Arbitrary<infer T> ? T : never

const draw = ({ shape, size, bend, turn, grain, palette, page, seed }: Asked, flow: number) =>
  gradientTool.run(buildToolRequest(gradientTool, {
    seed, canvas: makeToolCanvas(page[0], page[1], 0.08),
    parameters: { 'gradient.shape': shape, 'gradient.size': size, 'gradient.bend': bend, 'gradient.turn': turn, 'gradient.grain': grain, 'gradient.flow': flow, 'palette.preset': palette },
  })).svg

const pixels = (svg: string) => decodeJpegBytes(Uint8Array.from(atob(svg.match(/base64,([^"]+)/)![1]), (c) => c.charCodeAt(0))).data
/** How far two pictures are from each other, 0 to 255 a channel. */
function apart(a: ArrayLike<number>, b: ArrayLike<number>) {
  let sum = 0
  for (let i = 0; i < a.length; i += 1) sum += Math.abs(a[i] - b[i])
  return sum / a.length
}

export const properties: Property[] = [
  {
    name: 'gradient: its flow closes, moves in every shape, and does not jump where it closes',
    fix: 'no past bug: written with the tool',
    check: async () => {
      const examples = SHAPES.map((shape) => ({ shape, size: 1, bend: 0.5, turn: 0, grain: 0, palette: 'grad-chalk', page: [120, 150] as const, seed: 3 }))
      holds(asked, 30, (given) => {
        const still = draw(given, 0)
        assert(still === draw(given, 1), 'the end is another picture')
        const from = pixels(still)
        assert(still !== draw(given, 0.5), 'it stands still')
        const step = apart(from, pixels(draw(given, 0.01)))
        const seam = apart(from, pixels(draw(given, 0.99)))
        assert(seam < 2 * step + 2 && step < 16, `it jumps: ${step.toFixed(1)} on from the start, ${seam.toFixed(1)} before the end`)
      }, { examples })
    },
  },
  {
    name: 'gradient: the tube never turns tighter than it is thick, however little it bends',
    fix: 'found in review: a loop pulled straight closed to nothing on the way, and the tube tore',
    check: async () => {
      const bends = fc.integer({ min: 0, max: 20 }).map((n) => n / 20)
      holds(fc.record({ seed: fc.integer({ min: 1, max: 9999 }), bend: bends, flow: bends }), 200, ({ seed, bend, flow }) => {
        const { mid, thick } = tubeLine({ bend, flow, rng: createRng(seed * 4409 + 31) })
        for (let i = 4; i + 4 < mid.length; i += 1) {
          const [a, b, c] = [mid[i - 4], mid[i], mid[i + 4]]
          const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]]
          const turn = Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy))
          const radius = (Math.hypot(ux, uy) + Math.hypot(vx, vy)) / 2 / turn
          assert(radius > thick, `at ${i} it turns on ${radius.toFixed(3)}, and is ${thick} thick`)
        }
      })
    },
  },
]

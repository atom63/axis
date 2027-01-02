import { createRng } from '../../src/engine/rng'
import { drawn } from '../../src/tools/object-3d/draw'
import { COLOURS, FINISHES, LIGHTS } from '../../src/tools/object-3d/finishes'
import { isThing, SOLIDS, type SolidKind, type ThornKind } from '../../src/tools/object-3d/kinds'
import { painted } from '../../src/tools/object-3d/paint'
import { melted, type Solid } from '../../src/tools/object-3d/solid'
import { thing } from '../../src/tools/object-3d/things'
import { thorns } from '../../src/tools/object-3d/thorns'
import { assert, fc, holds, type Property } from './harness'

const KINDS = Object.keys(SOLIDS) as SolidKind[]
const THINGS = KINDS.filter(isThing)

const asked = fc.record({
  kind: fc.constantFrom(...KINDS.filter((kind): kind is ThornKind => !isThing(kind))),
  seed: fc.integer({ min: 1, max: 5000 }),
  dense: fc.integer({ min: 0, max: 20 }).map((share) => share / 20),
  weight: fc.integer({ min: 10, max: 40 }).map((share) => share / 20),
  long: fc.integer({ min: 8, max: 32 }).map((share) => share / 20),
})
type Asked = typeof asked extends fc.Arbitrary<infer T> ? T : never

// A coarse grid, but no coarser than a draft's for the thin ones.
const build = ({ kind, seed, ...numbers }: Asked) => melted(thorns(kind, { ...numbers, rng: createRng(seed), steps: 20 }), ['vine', 'flare', 'frame'].includes(kind) ? 174 : 100)

/** Without a hole, and not inside out. */
function closed({ positions, normals, indices }: Solid) {
  assert(indices.length > 120, 'there is hardly anything there')
  assert(positions.every(Number.isFinite) && normals.every(Number.isFinite), 'a number is missing')
  const edges = new Map<number, number>()
  const points = positions.length / 3
  let volume = 0
  for (let k = 0; k < indices.length; k += 3) {
    const face = [indices[k], indices[k + 1], indices[k + 2]]
    face.forEach((a, i) => {
      const b = face[(i + 1) % 3]
      // Each edge is walked as often one way as the other.
      const key = Math.min(a, b) * points + Math.max(a, b)
      edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1))
    })
    const [a, b, c] = face.map((v) => positions.subarray(v * 3, v * 3 + 3))
    volume += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])
  }
  assert([...edges.values()].every((left) => left === 0), 'there is a hole in it')
  assert(volume > 0, 'it is inside out')
}

/** Something is drawn, and nothing of it touches the edge. */
function within(data: Uint8Array, width: number, height: number) {
  let seen = 0
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    if (!data[(y * width + x) * 4 + 3]) continue
    seen += 1
    assert(x > 0 && y > 0 && x < width - 1 && y < height - 1, `it runs out of the picture at ${x} ${y}`)
  }
  assert(seen > 20, 'nothing is drawn')
}

export const properties: Property[] = [
  {
    name: '3D object: every solid is closed and faces out',
    fix: 'no past bug: written with the tool',
    check: () =>
      holds(asked, 40, (given) => {
        closed(build(given))
      }),
  },
  {
    name: '3D object: a thin frame stays in one piece on the grid of a draft',
    fix: 'the sides of a light frame were cut where they are thinnest, so it fell into four corners while it was turned',
    check: () =>
      holds(asked, 15, (given) => {
        const { positions, indices } = melted(thorns('frame', { ...given, weight: 0.5, rng: createRng(given.seed), steps: 36 }), 174)
        const top = Array.from({ length: positions.length / 3 }, (_, v) => v)
        const root = (v: number): number => (top[v] === v ? v : (top[v] = root(top[v])))
        for (let k = 0; k < indices.length; k += 3) {
          top[root(indices[k + 1])] = root(indices[k])
          top[root(indices[k + 2])] = root(indices[k])
        }
        const sizes = new Map<number, number>()
        for (let v = 0; v < top.length; v += 1) sizes.set(root(v), (sizes.get(root(v)) ?? 0) + 1)
        assert(Math.max(...sizes.values()) > top.length * 0.9, `its largest piece holds ${Math.max(...sizes.values())} of ${top.length} points`)
      }),
  },
  {
    name: '3D object: a picture stays inside its box at any angle',
    fix: 'no past bug: written with the tool',
    check: () =>
      holds(fc.record({ solid: asked, turn: fc.integer({ min: 0, max: 99 }).map((share) => share / 100), tilt: fc.integer({ min: -90, max: 90 }) }), 25, ({ solid: given, turn, tilt }) => {
        const solid = build(given)
        const { w, h } = SOLIDS[given.kind]
        const width = Math.round((w * 160) / Math.max(w, h))
        const height = Math.round((h * 160) / Math.max(w, h))
        const shot = { tilt, look: 'chrome' as const, tint: '#ff3300', width, height, fine: 2 }
        const { data } = drawn(solid, { ...shot, turn })
        within(data, width, height)
      }),
  },
  {
    name: '3D object: every part of a thing is closed and faces out, on the grid of a draft too',
    fix: 'no past bug: written with the things',
    check: () =>
      holds(fc.record({ kind: fc.constantFrom(...THINGS), cells: fc.integer({ min: 105, max: 130 }) }), 16, ({ kind, cells }) => thing(kind, cells).forEach(closed)),
  },
  {
    name: '3D object: a thing stays inside its box at any angle, in any material and light',
    fix: 'no past bug: written with the things',
    check: () =>
      holds(
        fc.record({
          kind: fc.constantFrom(...THINGS),
          finish: fc.constantFrom(...Object.values(FINISHES)),
          colours: fc.constantFrom(...Object.values(COLOURS)),
          light: fc.constantFrom(...Object.values(LIGHTS)),
          turn: fc.integer({ min: 0, max: 99 }).map((share) => share / 100),
          tilt: fc.integer({ min: -90, max: 90 }),
          lean: fc.integer({ min: -90, max: 90 }),
        }),
        24,
        ({ kind, finish, colours, light, ...view }) => {
          const { w, h } = SOLIDS[kind]
          const width = Math.round((w * 120) / Math.max(w, h))
          const height = Math.round((h * 120) / Math.max(w, h))
          const shot = { ...view, width, height, fine: 2, stuff: finish.parts, five: colours.five, light }
          const solids = thing(kind, 80)
          const { data } = painted(solids, shot)
          within(data, width, height)
          assert(Buffer.from(data).equals(Buffer.from(painted(solids, shot).data)), 'it is not the same twice')
        },
      ),
  },
]

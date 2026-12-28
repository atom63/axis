import { inflateSync } from 'node:zlib'
import { inEvery } from '../../src/layout-editor/inEvery'
import type { AxisPage } from '../../src/page/types'
import { allVersions, removeVersion, withVersions } from '../../src/page/versions'
import { makeToolCanvas } from '../../src/tools/canvas'
import { buildToolRequest } from '../../src/tools/request'
import { textureTool } from '../../src/tools/texture'
import { KINDS } from '../../src/tools/texture/kinds'
import { readToolAsset } from '../toolAssets'
import { assert, fc, holds, type Property } from './harness'

const PALETTES = ['studio-white', 'grad-aquarium', 'ref-pink-black']

function draw(parameters: Record<string, string | number>, page: readonly [number, number], seed: number) {
  const output = textureTool.run(buildToolRequest(textureTool, { seed, canvas: makeToolCanvas(page[0], page[1], 0.08), inputs: { subject: 'sample:horse' }, parameters }))
  assert(output.stats.missingImage === 0, 'the sample is not there')
  return output.svg
}

/** The bytes of the picture, unpacked: whether anything is drawn, and how much of two pictures differs. */
function bytes(svg: string) {
  const png = Buffer.from(svg.match(/base64,([^"]+)/)![1], 'base64')
  const parts: Buffer[] = []
  for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) if (png.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)))
  return inflateSync(Buffer.concat(parts))
}

/** How far a picture stands out from its ground, 0 to 255 on average. */
function standsOut(svg: string) {
  const packed = bytes(svg)
  const ground = svg.match(/<rect [^>]*fill="#([0-9a-f]{6})"/i)![1].match(/../g)!.map((part) => parseInt(part, 16))
  const row = Math.round(packed.length / svgRows(svg))
  const line = new Uint8Array(row - 1)
  let sum = 0
  for (let at = 0; at < packed.length; at += row) {
    // Every row is kept as what it adds to the one above it.
    for (let x = 0; x < line.length; x += 1) line[x] += packed[at + 1 + x]
    for (let x = 0; x < line.length; x += 4) sum += ((Math.abs(line[x] - ground[0]) + Math.abs(line[x + 1] - ground[1]) + Math.abs(line[x + 2] - ground[2])) / 3) * (line[x + 3] / 255)
  }
  assert(packed[0] === 2, 'the rows are packed another way')
  return sum / (packed.length / 4)
}

/** The rows of the picture, from the head of its PNG. */
const svgRows = (svg: string) => Buffer.from(svg.match(/base64,([^"]+)/)![1], 'base64').readUInt32BE(20)

export const properties: Property[] = [
  {
    name: 'texture: a heavier texture stands out more from its ground, on a light one and on a dark one',
    fix: 'on a dark ground flat colours and pixels sank into it as they got heavier',
    check: async () => {
      await textureTool.prepare!(readToolAsset)
      await textureTool.prepareFor?.({}, readToolAsset, { subject: 'sample:horse' })
      for (const palette of ['studio-white', 'ref-black-yellow-orange']) for (const color of ['own', 'ink']) for (const kind of KINDS) {
        const at = (weight: number) => standsOut(draw({ 'texture.kind': kind, 'palette.preset': palette, 'texture.color': color, 'texture.weight': weight }, [160, 200], 1))
        const [light, heavy] = [at(0), at(1)]
        assert(heavy > light, `${kind} in ${color} on ${palette}: ${light.toFixed(1)} at 0, ${heavy.toFixed(1)} at 1`)
      }
    },
  },
  {
    name: 'texture: every texture draws something, at both ends of its weight, and heavier is not the same',
    fix: 'found while drawing it: the weight changed nothing in pixels',
    check: async () => {
      await textureTool.prepare!(readToolAsset)
      await textureTool.prepareFor?.({}, readToolAsset, { subject: 'sample:horse' })
      const cases = KINDS.map((kind) => ({ kind, source: 'photo', palette: 'studio-white', color: 'own', page: [120, 150] as const, seed: 3 }))
      holds(fc.record({ kind: fc.constantFrom(...KINDS), source: fc.constantFrom('photo', 'whole', 'tube', 'silk'), palette: fc.constantFrom(...PALETTES), color: fc.constantFrom('own', 'ink'), page: fc.constantFrom([120, 150] as const, [214, 120] as const), seed: fc.integer({ min: 1, max: 9999 }) }), 30, ({ kind, source, palette, color, page, seed }) => {
        const at = (weight: number) => draw({ 'texture.kind': kind, 'texture.source': source, 'palette.preset': palette, 'texture.color': color, 'texture.weight': weight }, page, seed)
        const [light, heavy] = [at(0), at(1)]
        assert(bytes(heavy).some((byte) => byte !== 0), `${kind}: nothing is drawn`)
        // Large squares in one ink have few steps, so a small page may have none between.
        if (color === 'own' || kind !== 'pixel') assert(light !== heavy, `${kind}: the weight does nothing`)
      }, { examples: cases })
    },
  },
  {
    name: 'texture: the bands slide, and end as they began',
    fix: 'no past bug: written with the tool',
    check: async () => {
      await textureTool.prepare!(readToolAsset)
      await textureTool.prepareFor?.({}, readToolAsset, { subject: 'sample:horse' })
      holds(fc.record({ form: fc.constantFrom('columns', 'rows'), count: fc.integer({ min: 2, max: 10 }), seed: fc.integer({ min: 1, max: 9999 }) }), 12, ({ form, count, seed }) => {
        const at = (slide: number) => draw({ 'texture.form': form, 'texture.count': count, 'texture.slide': slide }, [120, 150], seed)
        const still = at(0)
        assert(still === at(1), 'the end is another picture')
        assert(still !== at(0.5), 'it stands still')
      })
    },
  },
  {
    name: 'a version for every texture: one each, in their order, the open one stays open and the others stay',
    fix: 'pressed again from another version, a texture that came from the preset was there twice',
    check: () =>
      holds(fc.record({ now: fc.constantFrom(...KINDS), said: fc.boolean(), other: fc.boolean() }), 60, ({ now, said, other }) => {
        const own: AxisPage = { format: 'axis/2', elements: [{ id: 'a', tool: 'texture', ...(said ? { parameters: { 'texture.kind': now } } : {}) }, { id: 't', text: 'x' }] }
        const page: AxisPage = other ? { ...own, versions: { at: 1, others: [{ format: 'axis/2', elements: [] }] } } : own
        const { list, at } = allVersions(inEvery(page, 'a', 'texture.kind', KINDS, now))
        const before = other ? 1 : 0
        assert(list.length === KINDS.length + before, `${list.length} versions`)
        assert(at === before + KINDS.indexOf(now) && JSON.stringify(list[at].elements[1]) === JSON.stringify(own.elements[1]), 'another one is open')
        KINDS.forEach((kind, index) => {
          const element = list[before + index].elements[0] as { parameters?: Record<string, unknown> }
          assert(element.parameters?.['texture.kind'] === kind, `${kind} is not in its place`)
        })
        const again = inEvery(removeVersion(inEvery(page, 'a', 'texture.kind', KINDS, now), before + (KINDS.indexOf(now) ? 0 : 1)), 'a', 'texture.kind', KINDS, now)
        assert(allVersions(again).list.length === list.length, 'a second time makes them twice')
        for (let open = before; open < list.length; open += 1) {
          const elsewhere = withVersions(page, list, open)
          const kind = KINDS[open - before]
          assert(allVersions(inEvery(elsewhere, 'a', 'texture.kind', KINDS, kind)).list.length === list.length, `from ${kind} a second time makes them twice`)
        }
      }),
  },
]

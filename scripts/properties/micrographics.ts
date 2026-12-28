import { buildToolRequest } from '../../src/tools/request'
import { SAMPLE_IMAGES } from '../../src/tools/image/store'
import { readToolAsset } from '../toolAssets'
import { assert, fc, holds, type Property } from './harness'
import { prepareTools, sampleKey, stop, tool, toolSeed } from './harness-tools'

const FORMS = ['spec', 'parts', 'labels'] as const

async function ready() {
  await prepareTools()
  const t = tool('micrographics')
  await t.prepareFor?.({ 'micro.form': 'spec' }, readToolAsset)
  return t
}

/** Where each label is stuck, in the order they are. */
const places = (svg: string) => [...svg.matchAll(/<g transform="translate\(([\d.-]+) ([\d.-]+)\) rotate\(([\d.-]+)\) scale\(([\d.]+)\) translate\((-[\d.]+) (-[\d.]+)\)">/g)].map((met) => met.slice(1).map(Number))

export const properties: Property[] = [
  {
    name: 'micrographics: a whole scan of the sheet and a whole lift of the labels end on the picture they began with',
    fix: 'no past bug: written with the forms',
    check: async () => {
      const t = await ready()
      const loops = fc.constantFrom({ form: 'spec', id: 'spec.scan' }, { form: 'labels', id: 'labels.lift' })
      holds(fc.record({ seed: toolSeed, subject: sampleKey, loop: loops, mid: fc.integer({ min: 20, max: 80 }) }), 12, ({ seed, subject, loop, mid }) => {
        const at = (value: number) => t.run(buildToolRequest(t, { seed, inputs: { subject }, parameters: { 'micro.form': loop.form, [loop.id]: value } }))
        const first = at(0)
        assert(first.stats.modules >= 5 && first.stats.missingImage === 0, `${loop.form}: only ${first.stats.modules} modules`)
        assert(at(1).svg === first.svg, `${loop.form}: the loop does not close`)
        assert(at(mid / 100).svg !== first.svg, `${loop.form}: nothing moves on the way`)
      })
    },
  },
  {
    name: 'micrographics: in every new form a seed glide starts and ends on the pictures of the seeds themselves',
    fix: 'no past bug: written with the forms',
    check: async () => {
      const t = await ready()
      holds(fc.record({ form: fc.constantFrom(...FORMS), from: toolSeed, to: toolSeed, subject: sampleKey }), 9, ({ form, from, to, subject }) => {
        const at = (seed: number, amount?: number) => t.run(buildToolRequest(t, { seed, seedBlend: amount === undefined ? undefined : { to, amount }, inputs: { subject }, parameters: { 'micro.form': form } })).svg
        assert(at(from).includes('mg-cut'), `${form}: no subject`)
        assert(at(from, 0) === at(from), `${form}: amount 0 is another picture`)
        assert(at(from, 1).replaceAll(`grain-micro-${from}`, '') === at(to).replaceAll(`grain-micro-${to}`, ''), `${form}: amount 1 is another picture`)
      })
    },
  },
  {
    name: 'micrographics: labels lie on the page clear of each other, and one more never moves the others',
    fix: 'no past bug: written with the form',
    check: async () => {
      const t = await ready()
      const ratio = fc.constantFrom('4:5', '3:4', '1:1', '9:16')
      holds(fc.record({ seed: toolSeed, subject: sampleKey, ratio, count: fc.integer({ min: 1, max: 9 }) }), 40, ({ seed, subject, ratio, count }) => {
        const request = (labels: number) => buildToolRequest(t, { seed, ratio, inputs: { subject }, parameters: { 'micro.form': 'labels', 'labels.count': labels } })
        const { canvas } = request(count)
        const [some, more] = [places(t.run(request(count)).svg), places(t.run(request(count + 1)).svg)]
        assert(some.length === count, `${some.length} labels, not ${count}`)
        assert(JSON.stringify(more.slice(0, count)) === JSON.stringify(some), 'the labels before it moved')
        const boxes = more.map(([x, y, turn, scale, w, h]) => {
          const [c, s] = [Math.abs(Math.cos((turn * Math.PI) / 180)), Math.abs(Math.sin((turn * Math.PI) / 180))]
          return { x, y, w: (Math.abs(w) * c + Math.abs(h) * s) * scale, h: (Math.abs(w) * s + Math.abs(h) * c) * scale }
        })
        boxes.forEach((a, i) => {
          assert(a.x - a.w > 0 && a.x + a.w < canvas.width && a.y - a.h > 0 && a.y + a.h < canvas.height, `label ${i} runs off the page`)
          for (const b of boxes.slice(0, i)) assert(Math.abs(a.x - b.x) > (a.w + b.w) * 0.95 || Math.abs(a.y - b.y) > (a.h + b.h) * 0.95, `label ${i} covers another`)
        })
      })
    },
  },
  {
    name: 'micrographics: a slab moved as far as it goes covers none of the readings beside it',
    fix: 'fix(tools): full Shift pushed wide subjects over the numbers',
    check: async () => {
      const t = await ready()
      holds(fc.record({ seed: toolSeed, subject: sampleKey, ratio: fc.constantFrom('4:5', '1:1', '9:16') }), 16, ({ seed, subject, ratio }) => {
        const request = buildToolRequest(t, { seed, ratio, inputs: { subject }, parameters: { 'micro.form': 'parts', 'parts.shift': 1 } })
        const { x, w } = request.canvas.content
        const { svg } = t.run(request)
        const slabs = [...svg.matchAll(/<g transform="translate\(([\d.-]+) [\d.-]+\) scale\(([\d.]+)\)"><g clip-path="url\(#mg-slab/g)]
        const cut = [...svg.matchAll(/<clipPath id="mg-slab-\d+"><rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/g)]
        assert(slabs.length === 6 && cut.length === 6, 'no slabs')
        const k = Math.min(w / 1408, request.canvas.content.h / 1000)
        slabs.forEach(([, at, scale], i) => {
          const left = Number(at) + Number(cut[i][1]) * Number(scale)
          assert(left >= x + 111 * k && left + Number(cut[i][2]) * Number(scale) <= x + w - 211 * k, `slab ${i} covers a reading`)
        })
      })
    },
  },
  {
    name: 'micrographics: the parts of a subject shut again leave it whole, and open they keep to the page in order',
    fix: 'no past bug: written with the form',
    check: async () => {
      const t = await ready()
      holds(fc.record({ seed: toolSeed, subject: fc.constantFrom(...SAMPLE_IMAGES.map(({ key }) => key)), count: stop(t, 'parts.count'), size: stop(t, 'parts.size') }), 16, ({ seed, subject, count, size }) => {
        const slabs = (apart: number) => {
          const request = buildToolRequest(t, { seed, inputs: { subject }, parameters: { 'micro.form': 'parts', 'parts.count': count, 'parts.size': size, 'parts.apart': apart } })
          return [...t.run(request).svg.matchAll(/<g transform="translate\(([\d.-]+) ([\d.-]+)\) scale\([\d.]+\)"><g clip-path="url\(#mg-slab/g)].map((met) => [Number(met[1]), Number(met[2])])
        }
        const [shut, open] = [slabs(0), slabs(1)]
        assert(shut.length === count, `${shut.length} parts, not ${count}`)
        for (const [x, y] of shut) assert(Math.abs(x - shut[0][0]) < 0.05 && Math.abs(y - shut[0][1]) < 0.05, 'shut, a part stands off')
        for (let i = 1; i < open.length; i += 1) assert(open[i][1] > open[i - 1][1], 'open, two parts have swapped or lie on each other')
      })
    },
  },
]

import { cutWithBody, planRibbon, strandPath } from '../../src/tools/image-stretch/ribbon'
import { pullPlan } from '../../src/tools/image-stretch/long'
import { imageStretchTool } from '../../src/tools/image-stretch'
import { buildToolRequest } from '../../src/tools/request'
import { assert, fc, holds, type Property } from './harness'
import { prepareTools } from './harness-tools'

const share = (min: number, max: number) => fc.integer({ min: 0, max: 100 }).map((step) => min + ((max - min) * step) / 100)

const ribbon = fc.record({
  size: fc.record({ along: fc.integer({ min: 100, max: 1500 }), across: fc.integer({ min: 60, max: 1500 }) }),
  page: fc.constantFrom({ along: 1600, across: 2000, margin: 112 }, { along: 2000, across: 1600, margin: 112 }, { along: 900, across: 1600, margin: 63 }),
  asked: fc.record({ width: share(0.1, 0.6), turns: fc.integer({ min: 0, max: 5 }), slit: share(0.1, 0.9), gap: share(0.04, 0.6) }),
})

export const properties: Property[] = [
  {
    name: 'image stretch, ribbon: the kept part and every bend stay on the page, and lines beside each other never cross',
    fix: 'in the draft every second bend was turned inside out, so the lines crossed in a knot',
    check: () =>
      holds(ribbon, 300, ({ size, page, asked }) => {
        const plan = planRibbon(size, page, asked)
        const slack = 0.01
        assert(plan.cut <= page.along - page.margin + slack, 'the kept part runs off the page')
        for (const run of plan.runs) {
          assert(run.length >= 0, 'a run goes backwards')
          if (!('centre' in run)) continue
          const out = run.centre + run.way * (plan.radius + plan.half)
          assert(out >= page.margin - slack && out <= page.along - page.margin + slack, `a bend reaches ${out}`)
          assert(plan.radius > plan.half, 'the inner line of a bend has no radius left')
        }
        // Where each line stands on each row, read from its own path: the order turns round with every bend and keeps its distances.
        const whole = plan.runs.reduce((sum, run) => sum + run.length, 0)
        const ends = (off: number) => [...strandPath(plan, off, whole, (along, across) => `${along},${across}`, false).matchAll(/A\S+ \S+ 0 0 \d [^,]+,([\d.e-]+)/g)].map((met) => Number(met[1]))
        const [low, high] = [ends(-plan.half), ends(plan.half)]
        assert(low.length === asked.turns, `${low.length} bends, not ${asked.turns}`)
        low.forEach((across, bend) => assert(Math.abs((bend % 2 === 0 ? across - high[bend] : high[bend] - across) - plan.half * 2) < 0.01, `the lines stand ${across} and ${high[bend]} after bend ${bend + 1}`))
      }),
  },
  {
    name: 'image stretch, long: the places are in order, away from both ends, and share out the whole pull',
    fix: 'no past bug: written with the form',
    check: () =>
      holds(fc.record({ costs: fc.array(share(0, 10), { minLength: 60, maxLength: 60 }), seed: fc.integer({ min: 1, max: 9999 }), index: fc.integer({ min: 0, max: 6 }), cuts: fc.integer({ min: 1, max: 4 }), uneven: share(0, 1) }), 300, ({ costs, seed, index, cuts, uneven }) => {
        const plan = pullPlan(costs, seed, index, cuts, uneven)
        assert(plan.length === cuts, `${plan.length} places, not ${cuts}`)
        plan.forEach(({ at }, cut) => assert(at > (cut ? plan[cut - 1].at : 0.05) && at < 0.95, `place ${cut} is at ${at}`))
        assert(Math.abs(plan.reduce((sum, part) => sum + part.share, 0) - 1) < 1e-9, 'the shares do not add up')
      }),
  },
  {
    name: 'image stretch: between two seeds the long form starts and ends on the pictures of the seeds themselves',
    fix: 'a last bit lost to rounding moved a strip by 0.01 px at the second seed',
    check: async () => {
      await prepareTools()
      const draw = (seed: number, seedBlend?: { to: number; amount: number }) => imageStretchTool.run({ ...buildToolRequest(imageStretchTool, { seed, parameters: { 'stretch.form': 'long' } }), seedBlend }).svg
      const same = ({ from, to }: { from: number; to: number }) => {
        assert(draw(from).includes('#is-cut'), 'no photo to pull')
        assert(draw(from, { to, amount: 0 }) === draw(from), 'amount 0 is another picture')
        assert(draw(from, { to, amount: 1 }) === draw(to), 'amount 1 is another picture')
      }
      same({ from: 498, to: 458 })
      holds(fc.record({ from: fc.integer({ min: 1, max: 500 }), to: fc.integer({ min: 1, max: 500 }) }), 6, same)
    },
  },
  {
    name: 'image stretch, ribbon: the pull ends where the ribbon leaves the page, so its whole length is seen',
    fix: 'rows past the far side of the page counted as length, and the loop stood still over them',
    check: () =>
      holds(ribbon, 300, ({ size, page, asked }) => {
        const plan = planRibbon(size, page, asked)
        let left = plan.length
        const last = plan.runs.find((run) => (left -= run.length) <= 0.01)
        assert(last && plan.rows[last.row] - plan.half < page.across, 'the last run of the pull is past the page')
      }),
  },
  {
    name: 'image stretch, ribbon: a cut that falls into a hollow moves to a part with body, and any other stays',
    fix: 'a cut between two things drew no ribbon at all',
    check: () =>
      holds(fc.record({ asked: share(0.1, 0.9), from: share(0.1, 0.6), wide: share(0.05, 0.3), body: share(0.1, 1) }), 300, ({ asked, from, wide, body }) => {
        const bodyAt = (slit: number) => (slit >= from && slit <= from + wide ? body : 0)
        const cut = cutWithBody(asked, bodyAt)
        assert(bodyAt(cut) > 0, `the cut at ${cut} is empty`)
        if (bodyAt(asked) > 0) assert(cut === asked, 'a good cut moved')
      }),
  },
  {
    name: 'image stretch, burst: the rays grow from nothing with Reach, and never reach further than asked',
    fix: 'at the first step every ray was at once as long as the outline, so the loop jumped',
    check: async () => {
      await prepareTools()
      holds(fc.record({ reach: share(0.01, 1), twist: share(-1, 1), rays: fc.integer({ min: 3, max: 120 }).map((n) => n * 8) }), 12, ({ reach, twist, rays }) => {
        const request = buildToolRequest(imageStretchTool, { seed: 1, parameters: { 'stretch.form': 'burst', 'burst.reach': reach, 'burst.twist': twist, 'burst.rays': rays } })
        const { width, height } = request.canvas
        const far = Math.hypot(width, height) / 2
        const drawn = [...imageStretchTool.run(request).svg.matchAll(/<path d="M([^"]+)Z" fill="#/g)]
        assert(drawn.length >= rays, `${drawn.length} rays drawn of ${rays}`)
        for (const [, d] of drawn)
          for (const point of d.split('L')) {
            const [x, y] = point.split(' ').map(Number)
            const out = Math.hypot(x - width / 2, y - height / 2)
            assert(out <= far * reach * 1.04 + 1, `a ray reaches ${out} of ${far * reach}`)
          }
      })
    },
  },
]

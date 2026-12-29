import { contourTool } from '../../src/tools/contour'
import { drifted, edgeOf } from '../../src/tools/contour/echo'
import { getGlyphFont } from '../../src/tools/glyph-fill/font'
import { flattenPath, sampleCoverage } from '../../src/tools/glyph-fill/outline'
import { registerToolImage } from '../../src/tools/image/store'
import { photoGlyphTool } from '../../src/tools/photo-glyph'
import { frameOf } from '../../src/tools/photo-glyph/bend'
import { agreement, rowPlaces, stepsOf } from '../../src/tools/photo-glyph/shape'
import { photoSliceTool } from '../../src/tools/photo-slice'
import { buildToolRequest } from '../../src/tools/request'
import type { ToolDefinition } from '../../src/tools/types'
import { assert, fc, holds, type Property } from './harness'
import { prepareTools, sampleKey } from './harness-tools'

const FORMS = [photoSliceTool, contourTool, photoGlyphTool].flatMap((tool) => Object.keys(tool.forms!.loops).slice(1).map((form) => ({ tool, form })))
const formOfTools = fc.constantFrom(...FORMS)
const share = (min: number, max: number) => fc.integer({ min: 0, max: 100 }).map((step) => min + ((max - min) * step) / 100)
const drawing = (tool: ToolDefinition, form: string, options: Parameters<typeof buildToolRequest>[1]) =>
  tool.run(buildToolRequest(tool, { ...options, parameters: { [tool.forms!.parameter]: form, ...options?.parameters } }))
const bare = (svg: string) => svg.replace(/data:[^"]+/g, '')

export const properties: Property[] = [
  {
    name: 'slice shift, contour, photo glyph: every new form draws its photo at every size, and says so when there is none',
    fix: 'no past bug: written with the forms',
    check: async () => {
      await prepareTools()
      holds(fc.record({ at: formOfTools, subject: sampleKey, seed: fc.integer({ min: 1, max: 999 }), ratio: fc.constantFrom('4:5', '1:1', '9:16') }), 14, ({ at: { tool, form }, subject, seed, ratio }) => {
        const { svg, stats } = drawing(tool, form, { seed, ratio, inputs: { subject } })
        assert(stats.missingImage === 0 && svg.length > 20_000, `${tool.id} ${form}: nothing of the photo`)
        assert(!/NaN|Infinity|undefined/.test(bare(svg)), `${tool.id} ${form}: a number is missing`)
        assert(drawing(tool, form, { seed, ratio, inputs: { subject: 'sample:none' } }).stats.missingImage === 1, `${tool.id} ${form}: no word of the missing photo`)
      })
    },
  },
  {
    name: 'slice shift, contour, photo glyph: a loop that goes round once ends on its first picture and moves on the way',
    fix: 'a last bit lost to rounding drew the end of a round apart from its start',
    check: async () => {
      await prepareTools()
      const round = FORMS.filter(({ tool, form }) => tool.forms!.loops[form].keys)
      assert(round.length === 3, `${round.length} loops go round`)
      holds(fc.record({ at: fc.constantFrom(...round), subject: sampleKey, mid: fc.integer({ min: 20, max: 80 }) }), 7, ({ at: { tool, form }, subject, mid }) => {
        const at = (value: number) => drawing(tool, form, { seed: 1, inputs: { subject }, parameters: { [tool.forms!.loops[form].parameterId]: value } }).svg
        assert(at(1) === at(0), `${form}: the loop does not close`)
        assert(at(mid / 100) !== at(0), `${form}: nothing moves`)
      })
    },
  },
  {
    name: 'slice shift, contour, photo glyph: between two seeds every new form starts and ends on the pictures of the seeds themselves',
    fix: 'no past bug: written with the forms',
    check: async () => {
      await prepareTools()
      holds(fc.record({ at: formOfTools, from: fc.integer({ min: 1, max: 500 }), to: fc.integer({ min: 501, max: 999 }) }), 9, ({ at: { tool, form }, from, to }) => {
        const at = (seed: number, amount?: number) =>
          tool.run({ ...buildToolRequest(tool, { seed, parameters: { [tool.forms!.parameter]: form } }), seedBlend: amount === undefined ? undefined : { to, amount } }).svg
        assert(at(from, 0) === at(from), `${form}: amount 0 is another picture`)
        assert(at(from, 1) === at(to), `${form}: amount 1 is another picture`)
      })
    },
  },
  {
    name: 'photo glyph, shape: the rows follow each other from the top of the subject to its foot, and none crosses a step in the outline',
    fix: 'a row ran across the step from a lamp shade to its stem and could not be read',
    check: () =>
      holds(
        fc.record({ widths: fc.array(fc.integer({ min: 20, max: 400 }), { minLength: 1, maxLength: 4 }), rows: fc.integer({ min: 1, max: 16 }), uneven: share(0, 1), wave: share(0, 1), phases: fc.array(share(0, 5), { minLength: 16, maxLength: 16 }) }),
        300,
        ({ widths, rows, uneven, wave, phases }) => {
          const steps = stepsOf(widths.flatMap((width) => Array.from({ length: 100 }, () => width)))
          const places = rowPlaces(steps, rows, uneven, wave, phases)
          assert(places.length === Math.max(rows, steps.length - 1), `${places.length} rows of ${rows}`)
          places.forEach(({ from, to }, row) => {
            assert(to > from && Math.abs(from - (row ? places[row - 1].to : 0)) < 1e-9, `row ${row} runs from ${from} to ${to}`)
            assert(!steps.some((step) => step > from + 1e-6 && step < to - 1e-6), `row ${row} crosses a step`)
          })
          assert(Math.abs(places.at(-1)!.to - 1) < 1e-9, 'the rows stop short of the foot')
          widths.slice(1).forEach((width, i) => {
            if (Math.abs(width - widths[i]) > Math.max(...widths) * 0.35) assert(steps.some((step) => Math.abs(step - (i + 1) / widths.length) < 0.03), `the step after part ${i} is not seen`)
          })
        },
      ),
  },
  {
    name: 'photo glyph: a character stretched to a box never fills it as a solid block',
    fix: 'a 一 or a dash was stretched by its ink alone and became a plain rectangle',
    check: async () => {
      await prepareTools()
      const font = getGlyphFont('noto')!
      holds(fc.constantFrom(...'一二三丨-.·I1l|/口日山光灯HOT'), 40, (char) => {
        const outline = font.outline(char)
        if (!outline) return
        const { x1, y1, x2, y2 } = frameOf(outline.bbox, font.unitsPerEm)
        const [cell, n] = [1, 48]
        const at = (x?: number, y?: number) => [x === undefined ? undefined : ((x - x1) / (x2 - x1)) * n, y === undefined ? undefined : ((y - y1) / (y2 - y1)) * n]
        const put = outline.commands.map((c) => {
          const [[x, y], [cx1, cy1], [cx2, cy2]] = [at(c.x, c.y), at(c.x1, c.y1), at(c.x2, c.y2)]
          return { ...c, x, y, x1: cx1, y1: cy1, x2: cx2, y2: cy2 }
        })
        const { coverage } = sampleCoverage(flattenPath(put), { cols: n, rows: n, cell, originX: 0, originY: 0 }, 2)
        const full = coverage.reduce((sum, value) => sum + value, 0) / (n * n)
        assert(full > 0.01 && full < 0.75, `${char} fills ${Math.round(full * 100)}% of its box`)
      })
    },
  },
  {
    name: 'contour, echo: every band stands further out than the one before, whatever it grows by',
    fix: 'no past bug: written with the form',
    check: () =>
      holds(fc.record({ grow: share(0, 1), at: fc.integer({ min: 0, max: 4000 }), step: fc.integer({ min: 1, max: 100 }) }), 300, ({ grow, at, step }) => {
        assert(edgeOf((at + step) / 100, grow) > edgeOf(at / 100, grow), 'a band stands inside the one before')
        assert(edgeOf(0, grow) === 0, 'the first band starts away from the subject')
      }),
  },
  {
    name: 'contour, echo: the bands start out at their first places as Flow leaves 0, and stay inside each other on any page however far they drift',
    fix: 'the first frame of the loop had every colour one band further in than the frames beside it; on a tall page drifting bands crossed and were cut off',
    check: async () => {
      await prepareTools()
      const bands = (flow: number) =>
        [...drawing(contourTool, 'echo', { seed: 1, parameters: { 'echo.flow': flow } }).svg.matchAll(/fill-rule="evenodd" fill="(#\w+)"/g)].map(([, colour]) => colour).reverse()
      const [still, next] = [bands(0), bands(0.001)]
      // The band just coming out of the subject is the one more.
      assert(still.length > 4 && [0, 1].some((more) => still.slice(0, 4).every((colour, i) => colour === next[i + more])), `${still.slice(0, 5)} became ${next.slice(0, 5)}`)
      holds(fc.record({ slope: share(-0.65, 0.65), cols: fc.integer({ min: 8, max: 40 }), rows: fc.integer({ min: 8, max: 80 }), at: share(0, 1) }), 100, ({ slope, cols, rows, at }) => {
        const middle = [Math.floor(cols / 2), Math.floor(at * (rows - 1))]
        const out = Float32Array.from({ length: cols * rows }, (_, i) => Math.hypot((i % cols) - middle[0], Math.floor(i / cols) - middle[1]))
        const gone = drifted(out, cols, rows, slope)
        for (let i = 0; i < gone.length; i += 1) {
          assert(gone[i] >= out[i] / (1 + Math.abs(slope)) - 1.5 && gone[i] <= out[i] / (1 - Math.abs(slope)) + 1.5, `a band ${out[i]} out got there at ${gone[i]}`)
        }
      })
    },
  },
  {
    name: 'slice shift, contour, photo glyph: a photo with nothing to cut out is drawn, in every new form',
    fix: 'the echo of a blank photo went on for ever',
    check: async () => {
      await prepareTools()
      const [width, height] = [120, 160]
      for (const dot of [0, 3]) {
        const data = new Uint8ClampedArray(width * height * 4).fill(250)
        for (let i = 0; i < width * height; i += 1) {
          data[i * 4 + 3] = 255
          if (Math.hypot((i % width) - 60, Math.floor(i / width) - 80) < dot) data.set([220, 20, 20], i * 4)
        }
        registerToolImage({ key: `upload:nearly-blank-${dot}`, label: 'blank', href: 'data:image/png;base64,', width, height, pixels: { width, height, data } })
        for (const { tool, form } of FORMS) assert(!/NaN|Infinity/.test(bare(drawing(tool, form, { seed: 1, inputs: { subject: `upload:nearly-blank-${dot}` } }).svg)), `${form}: a number is missing`)
      }
    },
  },
  {
    name: 'photo glyph, shape: a row of type is told from the subject it stands on by where it is, line by line',
    fix: 'where a subject branched, letters were set in the empty space between its parts',
    check: () =>
      holds(fc.record({ from: fc.integer({ min: 0, max: 200 }), wide: fc.integer({ min: 20, max: 200 }), hole: share(0.05, 0.9), lines: fc.integer({ min: 1, max: 30 }) }), 200, ({ from, wide, hole, lines }) => {
        const whole = Array.from({ length: lines }, () => [{ from, to: from + wide }])
        const legs = whole.map(([span]) => [{ from: span.from, to: from + (wide * (1 - hole)) / 2 }, { from: from + (wide * (1 + hole)) / 2, to: span.to }])
        const part = [whole.map(([span]) => span)]
        assert(Math.abs(agreement(whole, part) - 1) < 1e-9, 'the same place is not the same')
        assert(Math.abs(agreement(legs, part) - (1 - hole)) < 1e-6, 'a hole does not count')
      }),
  },
]

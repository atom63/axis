import { ownName } from '../../src/layout-editor/pageStore'
import { configPage, readPage, startWithTool } from '../../src/layout-editor/storage'
import { swapGraphic } from '../../src/layout-editor/document'
import { changeForm, swingInner } from '../../src/layout-editor/moves'
import { elementRequest } from '../../src/page/render'
import { resolvePage } from '../../src/page/resolve'
import type { AxisPage, ResolvedElement, ResolvedPage } from '../../src/page/types'
import { tools } from '../../src/tools'
import { inForm } from '../../src/tools/forms'
import { migrateRetiredConfig, migrateRetiredPage } from '../../src/tools/retired'
import { wordOf } from '../../src/tools/type-rings/flake'
import { defaultTimeline, timelineInForm } from '../../src/tools/timeline'
import { readToolAsset } from '../toolAssets'
import { assert, fc, holds, type Property } from './harness'

/** What Type Cone and Type Flake offered when they were folded into Type Rings. */
const OLD = {
  'type-cone': { text: 'words', form: 'cone', presets: ['tree', 'hill', 'tin', 'cone'], turn: 'cone.turn', set: { 'cone.taper': 0.4, 'cone.lines': 5 } },
  'type-flake': { text: 'word', form: 'flake', presets: ['snow', 'han', 'bloom', 'spin'], turn: 'flake.turn', set: { 'flake.arms': 5, 'flake.gap': 30 } },
} as const

const read = (raw: unknown) => {
  const page = resolvePage(raw, tools)
  assert('elements' in page, `the page does not open: ${JSON.stringify(page.issues)}`)
  return page as ResolvedPage
}
type Graphic = Extract<ResolvedElement, { kind: 'graphic' }>
const graphicOf = (page: ResolvedPage, id: string) => page.elements.find((element): element is Graphic => element.kind === 'graphic' && element.id === id)!

async function picture(page: ResolvedPage, id: string) {
  const { config } = graphicOf(page, id)
  const request = elementRequest(page, graphicOf(page, id), config.texts)
  await config.tool.prepareFor?.(request.parameters, readToolAsset, request.inputs)
  return config.tool.run(request).svg
}

const asked = fc.constantFrom('type-cone' as const, 'type-flake' as const).chain((tool) =>
  fc.record({
    tool: fc.constant(tool),
    preset: fc.constantFrom(undefined, ...OLD[tool].presets),
    words: fc.constantFrom(undefined, 'SLOW', 'A B', 'WINTERS', 'LET IT SNOW'),
    set: fc.boolean(),
    canvas: fc.constantFrom('4:5' as const, '16:9' as const, '9:16' as const),
  }),
)

export const properties: Property[] = [
  {
    name: 'a page with a folded tool on it, on a sheet or in another version opens as before: same words, numbers, motion and shape',
    fix: 'no past bug: written when Type Cone and Type Flake became forms of Type Rings',
    check: () => {
      holds(asked, 60, ({ tool, preset, words, set, canvas }) => {
        const { text, form, turn, set: numbers } = OLD[tool]
        const element = { id: 'art', tool, preset, ...(words ? { inputs: { [text]: words } } : {}), ...(set ? { parameters: numbers } : {}) }
        const version = { format: 'axis/2', canvas, elements: [element], sheets: { back: { elements: [element] } }, timeline: { seconds: 2, fps: 10, tracks: [{ target: `art.parameters.${turn}`, keys: [{ t: 0, value: 0 }, { t: 0.5, value: 1 }] }] } }
        const page = readPage({ ...version, versions: { at: 0, others: [version] } }) as AxisPage
        assert(page, 'the page does not open')
        for (const one of [page, page.versions!.others[0], page.sheets!.back]) assert((one.elements[0] as { tool: string }).tool === 'type-rings', 'the old tool is still named')
        const { config } = graphicOf(read(page), 'art')
        assert(config.parameters['rings.form'] === form && config.ratio === canvas, `${tool} opens as ${String(config.parameters['rings.form'])} at ${config.ratio}`)
        const wanted = words ?? config.tool.presets.find(({ id }) => id === (preset ?? OLD[tool].presets[0]))!.inputs.ring
        if (tool === 'type-cone') assert(config.texts.ring === wanted, `${config.texts.ring} for ${wanted}`)
        // Type Flake drew every letter, also of a file with more than its field took.
        else assert(wordOf(config.texts.ring) === wanted.replace(/\s+/g, ''), `${wordOf(config.texts.ring)} on an arm for ${wanted}`)
        assert(ownName({ format: 'axis/2', elements: [element] }, (id) => id) === 'type-rings', 'a page kept with the old tool has no name in the lists')
        if (set) for (const [id, value] of Object.entries(numbers)) assert(config.parameters[id] === value, `${id} is ${String(config.parameters[id])}`)
        assert(read(page).timeline.tracks.length === 1, 'its motion is gone')
        // A file that is not opened in the editor first, as the command line reads it, is the same picture.
        assert(JSON.stringify(graphicOf(read(version), 'art').config.parameters) === JSON.stringify(config.parameters) && graphicOf(read(version), 'art').config.ratio === canvas, 'the file reads otherwise than the page')
      })
      const fresh = { format: 'axis/2', elements: [{ id: 'a', tool: 'type-rings', preset: 'ho' }], sheets: { back: { elements: [] } }, versions: { at: 0, others: [{ elements: [] }] } }
      assert(migrateRetiredPage(fresh) === fresh, 'a page without a folded tool is made anew')
      for (const junk of [null, 1, 'x', [], { elements: 3, sheets: [1], versions: 'x' }, { elements: [null, 1, { tool: 4 }], versions: { others: 5 } }]) assert(migrateRetiredPage(junk) === junk, 'junk is changed')
    },
  },
  {
    name: 'a link to a folded tool, and a configuration of one, open on the preset they name',
    fix: 'no past bug: written when Type Cone and Type Flake became forms of Type Rings',
    check: async () => {
      for (const [tool, { presets, form }] of Object.entries(OLD)) {
        for (const preset of [undefined, ...presets]) {
          const page = startWithTool(tool, { preset })
          assert(page, `${tool} does not open`)
          const { config } = graphicOf(read(page), 'type-rings')
          assert(config.preset === (preset ?? presets[0]) && config.parameters['rings.form'] === form, `${tool}/${preset} opens as ${config.preset}`)
          const file = migrateRetiredConfig({ format: 'axis/1', tool, preset }).raw
          assert(configPage(file as never), `a file of ${tool}/${preset} does not open`)
        }
      }
      // Without a preset Type Cone was set in the heavy face, its first preset in the black one.
      const bare = read({ format: 'axis/2', elements: [{ id: 'a', tool: 'type-cone' }] })
      const tree = read({ format: 'axis/2', elements: [{ id: 'a', tool: 'type-rings', preset: 'tree', parameters: { 'cone.face': 'heavy' } }] })
      assert((await picture(bare, 'a')) === (await picture(tree, 'a')), 'a cone without a preset is another picture')
    },
  },
  {
    name: 'a picture that goes round in one form goes round in the next, by a number of that form, and one at rest stays at rest',
    fix: 'no past bug: written with the forms',
    check: () => {
      const tool = tools.find(({ id }) => id === 'type-rings')!
      const forms = Object.keys(tool.forms!.loops)
      const start = (form: string): AxisPage => ({ format: 'axis/2', elements: [{ id: 'a', tool: tool.id, parameters: { 'rings.form': form } }] })
      const tracks = (page: AxisPage) => read(page).timeline.tracks.map(({ target }) => target)
      for (const from of forms) {
        for (const to of forms) {
          const page = start(from)
          const swung = swingInner(page, read(page).timeline, graphicOf(read(page), 'a'))
          assert(tracks(swung).join() === `a.parameters.${tool.forms!.loops[from].parameterId}`, `${from} is moved by ${tracks(swung).join()}`)
          const next = changeForm(swung, read(swung).timeline, graphicOf(read(swung), 'a'), to)
          assert(tracks(next).join() === `a.parameters.${tool.forms!.loops[to].parameterId}`, `from ${from} to ${to} it is moved by ${tracks(next).join()}`)
          assert(!tracks(changeForm(page, read(page).timeline, graphicOf(read(page), 'a'), to)).length, 'a picture at rest starts to move')
          // The same on the tool's own page, whose tracks name the number alone.
          const [was, now] = [from, to].map((form) => ({ ...Object.fromEntries(tool.parameters.map((item) => [item.id, item.defaultValue])), 'rings.form': form }))
          const own = timelineInForm(defaultTimeline(tool, was), tool, now)
          assert(own.tracks.map(({ target }) => target).join() === tool.forms!.loops[to].parameterId && own.tracks[0].keys.length > 1, `on its own page ${to} is moved by ${own.tracks.map(({ target }) => target).join()}`)
          const preset = tool.presets.find(({ parameters }) => (parameters['rings.form'] ?? 'rings') === to)!.id
          assert(tracks(swapGraphic(swung, 'a', tool, preset)).length === (from === to ? 1 : 0), `a preset of ${to} on a moving ${from} leaves ${tracks(swapGraphic(swung, 'a', tool, preset)).join()}`)
        }
      }
      for (const form of forms) {
        const own = inForm(tool, { 'rings.form': form })
        assert(own.parameters.every((item) => !item.form || item.form === form) && own.parameters.some((item) => item.form === form) && own.parameters.some(({ id }) => id === 'rings.form'), `${form} shows the numbers of another form`)
      }
    },
  },
]

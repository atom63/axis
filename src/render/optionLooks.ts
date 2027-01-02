import { choiceLayout } from '../components/choiceLayout'
import type { SelectParameterDefinition } from '../engine/parameterSchema'
import { uncaptioned } from '../tools/annotation'
import { startOf } from '../tools/catalog'
import { buildToolRequest, defaultToolParameters, PALETTE_PARAMETER } from '../tools/request'
import type { ToolDefinition, ToolInputValues, ToolParameterValues } from '../tools/types'
import { previewCanvas } from './previewCanvas'

/*
 * The pictures in a tool's lists: one for each option of a choice, drawn ahead by `npm run render:previews`. All of a
 * list are the same picture but for the option, so what differs between them is what the option does.
 */

/** What the pictures of one choice are drawn from, where the tool's own start would not show its options apart at this size. */
interface Ground {
  /** Default: the preset the tool starts from. */
  preset?: string
  inputs?: ToolInputValues
  parameters?: ToolParameterValues
  /** An option that does nothing on that ground, with one of its own. */
  own?: Record<string, Omit<Ground, 'own'>>
}

const GROUNDS: Record<string, Ground> = {
  // Latin letters, which every typeface has its own shapes for.
  'glyph-fill/glyph.face': { preset: 'ampersand', inputs: { container: 'a', fill: 'A' } },
  'photo-glyph/glyph.face': { preset: 'chair-sentence', inputs: { fill: 'A' }, parameters: { 'photo.detail': 10 } },
  'merged-outline/merge.face': { preset: 'fruit' },
  'subject-mask/mask.view': { parameters: { 'palette.preset': 'paper-moss' } },
  // Dots that stay dots at the size of a thumbnail.
  'photo-print/print.method': { inputs: { subject: 'sample:tulip' }, parameters: { 'print.cell': 3, 'print.area': 'whole' } },
  'photo-print/print.move': { preset: 'grit' },
  'texture/texture.kind': { parameters: { 'texture.size': 1.6 } },
  'texture/texture.source': { parameters: { 'texture.form': 'one', 'texture.kind': 'grain' } },
  // Stripes that stay stripes at the size of a thumbnail.
  'barrier-grid/grid.face': { preset: 'yes', parameters: { 'grid.count': 30 } },
  // Its three colours are three.
  'sticker/sticker.color': { parameters: { 'palette.preset': 'paper-moss' } },
  // Two rows, set as large as they go.
  'data-chart/chart.face': { inputs: { rows: 'Rag\n*字 63' } },
  // Three parts, and a flat side for a pattern to show on.
  'object-3d/solid.finish': { preset: 'lock' },
  'object-3d/solid.colour': { preset: 'lock', parameters: { 'solid.finish': 'gloss' } },
  'object-3d/solid.light': { preset: 'cherry' },
  // A table runs across; only the others can run down.
  'data-chart/chart.run': { own: { down: { preset: 'lanes' } } },
}

/** Choices that open as a list and stay words, with why. */
const WORDS: Record<string, string> = {
  'micrographics/spec.reading': 'which number is set large, not a look',
}

/** The choices of a tool that open as a list in one of the languages: `spoken` is the tool in each. */
export function picturedChoices(tool: ToolDefinition, spoken: ToolDefinition[]): SelectParameterDefinition[] {
  const opens = (id: string) =>
    spoken.some(({ parameters }) => {
      const choice = parameters.find((parameter) => parameter.id === id)
      return choice?.kind === 'select' && choiceLayout(choice.label, choice.options.map((option) => ({ label: choice.optionLabels?.[option] ?? option }))) === 'list'
    })
  return tool.parameters.filter(
    (parameter): parameter is SelectParameterDefinition =>
      parameter.kind === 'select' && parameter.id !== PALETTE_PARAMETER && !parameter.id.startsWith('layout.') && !(`${tool.id}/${parameter.id}` in WORDS) && opens(parameter.id),
  )
}

/** The picture of one option, at the first seed; `photo` stands in for the sample. */
export function optionRequest(tool: ToolDefinition, { id, form }: SelectParameterDefinition, option: string, photo?: ToolInputValues) {
  const { own, ...shared } = GROUNDS[`${tool.id}/${id}`] ?? {}
  const ground = own?.[option] ?? shared
  const start = startOf(tool)
  const preset = tool.presets.find((item) => item.id === ground.preset) ?? start.preset
  // A ground with a preset of its own is in a form that has the choice.
  const inForm: ToolParameterValues = form && tool.forms && !ground.preset ? { [tool.forms.parameter]: [form].flat()[0] } : {}
  return buildToolRequest(tool, {
    seed: 1,
    inputs: { ...uncaptioned(tool, preset?.inputs), ...(ground.preset ? {} : start.inputs), ...ground.inputs, ...photo },
    parameters: { ...defaultToolParameters(tool), ...preset?.parameters, ...ground.parameters, ...inForm, [id]: option },
    canvas: previewCanvas(tool, tool.piece ? 1 : undefined),
  })
}

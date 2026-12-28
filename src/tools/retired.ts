/**
 * Procedures that were folded into another one. Their links, last-tool memory and configuration
 * files open the procedure that does the same work now, with the preset that matches it.
 */
export interface RetiredTool {
  tool: string
  preset: string
  /** Old input ids → the ids that took their place. */
  inputs: Record<string, string>
  /** What an old text becomes where the new procedure would read it otherwise, by its old input id. */
  texts?: Record<string, (text: string) => string>
  /** Old parameter ids → new ids, with an optional conversion of the value. */
  parameters: Record<string, { id: string; value?: (value: unknown) => unknown }>
  /** Preset ids of the old procedure → parameters on the new preset. */
  presets: Record<string, Record<string, string>>
  /** Every preset of the old procedure is one of the new, by the same id; `preset` is for a file that names none. */
  samePresets?: true
  /** What the old procedure drew by default where `preset` says something else, for a file that names no preset. */
  bare?: Record<string, string>
}

/** Type Flake drew every letter of a file, also of one with more than fit, and no spaces: as one word they still all stand on an arm. */
const joined = (text: string) => ([...text.replace(/\s+/g, '')].length > 6 ? text.replace(/\s+/g, '') : text)

export const RETIRED_TOOLS: Record<string, RetiredTool> = {
  // No.10 Layout Solver: one layout engine, on the Type Layout layer.
  'layout-solver': {
    tool: 'subject-mask',
    preset: 'layout-solve',
    inputs: { subject: 'subject', title: 'layout.title', subtitle: 'layout.subtitle', body: 'layout.body', meta: 'layout.meta' },
    parameters: {
      'solver.kind': { id: 'layout.solver' },
      'solver.columns': { id: 'layout.columns' },
      'solver.rows': { id: 'layout.rows' },
      'solver.margin': { id: 'layout.margin' },
      'solver.textSize': { id: 'layout.textSize' },
      // A share of the type area became a size: its square root, on the art size's steps.
      'solver.imageShare': { id: 'layout.artScale', value: (value) => Math.min(1, Math.max(0.4, Math.round(Math.sqrt(Number(value)) * 50) / 50)) },
      'palette.preset': { id: 'palette.preset' },
    },
    presets: { grid: { 'layout.solver': 'grid' }, split: { 'layout.solver': 'split' }, free: { 'layout.solver': 'free' } },
  },
  // No.16 Type Cone and No.17 Type Flake: two forms of No.15, whose words are its words.
  'type-cone': { tool: 'type-rings', preset: 'tree', samePresets: true, bare: { 'cone.face': 'heavy' }, inputs: { words: 'ring' }, parameters: {}, presets: {} },
  'type-flake': { tool: 'type-rings', preset: 'snow', samePresets: true, inputs: { word: 'ring' }, texts: { word: joined }, parameters: {}, presets: {} },
}

export function retiredTool(toolId: string | undefined): RetiredTool | undefined {
  return toolId && Object.hasOwn(RETIRED_TOOLS, toolId) ? RETIRED_TOOLS[toolId] : undefined
}

/** The preset that stands for one of a retired procedure's. */
export const presetNow = ({ preset, samePresets }: RetiredTool, asked: unknown) => (samePresets && typeof asked === 'string' ? asked : preset)

/**
 * An axis/1 configuration of a retired procedure, rewritten for the procedure that took it over:
 * the tool, the preset and the renamed inputs and parameters. Other configurations come back as they are.
 */
export function migrateRetiredConfig(raw: Record<string, unknown>): { raw: Record<string, unknown>; from?: string } {
  const retired = retiredTool(typeof raw.tool === 'string' ? raw.tool : undefined)
  if (!retired) return { raw }
  const record = (value: unknown) => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined)
  const inputs: Record<string, unknown> = {}
  for (const [id, value] of Object.entries(record(raw.inputs) ?? {})) inputs[retired.inputs[id] ?? id] = typeof value === 'string' ? (retired.texts?.[id]?.(value) ?? value) : value
  const parameters: Record<string, unknown> = { ...(typeof raw.preset === 'string' ? retired.presets[raw.preset] : retired.bare) }
  for (const [id, value] of Object.entries(record(raw.parameters) ?? {})) {
    const to = retired.parameters[id]
    parameters[to?.id ?? id] = to?.value ? to.value(value) : value
  }
  const next: Record<string, unknown> = { ...raw, tool: retired.tool, preset: presetNow(retired, raw.preset) }
  if (raw.inputs !== undefined) next.inputs = inputs
  if (Object.keys(parameters).length) next.parameters = parameters
  return { raw: next, from: raw.tool as string }
}

/** What a reader of the file is told. */
export const retiredNote = (from: string, { tool, preset }: Record<string, unknown>) => `${from} was folded into ${String(tool)} (preset ${String(preset)}); read as that`

/** A page (axis/2) with the pictures of retired procedures rewritten, on its sheets and in its other versions too. One without any comes back as it is. */
export function migrateRetiredPage(raw: unknown): unknown {
  if (Array.isArray(raw)) {
    const next = raw.map(migrateRetiredPage)
    return next.some((item, i) => item !== raw[i]) ? next : raw
  }
  if (typeof raw !== 'object' || raw === null) return raw
  const page = raw as Record<string, unknown>
  const next = { ...page }
  if (Array.isArray(page.elements)) {
    const elements = page.elements.map((element: unknown) => (typeof element === 'object' && element !== null ? migrateRetiredConfig(element as Record<string, unknown>).raw : element))
    if (elements.some((element, i) => element !== (page.elements as unknown[])[i])) next.elements = elements
  }
  if (typeof page.sheets === 'object' && page.sheets !== null && !Array.isArray(page.sheets)) {
    const sheets = Object.entries(page.sheets).map(([name, sheet]) => [name, migrateRetiredPage(sheet)] as const)
    if (sheets.some(([name, sheet]) => sheet !== (page.sheets as Record<string, unknown>)[name])) next.sheets = Object.fromEntries(sheets)
  }
  if (typeof page.versions === 'object' && page.versions !== null) {
    const versions = page.versions as Record<string, unknown>
    const others = migrateRetiredPage(versions.others)
    if (others !== versions.others) next.versions = { ...versions, others }
  }
  return Object.keys(next).some((key) => next[key] !== page[key]) ? next : raw
}

import type { ToolDefinition, ToolParameterValues } from './types'

/** Which of its forms a tool draws with these parameters; undefined for a tool that has only one. */
export function formOf({ forms, parameters }: ToolDefinition, values: ToolParameterValues): string | undefined {
  if (!forms) return undefined
  return String(values[forms.parameter] ?? parameters.find(({ id }) => id === forms.parameter)?.defaultValue)
}

const narrowed = new WeakMap<ToolDefinition, Map<string, ToolDefinition>>()

/** The tool with only what counts in the form it has: its inputs, its parameters and its loop. Any other tool as it is. */
export function inForm(tool: ToolDefinition, values: ToolParameterValues): ToolDefinition {
  const form = formOf(tool, values)
  if (form === undefined) return tool
  const known = narrowed.get(tool) ?? new Map<string, ToolDefinition>()
  narrowed.set(tool, known)
  let own = known.get(form)
  if (!own) {
    const counts = (item: { form?: string | readonly string[] }) => item.form === undefined || [item.form].flat().includes(form)
    own = { ...tool, inputs: tool.inputs.filter((input) => input.kind !== 'text' || counts(input)), parameters: tool.parameters.filter(counts), loopDefault: tool.forms!.loops[form] ?? tool.loopDefault }
    known.set(form, own)
  }
  return own
}

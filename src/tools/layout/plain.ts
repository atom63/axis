import type { ToolDefinition, ToolOutput } from '../types'

/* What the Type Layout layer (`./layer.ts`) comes to while it is off, without its code. */

/** What the ids of the layer's settings begin with. */
export const LAYOUT_PREFIX = 'layout.'

/** Whether a configuration lays type over its picture. */
export const laysType = (parameters: Record<string, unknown>) => (parameters[`${LAYOUT_PREFIX}mode`] ?? 'off') !== 'off'

/** The art without its occupancy grid and caption: only the layer reads them, so they never leave the renderer. */
export function withoutOccupancy(output: ToolOutput): ToolOutput {
  if (!output.occupancy && !output.lineField && output.caption === undefined && output.marks === undefined) return output
  const rest = { ...output }
  delete rest.occupancy
  delete rest.lineField
  delete rest.caption
  delete rest.marks
  return rest
}

/** A tool as the layer leaves it with the layout off; undefined for one whose caption or marks the layer still sets. */
export const withLayoutOff = (tool: ToolDefinition): ToolDefinition | undefined => (tool.captionFor || tool.marksFor ? undefined : { ...tool, run: (request) => withoutOccupancy(tool.run(request)) })

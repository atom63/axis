import type { ReactNode } from 'react'
import { laysType } from '../tools/layout/plain'
import type { ToolSearch } from '../lib/routes'
import { tools } from '../tools'
import { ToolLinkPage } from './ToolLinkPage'

/** What a tool's address opens: `own`, its page in the local workspace, or a page of the layout editor, which a preset with type always is. */
export function ToolAddressPage({ toolId, own, ...search }: ToolSearch & { toolId: string; own?: ReactNode }) {
  const preset = tools.find(({ id }) => id === toolId)?.presets.find(({ id }) => id === search.preset)
  if (!own || (preset && laysType(preset.parameters))) return <ToolLinkPage toolId={toolId} {...search} />
  return own
}

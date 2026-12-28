import type { Ahead } from '../render/protocol'

/** The tools and the bundled photos a page file names, wherever they stand in it; it is not checked yet. */
export function needsOf(page: unknown): Ahead {
  const tools = new Set<string>()
  const samples = new Set<string>()
  const look = (value: unknown) => {
    if (typeof value !== 'object' || value === null) return
    const { tool, sample } = value as Record<string, unknown>
    if (typeof tool === 'string') tools.add(tool)
    if (typeof sample === 'string') samples.add(`sample:${sample}`)
    Object.values(value).forEach(look)
  }
  look(page)
  return { tools: [...tools], samples: [...samples] }
}

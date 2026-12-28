import { resolve } from 'node:path'
import { runnerImport, type Plugin } from 'vite'
import type { ToolDefinition } from '../src/tools/types'

const INDEX = resolve('src/tools/index.ts')
/** What only a renderer calls; it loads the tool itself (`src/tools/load.ts`). */
const DRAWS = new Set(['run', 'prepare', 'prepareFor', 'summarize', 'captionFor', 'marksFor'])

/** A tool without its functions. One this does not know about stops the build, as the studio would miss it. */
export function plainTool({ piece, ...tool }: ToolDefinition): Omit<ToolDefinition, 'run' | 'piece'> & { piece?: true } {
  const plain = Object.fromEntries(Object.entries(tool).filter(([key]) => !DRAWS.has(key)))
  const look = (value: unknown, path: string) => {
    if (typeof value === 'function') throw new Error(`${tool.id}: the studio's definition of a tool cannot carry the function ${path}`)
    if (value && typeof value === 'object') for (const [key, inner] of Object.entries(value)) look(inner, `${path}.${key}`)
  }
  look(plain, 'tool')
  return { ...plain, ...(piece && { piece: true }) } as ReturnType<typeof plainTool>
}

/** `src/tools/index.ts` as the studio's page has it: what each tool is and how a piece lies, without the code that draws. */
export function definitionsModule(tools: ToolDefinition[]): string {
  return `import { PLACES } from './pieces/places'
const draw = (id) => () => { throw new Error(\`\${id} is drawn by a renderer, not by the page\`) }
export const tools = JSON.parse(${JSON.stringify(JSON.stringify(tools.map(plainTool)))}).map((tool) => ({ ...tool, ...(tool.piece && { piece: PLACES[tool.id] }), run: draw(tool.id) }))
export const findTool = (id) => tools.find((tool) => tool.id === id)
`
}

/**
 * Puts it in place of the real one in a build. The render worker is built without this plugin, and it loads the code
 * of the tools it is asked for; so does the page itself where workers do not run.
 */
export function toolDefinitions(): Plugin {
  return {
    name: 'axis-tool-definitions',
    apply: 'build',
    enforce: 'pre',
    async load(id) {
      if (id !== INDEX) return
      // Not an import of this file: the dev server starts again whenever something its configuration imports changes.
      const { module: { tools } } = await runnerImport<{ tools: ToolDefinition[] }>(INDEX)
      return definitionsModule(tools)
    },
  }
}

/**
 * The three ways a tool reaches the studio hold the same tool: the list of all of them (`src/tools/index.ts`), what a
 * build's page has in its place (`scripts/tool-definitions.ts`), and the code a renderer loads by a tool's id
 * (`src/tools/load.ts`). That the loaded code draws the same picture is `verify:render-worker`'s to say.
 */
import { isDeepStrictEqual } from 'node:util'
import { needsOf } from '../src/layout-editor/needs'
import { tools } from '../src/tools'
import { loadableTools, loadTool } from '../src/tools/load'
import { PLACES } from '../src/tools/pieces/places'
import { definitionsModule, plainTool } from './tool-definitions'

const problems: string[] = []
const check = (ok: boolean, said: string) => {
  if (!ok) problems.push(said)
}
const plain = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown

const ids = tools.map(({ id }) => id)
check(isDeepStrictEqual([...ids].sort(), [...loadableTools].sort()), `src/tools/load.ts and src/tools/index.ts do not name the same tools: ${ids.filter((id) => !loadableTools.includes(id)).concat(loadableTools.filter((id) => !ids.includes(id))).join(', ')}`)

const body = definitionsModule(tools).replace(/^import .*$/m, '').replaceAll('export const', 'const')
const page = new Function('PLACES', `${body}; return { tools, findTool }`)(PLACES) as { tools: typeof tools; findTool: (id: string) => (typeof tools)[number] | undefined }
check(isDeepStrictEqual(page.tools.map(({ id }) => id), ids), 'the page has the tools in another order')
for (const tool of tools) {
  const shown = page.findTool(tool.id)
  check(!!shown && isDeepStrictEqual(plain(plainTool(shown)), plain(plainTool(tool))), `${tool.id}: the page has another definition`)
  check(shown?.piece === tool.piece, `${tool.id}: the page places it another way (src/tools/pieces/places.ts)`)
  const loaded = await loadTool(tool.id, true).catch(() => undefined)
  check(!!loaded && isDeepStrictEqual(plain(plainTool(loaded)), plain(plainTool(tool))), `${tool.id}: src/tools/load.ts loads another tool, or one with other layers`)
}

const needs = needsOf({ elements: [{ tool: 'subject-mask', inputs: { subject: { sample: 'dancer' } } }, { text: 'a' }], sheets: [{ elements: [{ tool: 'tape' }, { tool: 'subject-mask' }] }] })
check(isDeepStrictEqual(needs, { tools: ['subject-mask', 'tape'], samples: ['sample:dancer'] }), `a page's needs are read as ${JSON.stringify(needs)}`)

problems.forEach((said) => console.log(`FAIL ${said}`))
if (problems.length) process.exit(1)
console.log(`ok   ${tools.length} tools are the same in the list, on the page and in a renderer`)

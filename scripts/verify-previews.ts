/**
 * The tools' small pictures are drawn ahead (`npm run render:previews`): this draws each again as SVG and compares
 * its hash with the list the site reads, so a tile never shows what its tool no longer makes.
 */
import { existsSync, globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { TileStill } from '../src/render/stills'
import { TOOL_CATALOG } from '../src/tools/catalog'
import { tools } from '../src/tools'
import { PRESETS, stills, TILES } from './stills'

const tiles = JSON.parse(readFileSync(TILES, 'utf8')) as Record<string, TileStill>
const presets = JSON.parse(readFileSync(PRESETS, 'utf8')) as Record<string, Record<string, string>>
const problems: string[] = []
const shown = new Set<string>()

for await (const { tool, preset, hash, file } of stills()) {
  const path = join('public', file)
  shown.add(path)
  const listed = preset ? presets[tool]?.[preset] : tiles[tool]?.hash
  const name = preset ? `${tool}/${preset}` : `${tool} (tile)`
  if (listed !== hash) problems.push(`${name}: ${listed ? 'draws something else by now' : 'has no picture'}`)
  else if (!existsSync(path)) problems.push(`${name}: ${path} is missing`)
}
for (const path of globSync('public/previews/**/*.webp')) if (!shown.has(path)) problems.push(`${path}: shown nowhere`)
// The lists of pages name a page after its tool without the engine, so the catalog says what the tool itself knows.
for (const { toolId, under } of TOOL_CATALOG) {
  if (!!tools.find(({ id }) => id === toolId)?.piece?.under !== !!under) problems.push(`${toolId}: \`under\` in the catalog is not what the tool says`)
}

if (problems.length) {
  console.error(`${problems.join('\n')}\n\nRun \`npm run render:previews\` and commit what it writes.`)
  process.exit(1)
}
console.log(`${shown.size} pictures match what the tools draw`)

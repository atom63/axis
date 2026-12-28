import { createHash } from 'node:crypto'
import { picturePresets } from '../src/layout-editor/libraryTabs'
import { heightAt, presetRequest, tileRequest } from '../src/render/stillRequests'
import { presetFile, tileFile } from '../src/render/stills'
import { tools } from '../src/tools'
import { catalogEntry } from '../src/tools/catalog'
import { loadSampleInputs } from '../src/tools/image/store'
import type { ToolDefinition, ToolRunRequest } from '../src/tools/types'
import { readToolAsset } from './toolAssets'

/* The tools' small pictures as drawings: `render-previews.ts` makes files of them, `verify-previews.ts` compares. */

/** About twice the width a tile shows at. */
const TILE_WIDTH = 640
/** Twice the width a thumbnail shows at. */
const PRESET_WIDTH = 200

export const TILES = 'src/render/tileStills.generated.json'
export const PRESETS = 'src/render/presetStills.generated.json'

export interface Still {
  tool: string
  /** Absent for the tool's tile. */
  preset?: string
  hash: string
  /** Its path in `public/`. */
  file: string
  svg: string
  width: number
  height: number
}

async function draw(tool: ToolDefinition, request: ToolRunRequest) {
  await tool.prepareFor?.(request.parameters, readToolAsset, request.inputs)
  await loadSampleInputs(request.inputs, readToolAsset)
  return tool.run(request).svg
}

/** Every small picture the site shows, one at a time. */
export async function* stills(): AsyncGenerator<Still> {
  for (const tool of tools) {
    await tool.prepare?.(readToolAsset)
    const make = async (request: ToolRunRequest, width: number, preset?: string): Promise<Still> => {
      const svg = await draw(tool, request)
      const hash = createHash('sha256').update(svg).digest('hex').slice(0, 10)
      const file = preset ? presetFile(tool.id, preset, hash) : tileFile(tool.id, hash)
      return { tool: tool.id, preset, hash, file, svg, width, height: heightAt(width, request.canvas) }
    }
    const entry = catalogEntry(tool.id)
    if (entry) yield await make(tileRequest(tool, entry), TILE_WIDTH)
    for (const preset of picturePresets(tool)) yield await make(presetRequest(tool, preset), PRESET_WIDTH, preset.id)
  }
}

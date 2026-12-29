import { createHash } from 'node:crypto'
import { loadDictionary } from '../src/i18n/dictionary'
import { LOCALES } from '../src/i18n/locale'
import { localizeTool } from '../src/i18n/localizeTool'
import { picturePresets } from '../src/layout-editor/libraryTabs'
import { optionRequest, picturedChoices } from '../src/render/optionLooks'
import { heightAt, presetRequest, tileRequest } from '../src/render/stillRequests'
import { optionFile, presetFile, tileFile } from '../src/render/stills'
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

export const OPTIONS = 'src/render/optionStills.generated.json'

export interface Still {
  tool: string
  /** Absent for the tool's tile. */
  preset?: string
  /** One option of a choice, for the list it opens as. */
  choice?: { parameter: string; option: string }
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

/** Every small picture the site shows, one at a time; `of` leaves out tools. */
export async function* stills(of: (tool: string) => boolean = () => true): AsyncGenerator<Still> {
  const texts = await Promise.all(LOCALES.map(async (locale) => ({ locale, texts: (await loadDictionary(locale)).texts })))
  for (const tool of tools) {
    if (!of(tool.id)) continue
    await tool.prepare?.(readToolAsset)
    const make = async (request: ToolRunRequest, width: number, { preset, choice }: Pick<Still, 'preset' | 'choice'> = {}): Promise<Still> => {
      const svg = await draw(tool, request)
      const hash = createHash('sha256').update(svg).digest('hex').slice(0, 10)
      const file = choice ? optionFile(tool.id, choice.parameter, choice.option, hash) : preset ? presetFile(tool.id, preset, hash) : tileFile(tool.id, hash)
      return { tool: tool.id, preset, choice, hash, file, svg, width, height: heightAt(width, request.canvas) }
    }
    const entry = catalogEntry(tool.id)
    if (entry) yield await make(tileRequest(tool, entry), TILE_WIDTH)
    for (const preset of picturePresets(tool)) yield await make(presetRequest(tool, preset), PRESET_WIDTH, { preset: preset.id })
    for (const parameter of picturedChoices(tool, texts.map(({ locale, texts }) => localizeTool(tool, locale, texts))))
      for (const option of parameter.options) yield await make(optionRequest(tool, parameter, option), PRESET_WIDTH, { choice: { parameter: parameter.id, option } })
  }
}

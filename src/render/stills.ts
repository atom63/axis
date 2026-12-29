import optionHashes from './optionStills.generated.json'
import presetHashes from './presetStills.generated.json'
import tileStills from './tileStills.generated.json'

/*
 * The tools' small pictures, drawn ahead by `npm run render:previews` into `public/previews/`. A file's name carries
 * the hash of the drawing it was made from, so a browser may keep it for good; `npm run verify:previews` fails when a
 * tool draws something else by now.
 */

export interface TileStill {
  hash: string
  /** The colour of its corner: a picture that does not fill the tile goes on in it. */
  ground: string
}

export const tileFile = (toolId: string, hash: string) => `previews/${toolId}.${hash}.webp`
export const presetFile = (toolId: string, presetId: string, hash: string) => `previews/${toolId}/${presetId}.${hash}.webp`

export const optionFile = (toolId: string, parameterId: string, option: string, hash: string) => `previews/${toolId}/${parameterId}/${option}.${hash}.webp`

const TILES: Record<string, TileStill> = tileStills
const PRESETS: Record<string, Record<string, string>> = presetHashes
/** By tool, parameter and option. */
const OPTIONS: Record<string, Record<string, Record<string, string>>> = optionHashes

/** What a tool starts from, as a picture. Undefined for a tool added since the pictures were drawn. */
export function tileStill(toolId: string): { href: string; ground: string } | undefined {
  const still = TILES[toolId]
  return still && { href: import.meta.env.BASE_URL + tileFile(toolId, still.hash), ground: still.ground }
}

/** A preset's thumbnail. Undefined for a preset added since the pictures were drawn. */
export function presetStill(toolId: string, presetId: string): string | undefined {
  const hash = PRESETS[toolId]?.[presetId]
  return hash && import.meta.env.BASE_URL + presetFile(toolId, presetId, hash)
}

/** What an option of a tool's choice looks like. Undefined where the options are only words, side by side or not something to see. */
export function optionStill(toolId: string, parameterId: string, option: string): string | undefined {
  const hash = OPTIONS[toolId]?.[parameterId]?.[option]
  return hash && import.meta.env.BASE_URL + optionFile(toolId, parameterId, option, hash)
}

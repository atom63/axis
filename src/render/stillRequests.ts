import { FPS } from '../components/home/loop'
import { uncaptioned } from '../tools/annotation'
import { startOf, tileFrameCount, type ToolCatalogEntry } from '../tools/catalog'
import { buildToolRequest, defaultToolParameters } from '../tools/request'
import { evaluateTimeline, type Timeline } from '../tools/timeline'
import type { ToolDefinition, ToolInputValues, ToolPreset } from '../tools/types'
import { previewCanvas } from './previewCanvas'

/*
 * What a tool's small pictures are drawn from: its tile on the home page and the thumbnails of its presets.
 * `npm run render:previews` draws them ahead (`stills.ts`); only a tile's loop is drawn live, on from the same request.
 */

/** A card's height by its width, as in tool-studio.css. */
const CARD = 5 / 4

function tileTimeline(entry: ToolCatalogEntry, parameters: ReturnType<typeof defaultToolParameters>): Timeline {
  const { preview } = entry
  if (!preview) return { seconds: 2, fps: FPS, tracks: [] }
  return {
    seconds: 2,
    fps: FPS,
    tracks: [
      {
        target: preview.parameterId,
        keys: [
          { t: 0, value: parameters[preview.parameterId] ?? 0, ease: 'smooth' },
          { t: 0.5, value: preview.to, ease: 'smooth' },
        ],
      },
    ],
  }
}

/** One frame of a tool's loop as it starts; the first is the tool's still. */
export function tileRequest(tool: ToolDefinition, entry: ToolCatalogEntry, index = 0) {
  const { preset, inputs } = startOf(tool)
  const parameters = { ...defaultToolParameters(tool), ...preset?.parameters }
  const at = evaluateTimeline(tool, tileTimeline(entry, parameters), { seed: 1, parameters }, index / tileFrameCount(entry))
  return buildToolRequest(tool, { seed: at.seed, inputs: { ...uncaptioned(tool, preset?.inputs), ...inputs }, parameters: at.parameters, canvas: previewCanvas(tool) })
}

/** A preset with its own inputs at the first seed, or with another photo. */
export function presetRequest(tool: ToolDefinition, preset: ToolPreset, photo?: ToolInputValues) {
  // A piece is small and whole, so it is drawn at the card's own shape and never cut by it.
  const canvas = previewCanvas(tool, tool.piece ? CARD : undefined)
  return buildToolRequest(tool, { seed: 1, inputs: { ...uncaptioned(tool, preset.inputs), ...photo }, parameters: { ...defaultToolParameters(tool), ...preset.parameters }, canvas })
}

export const heightAt = (width: number, canvas: { width: number; height: number }) => Math.round((width * canvas.height) / canvas.width)

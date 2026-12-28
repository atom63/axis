import { renderOutput } from '../../render/outputs'
import { renderPool } from '../../render/pool'
import { rasterise } from '../../render/rasterise'
import { heightAt, tileRequest } from '../../render/stillRequests'
import { tools } from '../../tools'
import type { ToolCatalogEntry } from '../../tools/catalog'
import type { Frames } from './loop'

/** Loops are small frames, rendered once per tool and kept for the visit. */
const WIDTH = 480
const cache = new Map<string, Frames>()

/**
 * Renders a tool's loop as it starts. Every frame is an ordinary tool run, so the loop is what the tool makes, not
 * a recording. Frames render in the worker pool a few at a time and land in order.
 */
export async function renderLoop(entry: ToolCatalogEntry, count: number, signal: AbortSignal, onFrame: (state: Frames) => void) {
  const tool = tools.find(({ id }) => id === entry.toolId)
  if (!tool) return
  const kept = cache.get(tool.id)
  if (kept) onFrame(kept)
  const frame = (index: number) => renderOutput(tool.id, tileRequest(tool, entry, index), { lane: 2, signal })
  const height = heightAt(WIDTH, tileRequest(tool, entry).canvas)
  const ahead = renderPool().parallelism * 2
  const queued = new Map<number, ReturnType<typeof frame>>()
  for (let index = kept?.frames.length ?? 0; index < count; index += 1) {
    for (let next = index; next < Math.min(count, index + ahead); next += 1) {
      if (queued.has(next)) continue
      const pending = frame(next)
      pending.catch(() => undefined)
      queued.set(next, pending)
    }
    const { svg } = await queued.get(index)!
    const bitmap = await createImageBitmap(await rasterise(svg, WIDTH, height))
    if (signal.aborted) return
    const state = { frames: [...(cache.get(tool.id)?.frames ?? []), bitmap], width: WIDTH, height }
    cache.set(tool.id, state)
    onFrame(state)
  }
}

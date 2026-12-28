import { useEffect, useState, type CSSProperties } from 'react'
import { tileStill } from '../../render/stills'
import { tileFrameCount, type ToolCatalogEntry } from '../../tools/catalog'
import type { Frames } from './loop'
import { LoopCanvas } from './LoopCanvas'

/** What a tool starts from, as its picture. `playing` runs its loop: the engine and the frames come the first time it is asked for. */
export function ToolPreview({ entry, playing = false }: { entry: ToolCatalogEntry; playing?: boolean }) {
  const [state, setState] = useState<Frames>()
  const total = tileFrameCount(entry)
  const moving = playing && total > 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches

  useEffect(() => {
    if (!moving) return
    const controller = new AbortController()
    // A loop that does not come leaves the picture.
    import('./toolLoop').then(({ renderLoop }) => (controller.signal.aborted ? undefined : renderLoop(entry, total, controller.signal, setState))).catch(() => undefined)
    return () => controller.abort()
  }, [entry, moving, total])

  const drawn = state?.frames.length ?? 0
  const still = tileStill(entry.toolId)
  return (
    <span className="tool-preview" data-loading={(moving && drawn < total) || undefined} data-playing={(moving && drawn === total) || undefined}>
      {moving && state ? (
        <LoopCanvas {...state} total={total} moving />
      ) : still ? (
        // eslint-disable-next-line atom63/no-inline-style -- the picture's own ground, as a custom property
        <img className="tool-preview__still" src={still.href} alt="" loading="lazy" decoding="async" draggable={false} style={{ '--loop-ground': still.ground } as CSSProperties} />
      ) : null}
    </span>
  )
}

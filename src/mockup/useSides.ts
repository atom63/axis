import { useEffect, useMemo, useState } from 'react'
import type { Prints } from '../components/mockup/RecordStage'
import { isAbort } from '../render/pool'
import type { AxisPage } from '../page/types'
import { coverColors, type CoverColors } from './colors'
import { drawSide, LABEL, shrunk, SLEEVE } from './drawSide'
import { SIDES, type SideId } from './renderer'

/** Px of a side on its tile, and of the cover its colours are read from. */
const TILE = 160
const READ = 64

interface Drawn {
  page: AxisPage
  fill: boolean
  picture: HTMLCanvasElement
  tile: string
  colors?: CoverColors
}

/** Draws the four sides. A side that changes keeps its old picture until the new one is there; `failed` names one that cannot be drawn. */
export function useSides(pages: Record<SideId, AxisPage> | undefined, fill: boolean) {
  const [drawn, setDrawn] = useState<Partial<Record<SideId, Drawn>>>({})
  const [failed, setFailed] = useState<SideId>()
  const { front, back, a, b } = pages ?? {}
  useEffect(() => {
    const stop = new AbortController()
    void (async () => {
      const wanted = { front, back, a, b }
      // One after the other, the cover first: they share the renderer, and the colours come from it.
      for (const side of SIDES) {
        const page = wanted[side]
        if (!page) continue
        try {
          const picture = await drawSide(page, side === 'a' || side === 'b' ? LABEL : SLEEVE, fill, stop.signal)
          if (stop.signal.aborted) return
          const tile = shrunk(picture, TILE).toDataURL('image/jpeg', 0.85)
          const colors = side === 'front' ? coverColors(shrunk(picture, READ).getContext('2d')!.getImageData(0, 0, READ, READ).data) : undefined
          setDrawn((now) => ({ ...now, [side]: { page, fill, picture, tile, colors } }))
          setFailed((now) => (now === side ? undefined : now))
        } catch (caught) {
          if (stop.signal.aborted || isAbort(caught)) return
          setFailed(side)
          if (side === 'front') return
        }
      }
    })()
    return () => stop.abort()
  }, [front, back, a, b, fill])

  const pictures = SIDES.map((side) => drawn[side]?.picture)
  const [one, two, three, four] = pictures
  const prints = useMemo((): Prints | undefined => (one && two && three && four ? { front: one, back: two, a: three, b: four } : undefined), [one, two, three, four])
  return { prints, tiles: Object.fromEntries(SIDES.map((side) => [side, drawn[side]?.tile])) as Record<SideId, string | undefined>, colors: drawn.front?.colors, failed, late: SIDES.some((side) => pages && (drawn[side]?.page !== pages[side] || drawn[side]?.fill !== fill)) }
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { isAbort } from '../render/pool'
import type { AxisPage } from '../page/types'
import { coverColors, type CoverColors } from './colors'
import { drawnAt, drawSide, shrunk } from './drawSide'
import type { MockupKind, Size } from './kind'

/** Px of the long side of a side's tile, and of the cover its colours are read from. */
const TILE = 160
const READ = 64

/** What is printed on each side. */
export type Prints = Readonly<Record<string, HTMLCanvasElement>>

interface Drawn {
  /** The page it shows, and how: another tab that writes any page has all of them read again, so what they say is compared. */
  of: string
  picture: HTMLCanvasElement
  tile: string
  colors?: CoverColors
}

/** Whether a picture is a print of this size. */
const fits = (picture: HTMLCanvasElement, size: Size | undefined) => picture.width === size?.width && picture.height === size.height

interface Shown {
  cover?: AxisPage
  name: string
  /** The sides that have a page of their own; the others are made from the cover. */
  own: Readonly<Record<string, AxisPage | undefined>>
  fill: boolean
}

/** Draws the sides of a kind of mockup. A side that changes keeps its old picture until the new one is there; `failed` names one that cannot be drawn. */
export function useSides({ sides }: MockupKind, { cover, name, own, fill }: Shown) {
  const [drawn, setDrawn] = useState<Readonly<Record<string, Drawn>>>({})
  const [failed, setFailed] = useState<string>()
  const latest = useRef(drawn)
  const front = sides[0].id
  const as = (page: AxisPage) => `${fill ? 'fill' : ''}${JSON.stringify(page)}`

  const shown = cover && as(cover)
  // The other sides may be in the cover's colours, which are read from its picture.
  const colors = drawn[front]?.colors
  const known = drawn[front]?.of === shown ? colors : undefined
  const pages: Record<string, AxisPage | undefined> = Object.fromEntries(sides.map(({ id, made }) => [id, id === front ? cover : (own[id] ?? (cover && known && made?.(cover, name, known)))]))
  const wanted = Object.fromEntries(sides.map(({ id }) => [id, pages[id] && as(pages[id])]))
  const key = JSON.stringify(wanted)

  useEffect(() => {
    const stop = new AbortController()
    const asked = JSON.parse(key) as Record<string, string | undefined>
    void (async () => {
      // One after the other, the cover first: they share the renderer, and the colours come from it.
      for (const { id, size: own } of sides) {
        const of = asked[id]
        const cover = id === front ? undefined : latest.current[front]?.picture
        const size = own ?? (cover && { width: cover.width, height: cover.height })
        if (!of) continue
        const now = latest.current[id]
        if (now?.of === of && (id === front || fits(now.picture, size))) {
          // It was there before one that could not be drawn.
          setFailed((side) => (side === id ? undefined : side))
          continue
        }
        try {
          // Sides with the same page, as of one poster hung three times, are drawn once.
          const same = Object.values(latest.current).find((other) => other.of === of && fits(other.picture, size))
          const picture = same?.picture ?? (await drawSide(JSON.parse(of.replace(/^fill/, '')) as AxisPage, size, of.startsWith('fill'), stop.signal))
          if (stop.signal.aborted) return
          const colors = id === front ? coverColors(drawnAt(picture, READ, READ).getContext('2d')!.getImageData(0, 0, READ, READ).data) : undefined
          latest.current = { ...latest.current, [id]: { of, picture, tile: same?.tile ?? shrunk(picture, TILE).toDataURL('image/jpeg', 0.85), colors } }
          setDrawn(latest.current)
          setFailed((now) => (now === id ? undefined : now))
        } catch (caught) {
          if (stop.signal.aborted || isAbort(caught)) return
          setFailed(id)
          if (id === front) return
        }
      }
    })()
    return () => stop.abort()
  }, [sides, front, key])

  const prints = useMemo((): Prints | undefined => (sides.every(({ id }) => drawn[id]) ? Object.fromEntries(sides.map(({ id }) => [id, drawn[id].picture])) : undefined), [sides, drawn])
  return { pages, prints, drawn, colors, failed, late: sides.some(({ id }) => !wanted[id] || drawn[id]?.of !== wanted[id]) }
}

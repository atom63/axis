import { useEffect, useState } from 'react'
import type { ToolRunRequest } from '../tools/types'
import { isAbort, renderPool } from './pool'
import { rasterise } from './rasterise'
import { heightAt } from './stillRequests'

/*
 * The small pictures of a tool drawn here, from the photo on the page, where the ones drawn ahead (`stills.ts`)
 * show a sample.
 */

/** Tools that are about what they do to a photo, so their small pictures show the one in use. */
const OF_THE_PHOTO = ['texture', 'photo-print']

export const showsOwnPhoto = (toolId: string) => OF_THE_PHOTO.includes(toolId)

export interface OwnStill {
  tool: string
  request: ToolRunRequest
}

/** Twice the width a thumbnail shows at, as those drawn ahead. */
const WIDTH = 200
/** How long a photo rests before it is drawn small: its crop is dragged. */
const REST = 200
/** A few photos' worth of both tools. */
const KEPT = 120

const drawn = new Map<string, string>()

function keep(key: string, href: string) {
  drawn.delete(key)
  drawn.set(key, href)
  if (drawn.size > KEPT) drawn.delete(drawn.keys().next().value!)
}

async function draw({ tool, request }: OwnStill, signal: AbortSignal) {
  // Past the shared outputs: a small picture is not worth the frames of a loop it would push out.
  const { svg } = await renderPool().run({ type: 'run', toolId: tool, request }, { lane: 2, signal })
  signal.throwIfAborted()
  const canvas = await rasterise(svg, WIDTH, heightAt(WIDTH, request.canvas))
  return canvas.toDataURL('image/webp', 0.84)
}

/** The address of a small picture drawn here; undefined until it is there, when nothing is asked for and when it cannot be drawn. */
export function useOwnStill(still: OwnStill | undefined): string | undefined {
  const key = still && JSON.stringify(still)
  const [shown, setShown] = useState<{ key: string; href: string }>()
  useEffect(() => {
    if (!key || drawn.has(key)) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      draw(JSON.parse(key) as OwnStill, controller.signal).then(
        (href) => {
          keep(key, href)
          if (!controller.signal.aborted) setShown({ key, href })
        },
        (error: unknown) => {
          // The sample stays up.
          if (!isAbort(error)) console.warn('A small picture could not be drawn', error)
        },
      )
    }, REST)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [key])
  return key && (drawn.get(key) ?? (shown?.key === key ? shown.href : undefined))
}

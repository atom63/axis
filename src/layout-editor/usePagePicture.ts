import { useEffect, useMemo, useRef } from 'react'
import { applyEffects, effectsSupported } from '../effects/browser'
import { writePagePicture } from '../lib/keptPages'
import { keepSharpPicture } from '../lib/openingPicture'
import { effectPass } from '../page/effects'
import { pageSeparation } from '../page/plates'
import { renderPage, sideOf, type Picture } from '../page/render'
import type { ResolvedPage } from '../page/types'
import { rasterise } from '../render/rasterise'
import { separatedFrameSvg } from '../separation/browser'
import { atOpening } from './phoneMotion'
import { backCanvas } from './sheetPictures'
import { framesAt } from './usePagePictures'
import type { LayoutEditor } from './useLayoutEditor'

/** Long side of a page's picture in the lists, px: about twice what the home page shows it at. */
const SIDE = 480
/** How long a page rests before its picture is drawn, ms. */
const REST = 500
/** The picture the page opens with next time is as large as a screen shows it, and drawn once a page has rested longer, ms. */
const SHARP = 1600
const LONG_REST = 2000
/** A device that takes longer than this for the small one, ms, is spared the large one. */
const QUICK = 150

/** Once there is nothing else to do; Safari cannot say, and goes on after the rest it had. */
const idle = () => new Promise<unknown>((resolve) => (window.requestIdleCallback ? window.requestIdleCallback(resolve) : resolve(undefined)))

/** The front of a page as its export draws it, `side` px long: its effects, paper and folds too. */
export async function pageCanvas(page: ResolvedPage, pictures: Record<string, Picture>, side = SIDE): Promise<HTMLCanvasElement> {
  const { print: svg, width, height, finishes, acrylics } = renderPage(sideOf(page, 'front'), pictures, { frames: await framesAt(page, page.t) })
  const scale = side / Math.max(width, height)
  const [w, h] = [Math.round(width * scale), Math.round(height * scale)]
  const separation = pageSeparation(page, scale)
  const canvas = await rasterise(separation ? await separatedFrameSvg(svg, w, h, separation) : svg, w, h)
  const pass = effectPass(page, page.t, finishes, acrylics)
  if (pass && effectsSupported()) await applyEffects(canvas, pass, page.fold && (await backCanvas(page, pictures, scale)))
  return canvas
}

/** Draws the page's small picture once it rests, for the list of pages, when it is `listed`; not while the editor is in one of its sheets. */
export function usePagePicture({ id, whole, inside, pictures, settled, dragging, previewing, keptAt }: LayoutEditor, listed: boolean) {
  const resolved = useMemo(() => (listed && inside.element === undefined && whole ? atOpening(whole) : undefined), [listed, inside.element, whole])
  /** Which version of the page the sharp picture kept last shows: looking at a choice and leaving it changes nothing. */
  const sharpOf = useRef<number>(undefined)
  useEffect(() => {
    if (!resolved || !settled || dragging || previewing) return
    let stopped = false
    const timer = window.setTimeout(async () => {
      try {
        const at = keptAt()
        const began = performance.now()
        const canvas = await pageCanvas(resolved, pictures)
        if (stopped) return
        writePagePicture(id, canvas.toDataURL('image/jpeg', 0.7), at ?? null)
        if (at === undefined || at === sharpOf.current || performance.now() - began > QUICK) return
        await new Promise((rested) => window.setTimeout(rested, LONG_REST))
        await idle()
        if (stopped) return
        const large = await pageCanvas(resolved, pictures, Math.min(SHARP, Math.max(window.innerWidth, window.innerHeight) * window.devicePixelRatio))
        const blob = await new Promise<Blob | null>((made) => large.toBlob(made, 'image/jpeg', 0.92))
        if (!blob || stopped) return
        await keepSharpPicture(id, blob, at)
        sharpOf.current = at
      } catch {
        // The list then keeps the picture it has.
      }
    }, REST)
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
  }, [id, resolved, pictures, settled, dragging, previewing, keptAt])
}

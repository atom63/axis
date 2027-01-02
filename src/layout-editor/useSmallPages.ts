import { useEffect, useRef } from 'react'
import { applyEffects, effectsSupported } from '../effects/browser'
import { drawSvg } from '../engine/drawSvg'
import { effectPass } from '../page/effects'
import { pageDrawer } from '../page/render'
import type { ResolvedPage } from '../page/types'
import { getFace } from '../tools/layout/face'
import type { LayoutEditor } from './useLayoutEditor'

/** The small pages' long side in px, and how long the page rests before they are drawn again. */
const SMALL = 360
const REST = 200

export type Look = Pick<ResolvedPage, 'ink' | 'paper' | 'finish' | 'wear' | 'fold' | 'slide' | 'film' | 'drops'>

/**
 * Draws the page small, once in every look. The canvas of the exports draws them too: each kind of paper is a shader of
 * its own, and a canvas that came and went with the panel had all of them compiled again each time it opened.
 */
export function useSmallPages<K extends string>({ resolved, pictures, layers, dragging }: LayoutEditor, looks: Record<K, Look>) {
  const nodes = useRef<Partial<Record<K, HTMLCanvasElement | null>>>({})
  const { elements, palette, canvas, grid, overrides, effects, light, t } = resolved ?? {}
  const wanted = JSON.stringify(looks)
  useEffect(() => {
    if (!resolved || dragging) return
    let cancelled = false
    const timer = setTimeout(async () => {
      const page = { ...resolved, elements: resolved.elements.filter((element) => element.kind !== 'text' || getFace(element.text.face)) }
      const { print: svg, width, height, ...plates } = pageDrawer({ ...page, ink: page.ink ?? Object.values<Look>(looks).find(({ ink }) => ink)?.ink }, pictures)(page.t)
      const raster = document.createElement('canvas')
      const scale = SMALL / Math.max(width, height)
      raster.width = Math.round(width * scale)
      raster.height = Math.round(height * scale)
      await drawSvg(raster.getContext('2d')!, svg, raster.width, raster.height)
      if (cancelled) return
      for (const [name, look] of Object.entries(JSON.parse(wanted)) as [K, Look][]) {
        const node = nodes.current[name]
        if (!node) continue
        const pass = effectPass({ ...page, ink: undefined, paper: undefined, finish: undefined, wear: undefined, fold: undefined, slide: undefined, film: undefined, drops: undefined, ...look }, page.t, plates)
        // Without WebGL the tiles stay empty and the panel says why.
        if (pass && !effectsSupported()) return
        const drawn = Object.assign(document.createElement('canvas'), { width: raster.width, height: raster.height })
        drawn.getContext('2d')!.drawImage(raster, 0, 0)
        if (pass) await applyEffects(drawn, pass)
        if (cancelled) return
        node.width = raster.width
        node.height = raster.height
        node.getContext('2d')!.drawImage(drawn, 0, 0)
        node.dataset.drawn = 'true'
      }
    }, REST)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // `layers` stands for the faces, which live outside React; the page's own sheet counts only through `looks`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elements, palette, canvas, grid, overrides, effects, light, t, pictures, layers, dragging, wanted])
  return nodes
}

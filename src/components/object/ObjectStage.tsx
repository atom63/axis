import { useEffect, useEffectEvent, useImperativeHandle, useRef, type KeyboardEvent, type PointerEvent, type Ref } from 'react'
import { useI18n } from '../../i18n/context'
import { ObjectRenderer, type Shown } from '../../object/renderer'
import type { Volume } from '../../object/volume'
import { isThing } from '../../tools/object-3d/kinds'

/** Samples a pixel at rest: a metal has nothing but its edges to smooth. */
const REST = { things: 400, metals: 64 }
/** Px drawn at rest, and while something moves the most and the least. */
const SHARP = 1.6e6
const QUICK = 5e5
const ROUGH = 6e4
/** How long a hand is taken to be still moving after its last move, ms. */
const SETTLE = 200
/** What a frame may take while something moves, ms. */
const FRAME = 24
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }
/** Degrees a px of dragging turns it. */
const PACE = 0.45

export interface ObjectCamera {
  /** The object as it stands, cut out on a clear ground. Rejects when `signal` stops it. */
  picture: (long: number, onProgress: (share: number) => void, signal: AbortSignal) => Promise<ImageData>
}

interface ObjectStageProps {
  ref: Ref<ObjectCamera>
  volume?: Volume
  shown: Shown
  label: string
  onTurn: (turn: number, tilt: number) => void
  /** This browser cannot draw it. */
  onFail: () => void
  /** The graphics card was taken away and is back: the stage has to be made again. */
  onLost: () => void
}

/** The object, and the hand on it: a drag or the arrow keys turn it. Rough while it moves, cleaner the longer it rests. */
export function ObjectStage({ ref, volume, shown, label, onTurn, onFail, onLost }: ObjectStageProps) {
  const { t } = useI18n()
  const canvas = useRef<HTMLCanvasElement>(null)
  const made = useRef<ObjectRenderer>(undefined)
  const moving = useRef(0)
  const exporting = useRef(false)
  const waiting = useRef<Promise<unknown>>(undefined)
  const held = useRef<{ x: number; y: number }>(undefined)
  const fail = useEffectEvent(onFail)
  const remake = useEffectEvent(onLost)
  const now = useEffectEvent(() => ({ volume, shown }))

  useEffect(() => {
    const element = canvas.current!
    const lost = (event: Event) => event.preventDefault()
    const back = () => remake()
    element.addEventListener('webglcontextlost', lost)
    element.addEventListener('webglcontextrestored', back)
    const unlisten = () => {
      element.removeEventListener('webglcontextlost', lost)
      element.removeEventListener('webglcontextrestored', back)
    }
    let renderer: ObjectRenderer
    try {
      renderer = new ObjectRenderer(element)
    } catch {
      // One that is lost for now is no fault of the browser's: it is made again once it is back.
      if (!element.getContext('webgl2')?.isContextLost()) fail()
      return unlisten
    }
    made.current = renderer
    let gone = false
    let asked = 0
    /** Px a rough picture has, and what one sample of it takes, ms. */
    let rough = QUICK / 2
    let cost = FRAME
    const frame = async () => {
      const current = now()
      const { clientWidth: w, clientHeight: h } = element
      if (!current.volume || !w || !h || exporting.current || document.hidden || renderer.lost) return
      // Another object keeps the one before in sight until its shape is there: its look is not for that shape.
      if (current.volume.kind !== current.shown.kind) {
        element.dataset.samples = '0'
        return
      }
      renderer.load(current.volume)
      const busy = performance.now() < moving.current
      const scale = Math.min(window.devicePixelRatio, 2, Math.sqrt((busy ? rough : SHARP) / (w * h)))
      renderer.size(Math.max(2, Math.round(w * scale)), Math.max(2, Math.round(h * scale)))
      if (renderer.count >= REST[isThing(current.shown.kind) ? 'things' : 'metals']) return
      const passes = busy ? Math.min(6, Math.max(1, Math.floor(FRAME / cost))) : 1
      const began = performance.now()
      for (let pass = 0; pass < passes; pass += 1) renderer.step(current.shown, busy)
      await renderer.finish()
      if (gone) return
      if (busy) {
        cost = cost * 0.6 + ((performance.now() - began) / passes) * 0.4
        // As many px as this card can turn smoothly; in steps, as another size starts the picture again.
        if (cost > FRAME * 1.5) rough = Math.max(ROUGH, rough * 0.6)
        else if (cost < FRAME / 4) rough = Math.min(QUICK, rough * 1.5)
      }
      renderer.show(current.shown.kind)
      element.dataset.samples = String(renderer.count)
    }
    const draw = () => {
      const work = frame().catch(() => {
        // The shader does not run here.
        if (!gone && !renderer.lost) fail()
      })
      waiting.current = work
      void work.then(() => {
        if (!gone) asked = requestAnimationFrame(draw)
      })
    }
    asked = requestAnimationFrame(draw)
    return () => {
      gone = true
      cancelAnimationFrame(asked)
      unlisten()
      made.current = undefined
      renderer.dispose()
    }
  }, [])

  // Whatever changes, the picture starts again; while it keeps changing it stays rough.
  const first = useRef(true)
  useEffect(() => {
    if (!first.current) moving.current = performance.now() + SETTLE
    first.current = false
    made.current?.reset()
  }, [shown])

  useImperativeHandle(ref, () => ({
    async picture(long, onProgress, signal) {
      const renderer = made.current
      if (!renderer) throw new Error('The object is not there')
      exporting.current = true
      try {
        await waiting.current
        if (volume) renderer.load(volume)
        const there = new AbortController()
        const stop = AbortSignal.any([signal, there.signal])
        return await renderer.picture(shown, long, (share) => {
          // Off the page there is no one to save it for.
          if (made.current !== renderer) there.abort()
          else onProgress(share)
        }, stop)
      } finally {
        exporting.current = false
      }
    },
  }))

  const turn = (x: number, y: number) => {
    if (!exporting.current) onTurn(x, y)
  }
  function onKeyDown(event: KeyboardEvent) {
    const arrow = ARROWS[event.key]
    if (!arrow || event.metaKey || event.ctrlKey || event.altKey) return
    turn(...arrow)
    event.preventDefault()
  }
  const letGo = () => (held.current = undefined)

  return (
    <>
      <canvas
        ref={canvas}
        className="object-stage"
        tabIndex={0}
        role="application"
        aria-label={label}
        aria-describedby="object-keys"
        onKeyDown={onKeyDown}
        onPointerDown={(event: PointerEvent<HTMLCanvasElement>) => {
          // With Control a Mac opens the menu.
          if (event.button || event.ctrlKey || !event.isPrimary) return
          event.currentTarget.setPointerCapture(event.pointerId)
          held.current = { x: event.clientX, y: event.clientY }
        }}
        onPointerMove={(event) => {
          const from = held.current
          if (!from || !event.isPrimary) return
          held.current = { x: event.clientX, y: event.clientY }
          turn((event.clientX - from.x) * PACE, (event.clientY - from.y) * PACE)
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onLostPointerCapture={letGo}
      />
      <p id="object-keys" className="visually-hidden">
        {t('object.keys')}
      </p>
    </>
  )
}

import { useEffect, useEffectEvent, useImperativeHandle, useRef, type KeyboardEvent, type PointerEvent, type Ref } from 'react'
import { useI18n } from '../../i18n/context'
import { nextPaint } from '../../lib/nextPaint'
import { linear, RecordRenderer, SIDES, type Pressing, type SideId } from '../../mockup/renderer'
import { framed, makeScene, startCamera, type LightId, type View } from '../../mockup/scenes'

export type Prints = Record<SideId, HTMLCanvasElement>

/** Samples a pixel: for a picture at rest, for one that moves, and for an export, which has to have some and then stops with the time. */
const REST = 500
const MOVING = 8
const EXPORT = { most: 400, least: 96, seconds: 45 }
/** Px drawn at rest and while something moves. */
const SHARP = 1.4e6
const QUICK = 2.6e5
/** How long a hand is taken to be still moving after its last move, ms. */
const SETTLE = 250
/** What a frame may take while something moves, ms. */
const FRAME = 20
/** Degrees a second: 33⅓ turns a minute. */
const SPEED = 200
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 4], ArrowDown: [0, -4] }

const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value))

export interface RecordCamera {
  /** The record as it stands, traced at this size. Rejects when `signal` stops it. */
  picture: (width: number, height: number, onProgress: (share: number) => void, signal: AbortSignal) => Promise<Blob>
  /** The view as it was before a hand turned it. */
  straighten: () => void
}

interface RecordStageProps {
  ref: Ref<RecordCamera>
  /** What is printed on it; without it the stage is empty. */
  prints?: Prints
  pressing: Pressing
  colors: readonly [string, string, string]
  /** `#rrggbb` */
  ground: string
  light: LightId
  view: View
  out: number
  spinning: boolean
  label: string
  /** A hand has turned it away from where the view starts, or it is back there. */
  onTurned: (turned: boolean) => void
  /** This browser cannot draw it. */
  onFail: () => void
  /** The graphics card was taken away and is back: the stage has to be made again. */
  onLost: () => void
}

/** The record on its ground, and the hand on it: drag turns it, scroll and pinch come closer, arrow keys do both. */
export function RecordStage({ ref, prints, pressing, colors, ground, light, view, out, spinning, label, onTurned, onFail, onLost }: RecordStageProps) {
  const { t } = useI18n()
  const canvas = useRef<HTMLCanvasElement>(null)
  const made = useRef<RecordRenderer>(undefined)
  const camera = useRef(startCamera(view))
  const spin = useRef(0)
  const moving = useRef(0)
  const exporting = useRef(false)
  const hands = useRef(new Map<number, { x: number; y: number }>())

  const fail = useEffectEvent(onFail)
  const remake = useEffectEvent(onLost)
  const straight = useEffectEvent(() => onTurned(false))
  const sceneAt = (aspect: number) => makeScene({ view, light, ground: linear(ground), out, spin: spin.current, camera: framed(camera.current, view, aspect) })
  const scene = useEffectEvent(sceneAt)
  const wheeled = useEffectEvent((by: number) => closer(by))
  const turning = useEffectEvent(() => spinning)

  /** The picture starts again, rough while this goes on. */
  function stir() {
    moving.current = performance.now() + SETTLE
    made.current?.reset()
  }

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
    let renderer: RecordRenderer
    try {
      renderer = new RecordRenderer(element)
    } catch {
      // One that is lost for now is no fault of the browser's: it is made again once it is back.
      if (!element.getContext('webgl2')?.isContextLost()) fail()
      return unlisten
    }
    made.current = renderer
    let asked = 0
    let last = performance.now()
    /** What one sample of a rough picture takes, ms. */
    let cost = 16
    const draw = (now: number) => {
      asked = requestAnimationFrame(draw)
      const passed = Math.min(100, now - last)
      last = now
      if (!renderer.hasPrints || exporting.current || document.hidden || renderer.lost) return
      const turns = turning()
      const busy = turns || now < moving.current
      const { clientWidth: w, clientHeight: h } = element
      if (!w || !h) return
      const scale = Math.min(window.devicePixelRatio, 2, Math.sqrt((busy ? QUICK : SHARP) / (w * h)))
      renderer.size(Math.round(w * scale), Math.round(h * scale))
      if (turns) {
        spin.current = (spin.current - (passed / 1000) * SPEED) % 360
        renderer.reset()
      }
      if (renderer.count >= (busy ? MOVING : REST)) return
      const shown = scene(w / h)
      const passes = busy ? clamp(Math.round(FRAME / cost), 1, MOVING) : 1
      const began = performance.now()
      // A turning record shows other grain in each frame.
      for (let pass = 0; pass < passes; pass += 1) renderer.step(shown, turns ? Math.floor(now) % 977 : 0)
      if (busy) {
        renderer.finish()
        cost = cost * 0.8 + ((performance.now() - began) / passes) * 0.2
      }
      renderer.show()
      element.dataset.samples = String(renderer.count)
    }
    asked = requestAnimationFrame(draw)
    // React's own wheel listener is passive, and the page must not zoom or go back.
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const lines = event.deltaMode === 1 ? 16 : 1
      wheeled(Math.exp(clamp(event.deltaY * lines, -60, 60) * (event.ctrlKey ? 0.01 : 0.002)))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => {
      cancelAnimationFrame(asked)
      unlisten()
      element.removeEventListener('wheel', wheel)
      made.current = undefined
      renderer.dispose()
    }
  }, [])

  function closer(by: number) {
    if (exporting.current) return
    camera.current = { ...camera.current, fov: clamp(camera.current.fov * by, 0.08, 1) }
    stir()
    onTurned(true)
  }

  function turn(az: number, el: number) {
    if (exporting.current) return
    const { current } = camera
    camera.current = { ...current, az: current.az + az, el: clamp(current.el + el, 8, 90) }
    stir()
    onTurned(true)
  }

  // The print first, as the first frame needs all of it.
  const waiting = useRef<Prints>(undefined)
  useEffect(() => {
    if (!prints || !made.current) return
    // A picture being saved keeps the prints it began with.
    if (exporting.current) waiting.current = prints
    else for (const side of SIDES) made.current.print(side, prints[side])
  }, [prints])
  const [first, second, third] = colors
  useEffect(() => made.current?.vinyl(pressing, [first, second, third]), [pressing, first, second, third])
  useEffect(() => {
    camera.current = startCamera(view)
    straight()
  }, [view])
  useEffect(() => made.current?.reset(), [view, light, ground, spinning])
  const opened = useRef(out)
  useEffect(() => {
    if (opened.current === out) return
    opened.current = out
    stir()
  }, [out])

  useImperativeHandle(ref, () => ({
    straighten() {
      camera.current = startCamera(view)
      made.current?.reset()
      onTurned(false)
    },
    async picture(width, height, onProgress, signal) {
      const renderer = made.current
      if (!renderer) throw new Error('The record is not there')
      exporting.current = true
      try {
        const still = sceneAt(width / height)
        renderer.size(width, height)
        renderer.reset()
        const began = performance.now()
        const spent = () => (performance.now() - began) / 1000
        while (renderer.count < EXPORT.most && (renderer.count < EXPORT.least || spent() < EXPORT.seconds)) {
          renderer.step(still)
          renderer.finish()
          // Off the page there is no one to save it for.
          if (made.current !== renderer) throw new DOMException('The record is gone', 'AbortError')
          if (renderer.lost) throw new Error('The browser took the graphics card away; try again.')
          // Once it is there, now and then is enough to see it grow clean.
          if (renderer.count < 4 || renderer.count % 8 === 0) {
            renderer.show()
            const { count } = renderer
            onProgress(Math.max(count / EXPORT.most, Math.min(count / EXPORT.least, spent() / EXPORT.seconds, 1)))
          }
          await nextPaint()
          signal.throwIfAborted()
        }
        renderer.show()
        return await new Promise<Blob>((resolve, reject) => renderer.canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be saved'))), 'image/png'))
      } finally {
        exporting.current = false
        if (made.current === renderer) {
          renderer.reset()
          const { current: next } = waiting
          if (next) for (const side of SIDES) renderer.print(side, next[side])
        }
        waiting.current = undefined
      }
    },
  }))

  function onKeyDown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const arrow = ARROWS[event.key]
    if (arrow) turn(...arrow)
    else if (event.key === '+' || event.key === '=') closer(0.85)
    else if (event.key === '-') closer(1 / 0.85)
    else return
    event.preventDefault()
  }

  const letGo = (event: PointerEvent) => void hands.current.delete(event.pointerId)

  return (
    <>
      <canvas
        ref={canvas}
        className="record-stage"
        tabIndex={0}
        role="application"
        aria-label={label}
        aria-describedby="record-keys"
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          // With Control a Mac opens the menu.
          if (event.button || event.ctrlKey) return
          event.currentTarget.setPointerCapture(event.pointerId)
          hands.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
        }}
        onPointerMove={(event) => {
          const from = hands.current.get(event.pointerId)
          if (!from) return
          const to = { x: event.clientX, y: event.clientY }
          const other = [...hands.current].find(([id]) => id !== event.pointerId)?.[1]
          hands.current.set(event.pointerId, to)
          if (!other) return turn((from.x - to.x) * 0.25, (to.y - from.y) * 0.2)
          const [was, is] = [from, to].map(({ x, y }) => Math.max(24, Math.hypot(x - other.x, y - other.y)))
          closer(was / is)
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onLostPointerCapture={letGo}
      />
      <p id="record-keys" className="visually-hidden">
        {t('record.keys')}
      </p>
    </>
  )
}

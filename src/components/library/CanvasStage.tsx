import { LoadingRegion } from '@atom63/ui-react'
import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useI18n } from '../../i18n/context'
import { LIBRARY, posterTitle, type LibraryPoster } from '../../library'
import { PosterCanvas, type CanvasColors, type Rect } from '../../library/canvas/engine'
import type { CanvasShape } from '../../library/canvas/shapes'
import { Opening } from '../Opening'
import { MOTION } from '../../motion/tokens'

const FILES = LIBRARY.map(({ picture, tile, width, height, set, key, of }) => ({ picture, tile, width, height, set: set.id, family: of ?? key }))
/** A press that moves further than this, in pixels, holds the canvas; one that does not picks a poster. */
const SLIP = 6
/** How much of its speed the canvas keeps when it is let go: the distance of this many seconds. */
const THROW = 0.22
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }

/** The stage's colours as WebGL takes them, whatever form the tokens have. */
function readColors(stage: HTMLElement): CanvasColors {
  const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  const { backgroundColor, color, borderColor } = getComputedStyle(stage)
  const [ground, ink, blank] = [backgroundColor, color, borderColor].map((value) => {
    paint.clearRect(0, 0, 1, 1)
    paint.fillStyle = value
    paint.fillRect(0, 0, 1, 1)
    return [...paint.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((part) => part / 255)
  })
  return { ground, ink, blank }
}

const setRect = (element: HTMLElement | null, rect: Rect | undefined) => {
  if (!element) return
  element.hidden = !rect
  if (!rect) return
  element.style.setProperty('--at-x', `${rect.left}px`)
  element.style.setProperty('--at-y', `${rect.top}px`)
  element.style.setProperty('--at-width', `${rect.width}px`)
  element.style.setProperty('--at-height', `${rect.height}px`)
}

interface CanvasStageProps {
  shape: CanvasShape
  /** The poster shown large over the canvas, which stands in front on it too. */
  shown?: LibraryPoster
  engineRef: RefObject<PosterCanvas | null>
  /** A poster was picked and has come to the front; `from` is where it stands. */
  onOpen: (poster: LibraryPoster, from: HTMLElement) => void
  /** This browser cannot draw it. */
  onFail: () => void
  /** The graphics card was taken away and is back: the canvas has to be made again. */
  onLost: () => void
}

/** The library's canvas and the hand on it: drag, scroll, pinch, arrow keys, and a click for one poster. */
export function CanvasStage({ shape, shown, engineRef, onOpen, onFail, onLost }: CanvasStageProps) {
  const { t, locale } = useI18n()
  const still = useMediaQuery('(prefers-reduced-motion: reduce)')
  const canvas = useRef<HTMLCanvasElement>(null)
  const hands = useRef(new Map<number, { x: number; y: number }>())
  const label = useRef<HTMLDivElement>(null)
  const front = useRef<HTMLImageElement>(null)
  const [filled, setFilled] = useState(false)
  const [hovered, setHovered] = useState<number>()
  /** The poster on its way to the front. */
  const [picked, setPicked] = useState<LibraryPoster>()
  if (shown && picked) setPicked(undefined)
  const inFront = shown ?? picked
  const pointed = hovered === undefined ? undefined : LIBRARY[hovered]
  const fail = useEffectEvent(onFail)
  const remake = useEffectEvent(onLost)
  const show = useEffectEvent((poster: LibraryPoster) => front.current && onOpen(poster, front.current))
  const first = useEffectEvent(() => ({ shape, still }))

  useEffect(() => {
    const element = canvas.current!
    const small = window.matchMedia('(pointer: coarse)').matches
    let made: PosterCanvas
    try {
      const { shape, still } = first()
      made = new PosterCanvas(element, FILES, shape, readColors(element), { still, small })
    } catch {
      return fail()
    }
    engineRef.current = made
    made.onHover = setHovered
    made.onFilled = () => setFilled(true)
    let frames = 0
    made.onFrame = () => {
      setRect(label.current, made.hoveredRect())
      setRect(front.current, made.frontRect())
      // The ground follows the theme.
      if (++frames % 30 === 0) made.recolor(readColors(element))
    }
    const size = new ResizeObserver(() => made.resize())
    size.observe(element)
    const seen = () => (document.hidden ? made.stop() : made.start())
    document.addEventListener('visibilitychange', seen)
    seen()
    // The browser took the graphics card back: the page starts the canvas again.
    const lost = (event: Event) => {
      event.preventDefault()
      made.stop()
    }
    const back = () => remake()
    element.addEventListener('webglcontextlost', lost)
    element.addEventListener('webglcontextrestored', back)
    // React's own wheel listener is passive, and the page must not zoom or go back.
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const lines = event.deltaMode === 1 ? 16 : 1
      if (event.ctrlKey || event.metaKey) made.zoom(-Math.max(-60, Math.min(60, event.deltaY * lines)) * 0.01, { x: event.offsetX, y: event.offsetY })
      else made.scroll(event.deltaX * lines, event.deltaY * lines)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    // Safari tells of a pinch on a trackpad in its own way.
    let pinched = 1
    const pinch = (event: Event) => {
      event.preventDefault()
      const { scale, clientX, clientY } = event as Event & { scale: number; clientX: number; clientY: number }
      if (event.type === 'gesturechange' && !hands.current.size) made.zoom(Math.log(scale / pinched), { x: clientX, y: clientY })
      pinched = scale
    }
    element.addEventListener('gesturestart', pinch)
    element.addEventListener('gesturechange', pinch)
    return () => {
      element.removeEventListener('gesturestart', pinch)
      element.removeEventListener('gesturechange', pinch)
      size.disconnect()
      document.removeEventListener('visibilitychange', seen)
      element.removeEventListener('wheel', wheel)
      element.removeEventListener('webglcontextlost', lost)
      element.removeEventListener('webglcontextrestored', back)
      made.dispose()
      engineRef.current = null
    }
  }, [engineRef])

  useEffect(() => engineRef.current?.change(shape), [engineRef, shape])
  useEffect(() => engineRef.current?.calm(still), [engineRef, still])
  useEffect(() => engineRef.current?.bring(inFront ? LIBRARY.indexOf(inFront) : undefined), [engineRef, inFront])

  function open(at: number | undefined) {
    if (at === undefined || picked || shown) return
    setPicked(LIBRARY[at])
  }
  // It opens large once it has come to the front, and stays there until the address says so too.
  useEffect(() => {
    if (!picked) return
    const opening = window.setTimeout(() => show(picked), still ? 0 : MOTION.canvas.lift * 1000)
    return () => window.clearTimeout(opening)
  }, [picked, still])

  const press = useRef({ moved: 0, vx: 0, vy: 0, at: 0 })
  const place = (event: { nativeEvent: { offsetX: number; offsetY: number } }) => ({ x: event.nativeEvent.offsetX, y: event.nativeEvent.offsetY })

  function onKeyDown(event: KeyboardEvent) {
    const arrow = ARROWS[event.key]
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (arrow) engineRef.current?.step(...arrow)
    else if (event.key === '+' || event.key === '=') engineRef.current?.zoom(0.35)
    else if (event.key === '-') engineRef.current?.zoom(-0.35)
    else if (event.key === 'Enter' || event.key === ' ') open(engineRef.current?.pick())
    else return
    event.preventDefault()
  }

  function letGo(event: PointerEvent<HTMLCanvasElement>) {
    hands.current.delete(event.pointerId)
    if (hands.current.size) return
    delete event.currentTarget.dataset.held
    engineRef.current?.hold(false)
  }

  return (
    <>
      <canvas
        ref={canvas}
        className="library-canvas__stage"
        data-pointed={pointed ? '' : undefined}
        tabIndex={0}
        role="application"
        aria-label={t('library.canvas.label')}
        aria-describedby="library-canvas-keys"
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          // With Control a Mac opens the menu.
          if (event.button || event.ctrlKey) return
          event.currentTarget.setPointerCapture(event.pointerId)
          hands.current.set(event.pointerId, place(event))
          if (hands.current.size === 1) press.current = { moved: 0, vx: 0, vy: 0, at: event.timeStamp }
          // Two fingers never pick a poster.
          else press.current.moved = Infinity
        }}
        onPointerMove={(event) => {
          const to = place(event)
          const from = hands.current.get(event.pointerId)
          if (event.pointerType === 'mouse') engineRef.current?.point(to)
          if (!from) return
          const [dx, dy] = [to.x - from.x, to.y - from.y]
          const other = [...hands.current].find(([id]) => id !== event.pointerId)?.[1]
          if (other) {
            const [was, is] = [from, to].map(({ x, y }) => Math.max(24, Math.hypot(x - other.x, y - other.y)))
            engineRef.current?.zoom(Math.log(is / was), { x: (to.x + other.x) / 2, y: (to.y + other.y) / 2 })
            engineRef.current?.drag(dx / 2, dy / 2)
            hands.current.set(event.pointerId, to)
            return
          }
          const now = press.current
          now.moved = Math.max(now.moved, Math.hypot(dx, dy))
          if (now.moved < SLIP) return
          engineRef.current?.hold(true)
          event.currentTarget.dataset.held = ''
          engineRef.current?.drag(dx, dy)
          const passed = Math.max(4, event.timeStamp - now.at) / 1000
          now.vx += (dx / passed - now.vx) * 0.4
          now.vy += (dy / passed - now.vy) * 0.4
          now.at = event.timeStamp
          hands.current.set(event.pointerId, to)
        }}
        onPointerUp={(event) => {
          if (!hands.current.has(event.pointerId)) return
          letGo(event)
          if (hands.current.size) return
          const { moved, vx, vy, at } = press.current
          if (moved < SLIP) open(engineRef.current?.pick(place(event)))
          else if (Number.isFinite(moved) && event.timeStamp - at < 80 && !still) engineRef.current?.drag(vx * THROW, vy * THROW)
        }}
        onPointerCancel={letGo}
        onLostPointerCapture={(event) => hands.current.has(event.pointerId) && letGo(event)}
        onPointerLeave={() => engineRef.current?.point(undefined)}
        onBlur={() => engineRef.current?.point(undefined)}
      />
      <p id="library-canvas-keys" className="visually-hidden">
        {t('library.canvas.keys')}
      </p>
      <LoadingRegion className="library-canvas__wait" loading={!filled} fallback={<Opening label={t('library.canvas.opening')} />} />
      {/* The large view grows out of this picture and goes back into it. The canvas draws the poster itself. */}
      <img ref={front} hidden className="library-canvas__front" data-poster={inFront?.key} src={inFront?.tile} alt="" draggable={false} />
      <div ref={label} hidden className="library-canvas__label" aria-live="polite">
        {pointed ? (
          <span>
            {posterTitle(pointed, locale)}
            <small>{locale === 'zh' ? pointed.set.zh : pointed.set.name}</small>
          </span>
        ) : null}
      </div>
    </>
  )
}

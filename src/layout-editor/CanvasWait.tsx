import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react'
import { Opening } from '../components/Opening'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useI18n } from '../i18n/context'
import { MOTION } from '../motion/tokens'
import type { Rect } from '../page/grid'

interface Said {
  /** The page is opening, not changing. */
  opening: boolean
  /** Pictures that are still to come. */
  left: number
  /** What is on its way, page px, each turned about its centre, and whether an older picture still stands there. */
  boxes: { rect: Rect; rotate: number; drawn: boolean }[]
}

interface CanvasWaitProps extends Said {
  waits: boolean
  page: { width: number; height: number }
  view: { zoom: number; x: number; y: number }
  /** The canvas's own size on screen. */
  size: { w: number; h: number }
  /** The page's colours: dots of the ground cover a picture, dots of the ink stand where there is none. */
  ground: string
  ink: string
}

/** From the middle of a dot to the next in its row, px on screen, whatever the zoom. */
const STEP = 11
/** A caption's line, and what it keeps from the page and from the canvas's edge. */
const LINE = 18
const GAP = 12

/** How large a dot is at a place of its box, 0 to 1: slow swells that cross, so the field never repeats to the eye. */
const swell = (u: number, v: number, seconds: number) =>
  (Math.sin(u * 7 + v * 4 - seconds * 2.1) + Math.sin(v * 9 - u * 3 - seconds * 1.5 + 1) + Math.sin(Math.hypot(u - 0.5, v - 0.4) * 12 - seconds * 2.6)) / 6 + 0.5

interface Moment {
  seconds: number
  /** How far the dots have come, and how far they have gone again, 0 to 1. */
  come: number
  gone: number
}

/** Draws the dots over a box, whose top left corner is the pen's origin; `from` and `to` bound what is in sight. */
function drawDots(pen: CanvasRenderingContext2D, w: number, h: number, drawn: boolean, from: { x: number; y: number }, to: { x: number; y: number }, { seconds, come, gone }: Moment) {
  const { at } = MOTION.wait.ease
  const span = Math.hypot(w, h)
  const row = STEP / 2
  pen.beginPath()
  for (let j = Math.floor(Math.max(0, from.y) / row); j * row < Math.min(h, to.y) + STEP; j++) {
    for (let i = Math.floor(Math.max(0, from.x) / STEP); i * STEP < Math.min(w, to.x) + STEP; i++) {
      const [x, y] = [i * STEP + (j % 2 ? STEP / 2 : 0), j * row]
      const [u, v] = [x / span, y / span]
      const size = swell(u, v, seconds)
      // They come and go from the top left corner on.
      const there = at(come * 1.5 - (u + v) * 0.35) * (1 - at(gone * 1.7 - (u + v) * 0.5))
      const r = STEP * (drawn ? 0.14 + 0.36 * size : 0.03 + 0.4 * size ** 1.6) * there
      if (r < 0.15) continue
      pen.moveTo(x + r, y)
      pen.arc(x, y, r, 0, Math.PI * 2)
    }
  }
  pen.fill()
}

/**
 * Says that the canvas is still drawing, and over what: the picture breaks up into the dots of a print, and the new
 * one comes up between them. A short wait is never shown, so that a slider being dragged does not make it flicker.
 */
export function CanvasWait({ waits, page, view, size, ground, ink, opening, left, boxes }: CanvasWaitProps) {
  const { t } = useI18n()
  const still = useMediaQuery('(prefers-reduced-motion: reduce)')
  const canvas = useRef<HTMLCanvasElement>(null)
  const [shown, setShown] = useState(false)
  // The dots go once the wait is over, and until then say what they said.
  const now: Said = { opening, left, boxes }
  const [said, setSaid] = useState(now)
  if (waits && JSON.stringify(said) !== JSON.stringify(now)) setSaid(now)
  const says = waits ? now : said
  const moment = useRef<Moment>({ seconds: 0, come: 0, gone: 0 })

  useEffect(() => {
    if (!waits) return
    const timer = window.setTimeout(() => setShown(true), MOTION.wait.after * 1000)
    return () => window.clearTimeout(timer)
  }, [waits])

  const draw = useEffectEvent((passed: number) => {
    const { come, gone, back } = MOTION.wait
    const at = moment.current
    if (still) Object.assign(at, { come: 1, gone: waits ? 0 : 1 })
    else {
      at.seconds += passed
      if (waits) {
        at.come = Math.min(1, at.come + passed / come)
        at.gone = Math.max(0, at.gone - passed / back)
      } else at.gone = Math.min(1, at.gone + passed / gone)
    }
    if (at.gone === 1) return setShown(false)
    const node = canvas.current
    const pen = node?.getContext('2d')
    if (!node || !pen) return
    const scale = Math.min(2, window.devicePixelRatio || 1)
    const [w, h] = [Math.round(size.w * scale), Math.round(size.h * scale)]
    if (node.width !== w) node.width = w
    if (node.height !== h) node.height = h
    pen.setTransform(scale, 0, 0, scale, 0, 0)
    pen.clearRect(0, 0, size.w, size.h)
    const { zoom } = view
    const [x0, y0] = [Math.max(0, -view.x * zoom), Math.max(0, -view.y * zoom)]
    const [x1, y1] = [Math.min(size.w, (page.width - view.x) * zoom), Math.min(size.h, (page.height - view.y) * zoom)]
    if (x1 <= x0 || y1 <= y0) return
    pen.save()
    pen.beginPath()
    pen.rect(x0, y0, x1 - x0, y1 - y0)
    pen.clip()
    const whole = { rect: { x: 0, y: 0, w: page.width, h: page.height }, rotate: 0, drawn: !says.opening }
    for (const { rect, rotate, drawn } of says.boxes.length ? says.boxes : [whole]) {
      pen.save()
      const [bw, bh] = [rect.w * zoom, rect.h * zoom]
      pen.translate((rect.x - view.x) * zoom + bw / 2, (rect.y - view.y) * zoom + bh / 2)
      pen.rotate((rotate * Math.PI) / 180)
      pen.translate(-bw / 2, -bh / 2)
      // What is in sight, as the box sees it.
      const into = pen.getTransform().inverse()
      const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => into.transformPoint({ x: x * scale, y: y * scale }))
      const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)]
      pen.beginPath()
      pen.rect(0, 0, bw, bh)
      pen.clip()
      pen.fillStyle = drawn ? ground : ink
      drawDots(pen, bw, bh, drawn, { x: Math.min(...xs), y: Math.min(...ys) }, { x: Math.max(...xs), y: Math.max(...ys) }, at)
      pen.restore()
    }
    pen.restore()
  })

  useEffect(() => {
    if (!shown) return
    moment.current = { seconds: 0, come: 0, gone: 0 }
    let last = performance.now()
    let frame = 0
    const run = () => {
      const time = performance.now()
      // A frame that took long does not make the dots jump.
      draw(Math.min(0.1, (time - last) / 1000))
      last = time
      frame = requestAnimationFrame(run)
    }
    run()
    return () => cancelAnimationFrame(frame)
  }, [shown])

  if (!shown) return null
  // Under the page's corner, or on the page where there is no room below it.
  const foot = (page.height - view.y) * view.zoom + GAP
  const over = foot + LINE + GAP / 2 > size.h
  const at = { '--at-x': `${Math.max(GAP, -view.x * view.zoom)}px`, '--at-y': `${over ? size.h - LINE - GAP * 2 : foot}px` }
  return (
    <div className="canvas-wait" data-loading={waits || undefined}>
      <canvas ref={canvas} className="canvas-wait__dots" aria-hidden />
      {/* eslint-disable-next-line atom63/no-inline-style -- where the page's corner is on screen, as custom properties */}
      <div className="canvas-wait__label" data-over={over || undefined} style={at as CSSProperties}>
        <Opening label={says.opening ? undefined : t('page.rendering')} note={says.left > 1 ? t('page.waiting.left', { count: says.left }) : undefined} />
      </div>
    </div>
  )
}

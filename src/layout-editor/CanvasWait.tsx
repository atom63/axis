import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react'
import { Opening } from '../components/Opening'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useI18n } from '../i18n/context'
import { MOTION } from '../motion/tokens'
import type { Rect } from '../page/grid'

/** A place on the page that is still to be drawn. */
interface Box {
  id: string
  /** Page px, turned about its centre. */
  rect: Rect
  rotate: number
  /** An older picture still stands there. */
  drawn: boolean
}

interface CanvasWaitProps {
  waits: boolean
  /** The page plays or a hand is on it: the dots get out of the way. */
  hurried: boolean
  /** The page is opening, not changing. */
  opening: boolean
  /** The layout engine is at work on the page. */
  arranging: boolean
  /** Nothing stands on the page yet, not even a picture of it. */
  blank: boolean
  /** Pictures that are still to come. */
  left: number
  /** What is on its way; none = the whole page. */
  boxes: Box[]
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

/** A box under its dots: how far they have come, and how far they have gone again, 0 to 1. */
interface Covered extends Box {
  come: number
  gone: number
}

interface Point {
  x: number
  y: number
}

/** Dots of one colour in this many sizes, side by side: a picture is stamped much faster than a circle is drawn. */
const SIZES = 48
const CELL = 16
const LARGEST = STEP * 0.52
function dotSheet(color: string, scale: number) {
  const sheet = document.createElement('canvas')
  sheet.width = CELL * SIZES * scale
  sheet.height = CELL * scale
  const pen = sheet.getContext('2d')!
  pen.scale(scale, scale)
  pen.fillStyle = color
  for (let n = 0; n < SIZES; n++) {
    pen.beginPath()
    pen.arc(CELL * (n + 0.5), CELL / 2, ((n + 1) / SIZES) * LARGEST, 0, Math.PI * 2)
    pen.fill()
  }
  return sheet
}

/** Draws the dots over a box, whose top left corner is the pen's origin; `from` and `to` bound what is in sight. */
function drawDots(pen: CanvasRenderingContext2D, sheet: HTMLCanvasElement, w: number, h: number, from: Point, to: Point, seconds: number, { drawn, come, gone }: Covered) {
  const { at } = MOTION.wait.ease
  const span = Math.hypot(w, h)
  const row = STEP / 2
  const cell = sheet.height
  for (let j = Math.floor(Math.max(0, from.y) / row); j * row < Math.min(h, to.y) + STEP; j++) {
    for (let i = Math.floor(Math.max(0, from.x) / STEP); i * STEP < Math.min(w, to.x) + STEP; i++) {
      const [x, y] = [i * STEP + (j % 2 ? STEP / 2 : 0), j * row]
      const [u, v] = [x / span, y / span]
      const size = swell(u, v, seconds)
      // They come and go from the top left corner on.
      const there = at(come * 1.5 - (u + v) * 0.35) * (1 - at(gone * 1.7 - (u + v) * 0.5))
      const r = STEP * (drawn ? 0.14 + 0.36 * size : 0.03 + 0.4 * size ** 1.6) * there
      const n = Math.min(SIZES, Math.round((r / LARGEST) * SIZES))
      if (n > 0) pen.drawImage(sheet, (n - 1) * cell, 0, cell, cell, x - CELL / 2, y - CELL / 2, CELL, CELL)
    }
  }
}

/**
 * Says that the canvas is still drawing, and over what: the picture breaks up into the dots of a print, and the new
 * one comes up between them. A short wait is never shown, so that a slider being dragged does not make it flicker.
 */
export function CanvasWait({ waits, hurried, page, view, size, ground, ink, opening, arranging, blank, left, boxes }: CanvasWaitProps) {
  const { t } = useI18n()
  const still = useMediaQuery('(prefers-reduced-motion: reduce)')
  const canvas = useRef<HTMLCanvasElement>(null)
  const [shown, setShown] = useState(false)
  const covered = useRef(new Map<string, Covered>())
  const seconds = useRef(0)
  /** When the dots were last drawn, and what of: dots that stand still are drawn once. */
  const drawnAt = useRef(0)
  const drawnOf = useRef('')
  const sheets = useRef(new Map<string, HTMLCanvasElement>())

  useEffect(() => {
    if (!waits) return
    const timer = window.setTimeout(() => setShown(true), MOTION.wait.after * 1000)
    return () => window.clearTimeout(timer)
  }, [waits])

  /** Each box comes under its dots, and out of them, by itself. */
  const move = useEffectEvent((passed: number) => {
    const all = covered.current
    if (waits) {
      // A page that opens, or whose effects alone are drawn anew, waits as a whole. One whose pictures are there and
      // whose effects are not goes on waiting where it did.
      const whole = { id: 'page', rect: { x: 0, y: 0, w: page.width, h: page.height }, rotate: 0, drawn: !blank }
      for (const box of boxes.length ? boxes : opening || !all.size ? [whole] : []) all.set(box.id, { come: 0, gone: 0, ...all.get(box.id), ...box })
    }
    const { come, gone, back } = MOTION.wait
    for (const [id, box] of all) {
      const waited = waits && (boxes.length ? boxes.some((other) => other.id === id) : !opening || id === 'page')
      if (still) Object.assign(box, { come: 1, gone: waited ? 0 : 1 })
      else if (waited) {
        box.come = Math.min(1, box.come + passed / come)
        box.gone = Math.max(0, box.gone - passed / back)
      } else box.gone = Math.min(1, box.gone + passed / (hurried ? back : gone))
      if (box.gone === 1) all.delete(id)
    }
    return all.size > 0 || waits
  })

  const draw = useEffectEvent((time: number, passed: number) => {
    if (!move(passed)) return setShown(false)
    const all = [...covered.current.values()]
    if (still) {
      const what = JSON.stringify([all, view, size, ground, ink, window.devicePixelRatio])
      if (what === drawnOf.current) return
      drawnOf.current = what
    } else {
      seconds.current += passed
      // The swell is slow: only dots that come or go need every frame.
      if (all.every((box) => box.come === 1 && box.gone === 0) && time - drawnAt.current < 30) return
      drawnAt.current = time
    }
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
    for (const box of all) {
      const { rect, rotate, drawn } = box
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
      const color = drawn ? ground : ink
      const key = `${color} ${scale}`
      const sheet = sheets.current.get(key) ?? dotSheet(color, scale)
      // Colours tried out one after the other are not all kept.
      if (sheets.current.size > 8) sheets.current.clear()
      sheets.current.set(key, sheet)
      drawDots(pen, sheet, bw, bh, { x: Math.min(...xs), y: Math.min(...ys) }, { x: Math.max(...xs), y: Math.max(...ys) }, seconds.current, box)
      pen.restore()
    }
    pen.restore()
  })

  useEffect(() => {
    if (!shown) return
    seconds.current = 0
    drawnAt.current = 0
    drawnOf.current = ''
    covered.current.clear()
    let last = performance.now()
    let frame = 0
    const run = () => {
      const time = performance.now()
      // A frame that took long does not make the dots jump.
      draw(time, Math.min(0.1, (time - last) / 1000))
      last = time
      frame = requestAnimationFrame(run)
    }
    run()
    return () => cancelAnimationFrame(frame)
  }, [shown])

  // The engine holds the page up, timers too: that it is at work has to be said before it begins.
  if (!shown && !(waits && arranging)) return null
  // Under the page's corner, or on the page where there is no room below it.
  const foot = (page.height - view.y) * view.zoom + GAP
  const over = foot + LINE + GAP / 2 > size.h
  const at = { '--at-x': `${Math.max(GAP, -view.x * view.zoom)}px`, '--at-y': `${over ? size.h - LINE - GAP * 2 : foot}px` }
  return (
    <div className="canvas-wait" data-loading={waits || undefined} data-arranging={arranging || undefined}>
      <canvas ref={canvas} className="canvas-wait__dots" aria-hidden />
      {waits ? (
        // eslint-disable-next-line atom63/no-inline-style -- where the page's corner is on screen, as custom properties
        <div className="canvas-wait__label" data-over={over || undefined} style={at as CSSProperties}>
          <Opening label={opening ? undefined : t(arranging ? 'page.generate.busy' : 'page.rendering')} note={left > 1 ? t('page.waiting.left', { count: left }) : undefined} />
        </div>
      ) : null}
    </div>
  )
}

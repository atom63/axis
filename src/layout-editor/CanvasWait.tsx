import { Spinner } from '@atom63/ui-react'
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
  /** The page plays or a hand is on it: the cover gets out of the way. */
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
}

/** The editor's own dots: from one to the next, and across, px on screen, whatever the zoom. */
const STEP = 12
const DOT = 2
/** How much of an older picture the cover takes away. */
const COVER = 0.92
/** The caption's box, about, without and with how many are left, and what it keeps from the edges. */
const CAPTION = { w: 136, counting: 216, h: 36 }
const GAP = 12

/** A box under its cover: how far that has come, and how far it has gone again, 0 to 1. */
interface Covered extends Box {
  come: number
  gone: number
}

/** How bright a dot is, 0 to 1: a band of light that goes over the canvas from the top left. */
const light = (x: number, y: number, seconds: number) => {
  const at = ((x + y * 0.6) / 420 - seconds / MOTION.wait.sweep) % 1
  return 0.22 + 0.78 * Math.max(0, 1 - Math.abs((at < 0 ? at + 1 : at) - 0.5) * 4) ** 2
}

/**
 * Says that the canvas is still drawing, and over what: the editor's own surface lies there, in the editor's colours,
 * with its grid of dots, upright and all of one size, and a caption. None of it follows the page, its palette or its
 * turn, so that it is never taken for a picture a tool has made. A short wait is never shown, so that a slider being
 * dragged does not make it flicker.
 */
export function CanvasWait({ waits, hurried, page, view, size, opening, arranging, blank, left, boxes }: CanvasWaitProps) {
  const { t } = useI18n()
  const still = useMediaQuery('(prefers-reduced-motion: reduce)')
  const canvas = useRef<HTMLCanvasElement>(null)
  const [shown, setShown] = useState(false)
  const covered = useRef(new Map<string, Covered>())
  const seconds = useRef(0)
  /** When the cover was last drawn, and what of: one that stands still is drawn once. */
  const drawnAt = useRef(0)
  const drawnOf = useRef('')

  useEffect(() => {
    if (!waits) return
    const timer = window.setTimeout(() => setShown(true), MOTION.wait.after * 1000)
    return () => window.clearTimeout(timer)
  }, [waits])

  /** Each box comes under its cover, and out of it, by itself. */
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
    const node = canvas.current
    if (!node) return
    // The editor's colours, which follow its theme: its surface is the border's colour here, its dots the text's.
    const { color, borderTopColor: surface } = getComputedStyle(node)
    if (still) {
      const what = JSON.stringify([all, view, size, color, surface, window.devicePixelRatio])
      if (what === drawnOf.current) return
      drawnOf.current = what
    } else {
      seconds.current += passed
      // The light is slow: only a cover that comes or goes needs every frame.
      if (all.every((box) => box.come === 1 && box.gone === 0) && time - drawnAt.current < 30) return
      drawnAt.current = time
    }
    const pen = node.getContext('2d')
    if (!pen) return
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
      const { rect, rotate, drawn, come, gone } = box
      const { at } = MOTION.wait.ease
      const there = at(come) * (1 - at(gone))
      const [w, h] = [rect.w * zoom, rect.h * zoom]
      const [cx, cy] = [(rect.x - view.x) * zoom + w / 2, (rect.y - view.y) * zoom + h / 2]
      pen.save()
      pen.translate(cx, cy)
      pen.rotate((rotate * Math.PI) / 180)
      pen.beginPath()
      pen.rect(-w / 2, -h / 2, w, h)
      pen.clip()
      // Upright again: the dots are the editor's, whichever way the picture is turned.
      pen.rotate((-rotate * Math.PI) / 180)
      pen.translate(-cx, -cy)
      const reach = rotate ? Math.hypot(w, h) / 2 : 0
      const [left, top] = [Math.max(x0, cx - (reach || w / 2)), Math.max(y0, cy - (reach || h / 2))]
      const [right, bottom] = [Math.min(x1, cx + (reach || w / 2)), Math.min(y1, cy + (reach || h / 2))]
      pen.globalAlpha = there * (drawn ? COVER : 1)
      pen.fillStyle = surface
      pen.fillRect(left, top, right - left, bottom - top)
      pen.fillStyle = color
      // The dots go first: on the new picture alone they would look like part of it.
      for (let y = Math.ceil(top / STEP) * STEP; gone === 0 && y < bottom; y += STEP) {
        for (let x = Math.ceil(left / STEP) * STEP; x < right; x += STEP) {
          pen.globalAlpha = there * (still ? 0.4 : light(x, y, seconds.current))
          pen.fillRect(x - DOT / 2, y - DOT / 2, DOT, DOT)
        }
      }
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
      // A frame that took long does not make the light jump.
      draw(time, Math.min(0.1, (time - last) / 1000))
      last = time
      frame = requestAnimationFrame(run)
    }
    run()
    return () => cancelAnimationFrame(frame)
  }, [shown])

  // The engine holds the page up, timers too: that it is at work has to be said before it begins.
  if (!shown && !(waits && arranging)) return null
  // In the middle of what most is in sight of; under the page's corner where that is too small.
  const sights = (boxes.length ? boxes.map(({ rect }) => rect) : [{ x: 0, y: 0, w: page.width, h: page.height }]).map(({ x, y, w, h }) => {
    const [x0, y0] = [Math.max(0, (Math.max(0, x) - view.x) * view.zoom), Math.max(0, (Math.max(0, y) - view.y) * view.zoom)]
    const [x1, y1] = [Math.min(size.w, (Math.min(page.width, x + w) - view.x) * view.zoom), Math.min(size.h, (Math.min(page.height, y + h) - view.y) * view.zoom)]
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) }
  })
  const sight = sights.reduce((one, other) => (other.w * other.h > one.w * one.h ? other : one))
  const wide = left > 1 ? CAPTION.counting : CAPTION.w
  const roomy = sight.w > wide + GAP * 2 && sight.h > CAPTION.h + GAP * 2
  const within = (at: number, most: number) => Math.max(GAP, Math.min(at, most - GAP))
  const at = roomy ? { '--at-x': `${sight.x}px`, '--at-y': `${sight.y}px` } : { '--at-x': `${within(-view.x * view.zoom, size.w - wide)}px`, '--at-y': `${within((page.height - view.y) * view.zoom + GAP, size.h - CAPTION.h)}px` }
  return (
    <div className="canvas-wait" data-loading={waits || undefined} data-arranging={arranging || undefined}>
      <canvas ref={canvas} className="canvas-wait__dots" aria-hidden />
      {waits ? (
        // eslint-disable-next-line atom63/no-inline-style -- where what waits is on screen, as custom properties
        <div className="canvas-wait__label" data-middle={roomy || undefined} style={at as CSSProperties}>
          <Spinner aria-hidden />
          <Opening label={opening ? undefined : t(arranging ? 'page.generate.busy' : 'page.rendering')} note={left > 1 ? t('page.waiting.left', { count: left }) : undefined} />
        </div>
      ) : null}
    </div>
  )
}

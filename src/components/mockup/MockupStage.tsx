import { useEffect, useEffectEvent, useImperativeHandle, useRef, type KeyboardEvent, type PointerEvent, type Ref } from 'react'
import { useI18n } from '../../i18n/context'
import { nextPaint } from '../../lib/nextPaint'
import type { Choices, MockupKind } from '../../mockup/kind'
import { linear, MockupRenderer } from '../../mockup/renderer'
import { makeScene, STRAIGHT, turnedBy, type LightId, type Turned } from '../../mockup/scene'
import type { Prints } from '../../mockup/useSides'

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

export interface MockupCamera {
  /** The mockup as it stands, traced at this size. Rejects when `signal` stops it. */
  picture: (width: number, height: number, onProgress: (share: number) => void, signal: AbortSignal) => Promise<Blob>
  /** The view as it was before a hand turned it. */
  straighten: () => void
}

interface MockupStageProps {
  ref: Ref<MockupCamera>
  /** One stage is of one kind; another kind is another stage. */
  kind: MockupKind
  /** What is printed on it; without it the stage is empty. */
  prints?: Prints
  choices: Choices
  /** Of its parts, for a kind that has some. */
  colors: readonly [string, string, string]
  /** `#rrggbb` */
  ground: string
  light: LightId
  view: string
  /** Where its slider stands. */
  amount: number
  spinning: boolean
  label: string
  /** A hand has turned it away from where the view starts, or it is back there. */
  onTurned: (turned: boolean) => void
  /** This browser cannot draw it. */
  onFail: () => void
  /** The graphics card was taken away and is back: the stage has to be made again. */
  onLost: () => void
}

/** The mockup on its ground, and the hand on it: drag turns it, scroll and pinch come closer, arrow keys do both. */
export function MockupStage({ ref, kind, prints, choices, colors, ground, light, view, amount, spinning, label, onTurned, onFail, onLost }: MockupStageProps) {
  const { t } = useI18n()
  const canvas = useRef<HTMLCanvasElement>(null)
  const made = useRef<MockupRenderer>(undefined)
  const turned = useRef<Turned>(STRAIGHT)
  const spin = useRef(0)
  const moving = useRef(0)
  const exporting = useRef(false)
  const hands = useRef(new Map<number, { x: number; y: number }>())
  /** What the renderer there is now holds. */
  const printed = useRef<Prints>({})

  const fail = useEffectEvent(onFail)
  const remake = useEffectEvent(onLost)
  const straight = useEffectEvent(() => onTurned(false))
  const cover = prints?.[kind.sides[0].id]
  const shape = cover ? cover.width / cover.height : 1
  const sceneAt = (aspect: number) => makeScene(kind, { view, choices, amount, spin: spin.current, shape }, { light, ground: linear(ground), aspect, turned: turned.current })
  const scene = useEffectEvent(sceneAt)
  const wheeled = useEffectEvent((zoom: number) => move({ zoom }))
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
    let renderer: MockupRenderer
    try {
      renderer = new MockupRenderer(element, kind)
    } catch {
      // One that is lost for now is no fault of the browser's: it is made again once it is back.
      if (!element.getContext('webgl2')?.isContextLost()) fail()
      return unlisten
    }
    made.current = renderer
    // A new one holds no print yet.
    printed.current = {}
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
      // A turning mockup shows other grain in each frame.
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
  }, [kind])

  /** What a hand did, added to where it stands. */
  function move(by: Partial<Turned>) {
    if (exporting.current) return
    turned.current = turnedBy(kind.views[view], turned.current, by)
    stir()
    onTurned(true)
  }
  const closer = (zoom: number) => move({ zoom })
  const turn = (az: number, el: number) => move({ az, el })

  // The print first, as the first frame needs all of it.
  const waiting = useRef<Prints>(undefined)
  function print(next: Prints) {
    for (const [side, picture] of Object.entries(next)) if (printed.current[side] !== picture) made.current?.print(side, picture)
    printed.current = next
  }
  const put = useEffectEvent(print)
  useEffect(() => {
    if (!prints || !made.current) return
    // A picture being saved keeps the prints it began with.
    if (exporting.current) waiting.current = prints
    else put(prints)
  }, [prints])
  const [first, second, third] = colors
  const { plate } = kind
  const plated = plate ? kind.choices.find(({ id }) => id === plate.choice)!.values.indexOf(choices[plate.choice]) : -1
  useEffect(() => {
    if (plated >= 0) made.current?.plate({ kind: plated, colors: [first, second, third] })
  }, [plated, first, second, third])
  useEffect(() => {
    turned.current = STRAIGHT
    straight()
  }, [view])
  useEffect(() => made.current?.reset(), [view, light, ground, spinning, choices])
  const opened = useRef(amount)
  useEffect(() => {
    if (opened.current === amount) return
    opened.current = amount
    stir()
  }, [amount])

  useImperativeHandle(ref, () => ({
    straighten() {
      turned.current = STRAIGHT
      made.current?.reset()
      onTurned(false)
    },
    async picture(width, height, onProgress, signal) {
      const renderer = made.current
      if (!renderer) throw new Error('The mockup is not there')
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
          if (made.current !== renderer) throw new DOMException('The mockup is gone', 'AbortError')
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
          if (next) print(next)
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
        className="mockup-stage"
        tabIndex={0}
        role="application"
        aria-label={label}
        aria-describedby="mockup-keys"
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
      <p id="mockup-keys" className="visually-hidden">
        {t('mockup.keys')}
      </p>
    </>
  )
}

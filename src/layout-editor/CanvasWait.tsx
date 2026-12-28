import { LoadingRegion } from '@atom63/ui-react'
import { useState, type CSSProperties } from 'react'
import { Opening } from '../components/Opening'
import { useI18n } from '../i18n/context'
import type { Rect } from '../page/grid'

interface Said {
  /** The page is opening, not changing. */
  opening: boolean
  /** There is nothing on the canvas to look at yet. */
  blank: boolean
  /** Pictures that are still to come. */
  left: number
  /** What is on its way, page px, each turned about its centre; none = the whole page. */
  boxes: { rect: Rect; rotate: number }[]
}

interface CanvasWaitProps extends Said {
  waits: boolean
  page: { width: number; height: number }
  view: { zoom: number; x: number; y: number }
}

/**
 * Says that the canvas is still drawing, and over what. A short wait is never shown, and one that shows stays long
 * enough to read, so that a slider being dragged does not make it flicker.
 */
export function CanvasWait({ waits, page, view, opening, blank, left, boxes }: CanvasWaitProps) {
  const { t } = useI18n()
  const now: Said = { opening, blank, left, boxes }
  // It goes a moment after the wait is over, and until then says what it said.
  const [said, setSaid] = useState(now)
  if (waits && JSON.stringify(said) !== JSON.stringify(now)) setSaid(now)
  const shown = waits ? now : said
  const whole = { rect: { x: 0, y: 0, w: page.width, h: page.height }, rotate: 0 }
  const px = (value: number) => `${value * view.zoom}px`
  return (
    <LoadingRegion
      className="canvas-wait"
      loading={waits}
      fallback={
        <>
          {/* eslint-disable-next-line atom63/no-inline-style -- where the page is on screen, as custom properties */}
          <div className="canvas-wait__page" data-blank={shown.blank || undefined} style={{ '--box-x': px(-view.x), '--box-y': px(-view.y), '--box-w': px(page.width), '--box-h': px(page.height) } as CSSProperties} aria-hidden>
            {(shown.boxes.length ? shown.boxes : [whole]).map(({ rect, rotate }, index) => (
              // eslint-disable-next-line atom63/no-inline-style -- where the element is on the page, as custom properties
              <span key={index} className="canvas-wait__box" style={{ '--box-x': px(rect.x), '--box-y': px(rect.y), '--box-w': px(rect.w), '--box-h': px(rect.h), '--box-turn': `${rotate}deg` } as CSSProperties} />
            ))}
          </div>
          <Opening label={shown.opening ? undefined : t('page.rendering')} note={shown.left > 1 ? t('page.waiting.left', { count: shown.left }) : undefined} />
        </>
      }
    />
  )
}

import { Button } from '@atom63/ui-react'
import { ArrowUp } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useI18n } from '../../i18n/context'

/** Screens from the top at which the button comes: before that a flick of the thumb is as quick. */
const FAR = 2

/** For the `overlay` of a phone's AppView: brings its screen back to the top once it is far from it. */
export function BackToTop() {
  const { t } = useI18n()
  const still = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [far, setFar] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const screenOf = () => root.current?.closest('[data-slot="app-view"]')?.querySelector<HTMLElement>('[data-slot="app-view-main"]')

  useEffect(() => {
    const screen = screenOf()
    if (!screen) return
    const look = () => setFar(screen.scrollTop > screen.clientHeight * FAR)
    look()
    screen.addEventListener('scroll', look, { passive: true })
    return () => screen.removeEventListener('scroll', look)
  }, [])

  function rise() {
    const screen = screenOf()
    if (!screen) return
    // The button is about to go: the screen takes the focus.
    screen.focus({ preventScroll: true })
    // From far down only the last stretch is travelled, so the way back is as short from anywhere.
    if (!still) screen.scrollTop = Math.min(screen.scrollTop, screen.clientHeight * FAR)
    screen.scrollTo({ top: 0, behavior: still ? 'instant' : 'smooth' })
  }

  return (
    <div ref={root} className="back-to-top" data-far={far || undefined}>
      <Button variant="raised" shape="round" size="icon" aria-label={t('nav.toTop')} onClick={rise}>
        <ArrowUp aria-hidden />
      </Button>
    </div>
  )
}

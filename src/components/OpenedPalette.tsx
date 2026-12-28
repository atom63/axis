import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from 'react'
import { whenIdle } from '../lib/whenIdle'

const load = () => import('./CommandPalette')
type PaletteComponent = Awaited<ReturnType<typeof load>>['CommandPalette']
// Where its file cannot be had, the page someone works on stays as it is.
const None: PaletteComponent = () => null as never
const Palette = lazy(async () => ({ default: await load().then(({ CommandPalette }) => CommandPalette, () => None) }))

/**
 * The command palette and the keys that open it (⌘K or Ctrl+K anywhere, or / when no field has focus), with its code
 * left out of the page until it is first opened or the page has nothing else to do.
 */
export function OpenedPalette(props: ComponentProps<typeof Palette>) {
  const [opened, setOpened] = useState(props.open)
  if (props.open && !opened) setOpened(true)
  const openRef = useRef(props.open)
  const changeRef = useRef(props.onOpenChange)
  useLayoutEffect(() => {
    openRef.current = props.open
    changeRef.current = props.onOpenChange
  })
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const typing = event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')
      const commandK = (event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'k'
      const slash = event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !typing
      if (!commandK && !slash) return
      event.preventDefault()
      changeRef.current(commandK ? !openRef.current : true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
  useEffect(() => whenIdle(() => void load().catch(() => undefined)), [])
  return opened ? <Suspense><Palette {...props} /></Suspense> : null
}

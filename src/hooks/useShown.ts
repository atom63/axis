import { useEffect, useRef } from 'react'

/** Whether the component is still on the page, for work that ends later: what it brings must not act on a page someone has left. */
export function useShown() {
  const shown = useRef(false)
  useEffect(() => {
    shown.current = true
    return () => {
      shown.current = false
    }
  }, [])
  return shown
}

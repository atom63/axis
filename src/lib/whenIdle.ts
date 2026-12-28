/** How long the pictures in view have the line to themselves after the page has loaded, in ms: they come after its load event. */
const HEAD_START = 2500

/** Runs something for later once the page has loaded and has nothing to do; gives back how to call it off. */
export function whenIdle(run: () => void): () => void {
  let cancel = () => {}
  const wait = () => {
    const timer = window.setTimeout(() => {
      // What someone waits for on the screen comes first.
      if (document.querySelector('.studio-opening')) return wait()
      // Safari has no idle callback.
      if (!window.requestIdleCallback) return run()
      const handle = window.requestIdleCallback(run)
      cancel = () => window.cancelIdleCallback(handle)
    }, HEAD_START)
    cancel = () => window.clearTimeout(timer)
  }
  if (document.readyState === 'complete') wait()
  else {
    window.addEventListener('load', wait, { once: true })
    cancel = () => window.removeEventListener('load', wait)
  }
  return () => cancel()
}

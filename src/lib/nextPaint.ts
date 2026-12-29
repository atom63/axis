/**
 * Resolves once the browser has painted what was just asked of it, so that work which holds the page up starts after
 * the sign that it is under way. A hidden page is never painted, so it does not wait for that.
 */
export const nextPaint = () =>
  new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, 100)
    requestAnimationFrame(() => {
      // A frame's callbacks run before it is painted, a task queued in them after.
      window.setTimeout(() => {
        window.clearTimeout(timer)
        resolve()
      })
    })
  })

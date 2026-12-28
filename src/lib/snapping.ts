const KEY = 'axis-studio:snapping-off'

/** Whether a drag keeps to the grid: on until it was turned off, on every page. */
export function readSnapping() {
  try {
    return window.localStorage.getItem(KEY) !== '1'
  } catch {
    return true
  }
}

export function rememberSnapping(on: boolean) {
  try {
    if (on) window.localStorage.removeItem(KEY)
    else window.localStorage.setItem(KEY, '1')
  } catch {
    // Private windows may refuse storage; a drag then snaps with every visit.
  }
}

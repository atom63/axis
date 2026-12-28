import { workspaceEnabled } from '../workspace/api'

/** Fetches the editor ahead, for when a page is opened from a list; with it comes the engine, which knows the pages that can be drawn. */
export function warmEditor() {
  // Opening the editor asks again, and says what is wrong.
  if (!workspaceEnabled) import('../pages/LayoutPage').catch(() => undefined)
}

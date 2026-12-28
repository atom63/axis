import { keptPage } from '../lib/keptPages'
import { keepsDrawings } from '../render/keptDrawings'
import { renderPool } from '../render/pool'
import { needsOf } from './needs'

/** Has the renderer fetch what the page in the address needs while the editor is still being set up; where drawings are kept, the page may need none of it. */
export function fetchPageAhead() {
  if (keepsDrawings()) return
  const id = new URLSearchParams(window.location.hash.split('?')[1]).get('page')
  const needs = id ? needsOf(keptPage(id)?.page) : undefined
  if (needs?.tools.length) renderPool().fetchAhead(needs)
}

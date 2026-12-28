import { useLayoutEffect } from 'react'
import { showOpeningPicture } from '../lib/openingPicture'
import { Opening } from './Opening'

/** An empty shell that says a page is on its way; one of the editor's shows its picture meanwhile. */
export function OpeningShell() {
  useLayoutEffect(showOpeningPicture, [])
  return (
    <div className="app-shell app-shell--opening">
      <Opening />
    </div>
  )
}

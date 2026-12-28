import { inject, pageview, track } from '@vercel/analytics'

/*
 * What the public site counts, with Vercel Web Analytics: visits to its places, posters opened for Remix and exports.
 * No cookies and nothing of a visitor's work: a place goes without the page or poster its address names, and an
 * event says only which library poster it was, or whether a still or a video. Any other copy of the studio counts nothing.
 */

const SITE = 'tools.atom63.io'
const counting = () => typeof location !== 'undefined' && location.hostname === SITE

let place: string | undefined

/** Counts a visit to a place of the site, once until another is opened. */
export function countVisit(path: string) {
  // An old link to a tool opens the editor, which is the place that counts.
  if (!counting() || path === place || path.startsWith('/tools/')) return
  if (place === undefined) inject({ disableAutoTrack: true, beforeSend: (event) => ({ ...event, url: event.url.split('#')[0] }) })
  place = path
  pageview({ route: path, path })
}

/** Counts a library poster opened as a page of one's own. */
export function countRemix(poster: string) {
  if (counting()) track('Remix', { poster })
}

/** Counts an export that was saved. */
export function countExport(kind: 'still' | 'video') {
  if (counting()) track('Export', { kind })
}

import { lazy, Suspense, type ComponentProps, type ComponentType } from 'react'
import { Opening } from '../components/Opening'
import { COMPACT_QUERY } from '../hooks/useCompact'
import { useI18n } from '../i18n/context'
import { loadPage } from '../lib/loadPage'
import { whenIdle } from '../lib/whenIdle'
import { renderPool } from '../render/pool'
import { fetchPageAhead } from './fetchAhead'

/*
 * The parts of the editor that not every visit needs. Each is a file of its own, so a page is on screen before they
 * are here; they are fetched once the editor has nothing to do, so opening one waits for nothing.
 */

function Failed() {
  const { t } = useI18n()
  return <p className="library-note" role="alert">{t('page.part.failed')}</p>
}

/** A part that cannot be had says so in its own place: the page being worked on stays. */
const orFailed = async <T extends ComponentType<never>>(load: () => Promise<T>) => ({ default: await load().catch(() => Failed as unknown as T) })

const compact = window.matchMedia(COMPACT_QUERY).matches
const LOADS = {
  agent: async () => (await import('./AgentPanel')).AgentPanel,
  board: async () => (await import('./AgentVersions')).VersionsBoard,
  flow: async () => (await import('./FlowView')).FlowView,
  phone: async () => (await import('./PhoneEditor')).PhoneEditor,
  generate: async () => (await import('./GeneratePanel')).GeneratePanel,
  timeline: async () => (await import('./PageTimeline')).PageTimeline,
}

// On a phone it is the whole screen, so it opens as a page does; in a window made narrow, work may be under way.
const Phone = lazy(() => (compact ? loadPage(LOADS.phone).then((part) => ({ default: part })) : orFailed(LOADS.phone)))
const Agent = lazy(() => orFailed(LOADS.agent))
const Board = lazy(() => orFailed(LOADS.board))
const Flow = lazy(() => orFailed(LOADS.flow))
const Generate = lazy(() => orFailed(LOADS.generate))
const Timeline = lazy(() => orFailed(LOADS.timeline))

export const PhoneEditor = (props: ComponentProps<typeof Phone>) => <Suspense fallback={<Opening />}><Phone {...props} /></Suspense>
export const AgentPanel = (props: ComponentProps<typeof Agent>) => <Suspense><Agent {...props} /></Suspense>
export const VersionsBoard = (props: ComponentProps<typeof Board>) => <Suspense><Board {...props} /></Suspense>
export const FlowView = (props: ComponentProps<typeof Flow>) => <Suspense fallback={<Opening />}><Flow {...props} /></Suspense>
export const GeneratePanel = (props: ComponentProps<typeof Generate>) => <Suspense><Generate {...props} /></Suspense>
export const PageTimeline = (props: ComponentProps<typeof Timeline>) => <Suspense><Timeline {...props} /></Suspense>

fetchPageAhead()
if (compact) void LOADS.phone().catch(() => undefined)
whenIdle(() => {
  // The renderer too, on a page with nothing to draw yet: it fetches the rest of the tools by itself. Not from a list, which only has the editor at hand.
  if (window.location.hash.startsWith('#/layout')) renderPool().fetchAhead({ tools: [], samples: [] })
  for (const load of [...Object.values(LOADS), () => import('./arrangeAlone'), () => import('opentype.js')]) void load().catch(() => undefined)
})

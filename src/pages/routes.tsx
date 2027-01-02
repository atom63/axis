import { Navigate, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { lazy, useState } from 'react'
import { readLastTool, rememberTool } from '../lib/lastTool'
import { useCompact } from '../hooks/useCompact'
import { loadPage } from '../lib/loadPage'
import { presetNow, retiredTool } from '../tools/retired'
import { workspaceEnabled } from '../workspace/api'
import type { LayoutSearch, LibraryCanvasSearch, LibrarySearch, MockupSearch, ObjectSearch, ToolSearch, WorkSearch } from '../lib/routes'

/* The route components: each reads its address and hands the page what it needs. */

const IndexPage = lazy(() => loadPage(() => import('./IndexPage')).then((module) => ({ default: module.IndexPage })))
const ToolAddressPage = lazy(() => loadPage(() => import('./ToolAddressPage')).then((module) => ({ default: module.ToolAddressPage })))
const LibraryPage = lazy(() => loadPage(() => import('./LibraryPage')).then((module) => ({ default: module.LibraryPage })))
const HomePage = lazy(() => loadPage(() => import('./HomePage')).then((module) => ({ default: module.HomePage })))
const LibraryCanvasPage = lazy(() => loadPage(() => import('./LibraryCanvasPage')).then((module) => ({ default: module.LibraryCanvasPage })))
const LayoutPage = lazy(() => loadPage(() => import('./LayoutPage')).then((module) => ({ default: module.LayoutPage })))
const MockupPage = lazy(() => loadPage(() => import('./MockupPage')).then((module) => ({ default: module.MockupPage })))
const ObjectPage = lazy(() => loadPage(() => import('./ObjectPage')).then((module) => ({ default: module.ObjectPage })))
// Only `npm run studio` has a workspace, and with it a page for each tool: the public build folds these away and never emits them.
// The flag is read inline (not through an import) so the bundler folds it and drops the dead branch.
const ToolPage = import.meta.env.AXIS_WORKSPACE ? lazy(() => loadPage(() => import('./ToolPage')).then((module) => ({ default: module.ToolPage }))) : () => null
const WorkspacePage = import.meta.env.AXIS_WORKSPACE ? lazy(() => loadPage(() => import('./WorkspacePage')).then((module) => ({ default: module.WorkspacePage }))) : () => null

const WorkFilePage = import.meta.env.AXIS_WORKSPACE ? lazy(() => loadPage(() => import('./WorkFilePage')).then((module) => ({ default: module.WorkFilePage }))) : () => null

/** The studio's own frame: a window of the site. A phone and the local workspace have theirs. */
const useFramed = () => !useCompact() && !workspaceEnabled

/** Home: the finished posters, at their own address so that a search or a poster stays on the page; the tools in the local workspace. */
export function IndexRoute() {
  const [lastToolId] = useState(workspaceEnabled ? readLastTool : undefined)
  const search = useSearch({ strict: false }) as LibrarySearch
  return workspaceEnabled ? <IndexPage key="mine" lastToolId={lastToolId} /> : <Navigate to="/library" search={search} replace />
}

/** `#/mine`: the pages kept in this browser. */
export function MineRoute() {
  const framed = useFramed()
  if (workspaceEnabled) return <Navigate to="/" replace />
  return framed ? <HomePage place="mine" /> : <IndexPage key="mine" />
}

/** `#/graphics`: the graphics a page can start from. */
export function GraphicsRoute() {
  return useFramed() ? <HomePage place="graphics" /> : <IndexPage key="graphics" place="graphics" />
}

/** `#/layout?page=<id>`: one of the pages kept in this browser, or a new one. */
export function LayoutRoute() {
  const { page, tool, preset, seed, sample, select } = useSearch({ strict: false }) as LayoutSearch
  return page ? <LayoutPage id={page} tool={tool} preset={preset} seed={seed} sample={sample} initialSelected={select ?? tool} /> : null
}

/** `#/mockup?page=<id>&as=<kind>`: a page kept in this browser as a mockup; without one, the pages to choose from. */
export function MockupRoute() {
  const { page, as, from } = useSearch({ strict: false }) as MockupSearch
  const framed = useFramed()
  if (page) return <MockupPage key={`${page} ${as}`} id={page} as={as} listed={from === 'list'} />
  if (workspaceEnabled) return <Navigate to="/" replace />
  return framed ? <HomePage place="mockup" as={as} /> : <IndexPage key="mockup" place="mockup" as={as} />
}

/** `#/object?kind=<id>`: a 3D object to turn, dress and save; without one, the objects to choose from. */
export function ObjectRoute() {
  const navigate = useNavigate()
  const { kind } = useSearch({ strict: false }) as ObjectSearch
  const framed = useFramed()
  if (kind) return <ObjectPage kind={kind} onKind={(next) => void navigate({ to: '/object', search: { kind: next }, replace: true })} />
  if (workspaceEnabled) return <Navigate to="/" replace />
  return framed ? <HomePage place="object" /> : <IndexPage key="object" place="object" />
}

/** `#/library`: the finished posters, maybe of one set or by words, `?poster=<set>/<poster>` with one of them large. */
export function LibraryRoute() {
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as LibrarySearch
  const framed = useFramed()
  const onSearch = (next: LibrarySearch, push?: boolean) => void navigate({ to: '/library', search: next, replace: !push })
  return framed ? <HomePage place="library" search={search} onSearch={onSearch} /> : <LibraryPage search={search} onSearch={onSearch} />
}

/** `#/library/canvas`: the same posters as one canvas to wander through. */
export function LibraryCanvasRoute() {
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as LibraryCanvasSearch
  return <LibraryCanvasPage search={search} onSearch={(next, push) => void navigate({ to: '/library/canvas', search: next, replace: !push })} />
}

/** A tool's own page, in the local workspace. */
export function ToolRoute({ toolId }: { toolId?: string }) {
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as ToolSearch
  /** The tool page reports its tool and seed: another tool is a new entry, a new seed is not. */
  function followTool(nextToolId: string, seed: number) {
    rememberTool(nextToolId)
    navigate({
      to: '/tools/$toolId',
      params: { toolId: nextToolId },
      search: seed !== 1 ? { seed } : {},
      replace: !toolId || nextToolId === toolId,
    })
  }
  return <ToolPage toolId={toolId ?? readLastTool()} initialSeed={search.seed} initialShare={search.v} initialPreset={search.preset} onLocationChange={followTool} onHome={() => navigate({ to: '/' })} />
}

/** `#/tools/<id>`: the tool named in the address; on the site, a page of the layout editor with its picture. */
export function ToolWithId() {
  const { toolId } = useParams({ from: '/tools/$toolId' })
  const search = useSearch({ strict: false }) as ToolSearch
  // A retired procedure's link opens the procedure that took it over, on the matching preset.
  const retired = retiredTool(toolId)
  if (retired) return <Navigate to="/tools/$toolId" params={{ toolId: retired.tool }} search={{ ...search, preset: presetNow(retired, search.preset) }} replace />
  return <ToolAddressPage toolId={toolId} {...search} own={workspaceEnabled ? <ToolRoute toolId={toolId} /> : undefined} />
}

/** Home of the local workspace: the folder's configurations. */
export function WorkspaceRoute() {
  return <WorkspacePage />
}

/** `#/work?path=<file>`: one configuration of the local workspace in the editor. */
export function WorkRoute() {
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as WorkSearch
  if (!search.path) return <WorkspacePage />
  return <WorkFilePage path={search.path} onHome={() => navigate({ to: '/' })} />
}

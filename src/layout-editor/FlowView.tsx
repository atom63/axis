import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, toast } from '@atom63/ui-react'
import { ChevronDown, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Hint } from '../components/Hint'
import { useI18n } from '../i18n/context'
import { draggingFiles } from '../lib/imageUpload'
import { nextPaint } from '../lib/nextPaint'
import { slowToast } from '../lib/slowToast'
import type { AxisPage, PageVersion } from '../page/types'
import { addVersion, allVersions, openVersion, removeVersion, withVersions } from '../page/versions'
import { tools } from '../tools'
import { getToolImageInfo, SAMPLE_IMAGES } from '../tools/image/store'
import { arrangeAgain, isAsArranged } from './arrangeAlone'
import { FlowPanel, type FlowChange, type FlowMode } from './FlowPanel'
import { mainGraphic, NEXT, nodeOf, photoOf, pictureAlone, readFlow, isHeld, reword, rewordInPlace, unfinished, versionName, withPhoto, wordFields, type Flow, type FlowNode, type Stage } from './flow'
import { placeNodes, WORDS_HEIGHT, type Placed } from './flowPlaces'
import { PageThumb } from './PageThumb'
import { photoKey } from './photo'
import type { Uploads } from './PhotoPicker'
import { stablePage } from './stablePage'
import type { LayoutEditor } from './useLayoutEditor'

/** Long side of a step's drawing and of a finished poster's, px: twice what they show at. */
const DRAWN = 480
const DRAWN_LARGE = 720
const ZOOM = { min: 0.15, max: 2, step: 1.25 }
/** Screen px round the flow when it is fitted, and what the options take of the canvas at the end side. */
const ROOM = 56
const PANEL = 352
/** A press that moves less than this, px, is a click. */
const STILL = 4

interface View {
  x: number
  y: number
  zoom: number
}

/** The step whose options are open: of one version, and whether a choice changes it or makes one version more. */
export interface FlowPick {
  stage: Stage
  version: number
  mode: FlowMode
}

interface FlowViewProps {
  editor: LayoutEditor
  uploads: Uploads
  /** The step that is open at the start: the one a chosen layer belongs to. */
  start?: Stage
  zoomSlot: HTMLElement | null
  /** To the canvas, with this version open. */
  onOpen: () => void
}

/** A page and its versions as steps, from the photo to the finished posters; versions that agree on a step share it. */
export function FlowView({ editor, uploads, start, zoomSlot, onOpen }: FlowViewProps) {
  const { t } = useI18n()
  const { root, edit } = editor
  const flow = useMemo(() => readFlow(root), [root])
  const places = useMemo(() => placeNodes(flow), [flow])
  const [picked, setPicked] = useState<FlowPick | undefined>(() => (start && nodeOf(flow, start, flow.at) ? { stage: start, version: flow.at, mode: 'swap' } : undefined))
  // A version that is gone, as after an undo, takes its options with it.
  const node = picked && nodeOf(flow, picked.stage, picked.version)
  /** A choice is being made: the versions it changes, none while it makes a new one. */
  const [changing, setChanging] = useState<number[]>()
  const busy = !!changing
  const latest = useRef(root)
  useEffect(() => {
    latest.current = root
  })

  const stage = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  /** Where a hand moved the view; without one it is fitted. */
  const [own, setOwn] = useState<View>()
  const fitted = useMemo((): View => {
    const w = size.w - (node ? PANEL : 0)
    const zoom = Math.max(ZOOM.min, Math.min(1, (w - 2 * ROOM) / places.width, (size.h - 2 * ROOM) / places.height))
    return { zoom, x: (w - places.width * zoom) / 2, y: (size.h - places.height * zoom) / 2 }
  }, [size, node, places])
  const view = own ?? fitted
  const about = (from: View, by: number, x: number, y: number): View => {
    const zoom = Math.min(ZOOM.max, Math.max(ZOOM.min, from.zoom * by))
    return { zoom, x: x - ((x - from.x) * zoom) / from.zoom, y: y - ((y - from.y) * zoom) / from.zoom }
  }
  const zoomBy = (by: number) => setOwn(about(view, by, size.w / 2, size.h / 2))
  const seen = useRef(view)
  useEffect(() => {
    seen.current = view
  })
  useEffect(() => {
    const element = stage.current!
    const observer = new ResizeObserver(() => setSize({ w: element.clientWidth, h: element.clientHeight }))
    observer.observe(element)
    // Not passive: the wheel moves the flow and not the page.
    const onWheel = (event: WheelEvent) => {
      if ((event.target as Element).closest('.flow-panel')) return
      event.preventDefault()
      const box = element.getBoundingClientRect()
      const now = seen.current
      seen.current = event.ctrlKey || event.metaKey ? about(now, Math.exp(-event.deltaY / 200), event.clientX - box.left, event.clientY - box.top) : { ...now, x: now.x - event.deltaX, y: now.y - event.deltaY }
      setOwn(seen.current)
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      observer.disconnect()
      element.removeEventListener('wheel', onWheel)
    }
  }, [])

  const pan = useRef<{ x: number; y: number; from: View; moved: boolean }>(undefined)
  /** A wire on its way out of a node, to where the hand is, in the flow's own px. */
  const [pulled, setPulled] = useState<{ from: string; x: number; y: number }>()

  const versionIn = ({ versions }: FlowNode) => (versions.includes(flow.at) ? flow.at : versions[0])
  const pick = (chosen: FlowNode) => setPicked({ stage: chosen.stage, version: versionIn(chosen), mode: 'swap' })
  const branch = (from: FlowNode) => setPicked({ stage: NEXT[from.stage], version: versionIn(from), mode: 'branch' })

  function open(version: number) {
    edit((now) => openVersion(now, version))
    onOpen()
  }

  /** The version after a choice, or why it stays as it is. */
  async function changed(version: PageVersion, choice: FlowChange): Promise<PageVersion | string> {
    if ('change' in choice) {
      const next = choice.change(version)
      if (next === version || !choice.picture || !(await isAsArranged(version))) return next
      const again = await arrangeAgain(next, false)
      return 'page' in again ? again.page : next
    }
    const said = reword(version, choice.fields, choice.texts)
    if (!said) return t('flow.kept.words')
    if (!said.arrange) return said.version
    // What a hand has moved or locked stays there: only the words change.
    if (isHeld(version) || !(await isAsArranged(version))) return rewordInPlace(version, choice.fields, choice.texts) ?? t('flow.kept.hand')
    const again = await arrangeAgain(said.version, true)
    return 'page' in again ? again.page : t(`page.generate.refused.${again.refused}`, { text: again.missing ?? '' })
  }

  async function choose(choice: FlowChange, { versions, mode }: { versions: number[]; mode: FlowMode }) {
    if (busy) return
    const from = latest.current
    const { list, at } = allVersions(from)
    setChanging(mode === 'swap' ? versions : [])
    try {
      await nextPaint()
      const made = await Promise.all(versions.map((index) => changed(list[index], choice).then((version) => [index, version] as const)))
      // Another change came first: this one was made of a page that is no more.
      if (latest.current !== from) return
      const next = new Map(made.flatMap(([index, version]) => (typeof version === 'string' ? [] : [[index, version] as const])))
      const [first] = next.values()
      if (first) {
        const page = mode === 'branch' ? addVersion(from, first) : withVersions(from, list.map((version, index) => next.get(index) ?? version), at)
        edit((now) => (now === from ? page : now))
      }
      for (const [index, why] of made) if (typeof why === 'string') toast.error(t('flow.kept', { name: versionName(index), why }))
    } catch (error) {
      toast.error(t('page.generate.failed', { error: error instanceof Error ? error.message : String(error) }))
    } finally {
      setChanging(undefined)
    }
  }

  /** A photo dropped on the photo step takes its place. */
  async function drop(file: File, key: string) {
    const photo = await uploads.add(file).finally(slowToast(t('upload.reading')))
    const versions = readFlow(latest.current).nodes.find((item) => item.key === key)?.versions
    if (photo && versions) await choose({ change: (version) => withPhoto(version, photo), picture: true }, { versions, mode: 'swap' })
    else if (!photo) toast.error(t('upload.failed', { error: file.name }))
  }

  const lit = node && picked ? (picked.mode === 'branch' ? [picked.version] : node.versions) : undefined
  const onPath = (versions: number[]) => !lit || versions.some((version) => lit.includes(version))
  const wire = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const bend = Math.max(40, (to.x - from.x) / 2)
    return `M${from.x} ${from.y}C${from.x + bend} ${from.y} ${to.x - bend} ${to.y} ${to.x} ${to.y}`
  }
  const out = ({ x, y, w, h }: Placed) => ({ x: x + w, y: y + h / 2 })
  const into = ({ x, y, h }: Placed) => ({ x, y: y + h / 2 })
  const at = (event: { clientX: number; clientY: number }) => {
    const box = stage.current!.getBoundingClientRect()
    return { x: (event.clientX - box.left - view.x) / view.zoom, y: (event.clientY - box.top - view.y) / view.zoom }
  }

  return (
    <div
      ref={stage}
      className="editor-canvas flow-view"
      role="region"
      aria-label={t('flow.label')}
      onPointerDown={(event) => {
        if (event.button !== 0 || (event.target as Element).closest('.flow-node, .flow-panel')) return
        pan.current = { x: event.clientX, y: event.clientY, from: view, moved: false }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        const held = pan.current
        if (!held) return
        const [x, y] = [event.clientX - held.x, event.clientY - held.y]
        if (!held.moved && Math.hypot(x, y) < STILL) return
        held.moved = true
        setOwn({ ...held.from, x: held.from.x + x, y: held.from.y + y })
      }}
      onPointerUp={() => {
        if (pan.current && !pan.current.moved) setPicked(undefined)
        pan.current = undefined
      }}
      onPointerCancel={() => {
        pan.current = undefined
      }}
      // Anywhere else a file does nothing, or the browser would open it in place of the page.
      onDragOver={(event) => {
        if (!draggingFiles(event.dataTransfer)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = (event.target as Element).closest('.flow-node[data-stage="picture"]') ? 'copy' : 'none'
      }}
      onDrop={(event) => event.preventDefault()}
    >
      {size.w > 0 ? (
        <div
          className="flow-view__world"
          // eslint-disable-next-line atom63/no-inline-style -- where the view stands, as custom properties
          style={{ '--view-x': `${view.x}px`, '--view-y': `${view.y}px`, '--view-zoom': view.zoom } as CSSProperties}
        >
          <svg className="flow-view__wires" width={places.width} height={places.height} aria-hidden>
            {flow.wires.map(({ from, to, versions }) => (
              <path key={`${from}>${to}`} data-on={(lit && onPath(versions)) || undefined} d={wire(out(places.at.get(from)!), into(places.at.get(to)!))} />
            ))}
            {pulled && places.at.has(pulled.from) ? <path data-on d={wire(out(places.at.get(pulled.from)!), pulled)} /> : null}
          </svg>
          <ol className="flow-view__nodes">
            {flow.nodes.map((item) => (
              <Node
                key={item.key}
                flow={flow}
                node={item}
                place={places.at.get(item.key)!}
                chosen={item === node}
                dim={!onPath(item.versions)}
                changing={item.stage === 'finished' && item.versions.some((version) => changing?.includes(version))}
                onPick={() => pick(item)}
                onOpen={() => open(item.versions[0])}
                onBranch={() => branch(item)}
                onDropFile={item.stage === 'picture' ? (file) => void drop(file, item.key) : undefined}
                onPull={(event) => setPulled(event && { from: item.key, ...at(event) })}
              />
            ))}
          </ol>
        </div>
      ) : null}
      {node && picked ? (
        <FlowPanel
          key={`${picked.stage}/${picked.version}`}
          flow={flow}
          node={node}
          source={picked.version}
          mode={picked.mode}
          onMode={(mode) => setPicked({ ...picked, mode })}
          busy={busy}
          uploads={uploads}
          onChoose={(choice) => void choose(choice, { versions: picked.mode === 'branch' ? [picked.version] : node.versions, mode: picked.mode })}
          onOpen={open}
          onRemove={(version) => {
            setPicked(undefined)
            edit((now) => removeVersion(now, version))
          }}
          onClose={() => setPicked(undefined)}
        />
      ) : (
        <p className="layout-status">{t('flow.hint')}</p>
      )}
      {zoomSlot
        ? createPortal(
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" tone="muted" size="sm" aria-label={t('page.zoom')} />}>
                <span className="layout-canvas__percent">{Math.round(view.zoom * 100)}%</span>
                <ChevronDown aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => zoomBy(ZOOM.step)}>{t('page.zoomIn')}</DropdownMenuItem>
                <DropdownMenuItem onClick={() => zoomBy(1 / ZOOM.step)}>{t('page.zoomOut')}</DropdownMenuItem>
                <DropdownMenuItem onClick={() => zoomBy(1 / view.zoom)}>100%</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setOwn(undefined)}>{t('page.zoomFit')}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>,
            zoomSlot,
          )
        : null}
    </div>
  )
}

interface NodeProps {
  flow: Flow
  node: FlowNode
  place: Placed
  chosen: boolean
  dim: boolean
  /** What it shows is about to be another. */
  changing: boolean
  onPick: () => void
  onOpen: () => void
  onBranch: () => void
  onDropFile?: (file: File) => void
  /** The wire follows the hand; undefined ends it. */
  onPull: (event: { clientX: number; clientY: number } | undefined) => void
}

function Node({ flow, node, place, chosen, dim, changing, onPick, onOpen, onBranch, onDropFile, onPull }: NodeProps) {
  const { t, tool: localize, sample: sampleName } = useI18n()
  const press = useRef<{ x: number; y: number; moved: boolean }>(undefined)
  const version = flow.versions[node.versions[0]]
  const main = mainGraphic(version)

  const shows: Record<Stage, () => { name?: string; media: ReactNode }> = {
    picture: () => {
      const key = photoKey(photoOf(main!)!.photo)
      const sample = SAMPLE_IMAGES.find((item) => item.key === key)
      const href = sample ? `${import.meta.env.BASE_URL}${sample.thumb}` : getToolImageInfo(key)?.href
      return { name: sample ? sampleName(sample.key, sample.label) : getToolImageInfo(key)?.label, media: href ? <img className="flow-node__photo" src={href} alt="" draggable={false} /> : null }
    },
    text: () => ({ media: <span className="flow-node__words">{wordFields(flow, node).map(({ text }) => text.replace(/\s+/g, ' ')).join('\n')}</span> }),
    graphic: () => {
      const tool = tools.find(({ id }) => id === main!.tool)
      return { name: tool && localize(tool).name, media: <Drawn page={pictureAlone(version)} side={DRAWN} /> }
    },
    layout: () => ({ media: <Drawn page={unfinished(version)} side={DRAWN} /> }),
    finished: () => ({ media: <Drawn page={version} side={DRAWN_LARGE} /> }),
  }
  const { name, media } = shows[node.stage]()
  const finished = node.stage === 'finished'
  const letter = versionName(node.versions[0])
  const label = finished ? t('flow.version', { name: letter }) : t(`flow.${node.stage}`)
  const open = finished && node.versions[0] === flow.at
  const spoken = [label, name, open && flow.versions.length > 1 ? t('flow.isOpen') : undefined].filter(Boolean).join(t('agent.list'))
  return (
    <li
      className="flow-node"
      data-stage={node.stage}
      data-dim={dim || undefined}
      data-changing={changing || undefined}
      onDrop={(event) => {
        const file = event.dataTransfer.files[0]
        if (file) onDropFile?.(file)
      }}
      // eslint-disable-next-line atom63/no-inline-style -- its place in the flow, as custom properties
      style={{ '--node-x': `${place.x}px`, '--node-y': `${place.y}px`, '--node-w': `${place.w}px`, '--node-h': `${node.stage === 'text' ? WORDS_HEIGHT : place.h}px` } as CSSProperties}
    >
      {/* eslint-disable-next-line atom63/no-raw-control -- the whole drawing is what is pressed, in its poster's own shape; MediaTile stays pressed and has no place for the wire's end */}
      <button type="button" className="flow-node__pick" aria-label={spoken} aria-pressed={chosen} onClick={onPick} onDoubleClick={finished ? onOpen : undefined}>
        {media}
      </button>
      <p className="flow-node__name">
        <span>{label}</span>
        {name ? <span className="flow-node__what">{name}</span> : null}
        {open && flow.versions.length > 1 ? <span className="flow-node__what">{t('flow.isOpen')}</span> : null}
      </p>
      {finished ? null : (
        <Hint label={t('flow.branch')}>
          <Button
            variant="secondary"
            size="icon-xs"
            className="flow-node__port"
            aria-label={t('flow.branchFrom', { step: [label, name].filter(Boolean).join(' ') })}
            onClick={onBranch}
            onPointerDown={(event) => {
              if (event.button !== 0) return
              press.current = { x: event.clientX, y: event.clientY, moved: false }
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={(event) => {
              const held = press.current
              if (!held) return
              held.moved ||= Math.hypot(event.clientX - held.x, event.clientY - held.y) >= STILL
              if (held.moved) onPull(event)
            }}
            // The click that follows opens the options, wherever the hand let go: the button has the pointer.
            onPointerUp={() => {
              press.current = undefined
              onPull(undefined)
            }}
            onPointerCancel={() => {
              press.current = undefined
              onPull(undefined)
            }}
          >
            <Plus aria-hidden />
          </Button>
        </Hint>
      )}
    </li>
  )
}

const Drawn = ({ page, side }: { page: AxisPage; side: number }) => <PageThumb page={stablePage(page)} label="" side={side} />

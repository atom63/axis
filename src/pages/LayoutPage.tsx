import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, ScrollArea, SegmentedControl, toast } from '@atom63/ui-react'
import { AppView } from '@atom63/ui-react/layout'
import { ChevronDown, PanelRight, Pin, PinOff, Redo2, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Hint } from '../components/Hint'
import { LoopExport } from '../components/LoopExport'
import { ToolExportMenu } from '../components/ToolExportMenu'
import type { PaletteItem } from '../components/CommandPalette'
import { OpenedPalette } from '../components/OpenedPalette'
import { TopBar } from '../components/TopBar'
import { useCompact } from '../hooks/useCompact'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useI18n } from '../i18n/context'
import { credited } from '../credit/credit'
import { canvasPng } from '../engine/rasterize'
import { exportSvgBundle, markedPng } from '../io/export'
import { saveOut } from '../io/saveOut'
import { encodeLoop, videoExportSupported } from '../io/video'
import { PageBar } from '../layout-editor/PageBar'
import { isPagePart } from '../layout-editor/libraryTabs'
import { ElementBar } from '../layout-editor/ElementBar'
import { stageOf, versionName } from '../layout-editor/flow'
import { FloatingPanel } from '../layout-editor/FloatingPanel'
import { copyElement, pasteElement, setBeside } from '../layout-editor/clipboard'
import { areaAt } from '../layout-editor/clear'
import { duplicateElement, addElement, addShapes, freeId, isSheet, isText, patchElement, removeElement, setFrame, shiftElement, swapGraphic, patchOverride } from '../layout-editor/document'
import { besideFrame, frameAt, middleFrame, moveFrame, onGrid, ownFrame, roomFor, shiftBy, snapFrame, type Point } from '../layout-editor/frames'
import { Inspector } from '../layout-editor/Inspector'
import { LayoutCanvas } from '../layout-editor/LayoutCanvas'
import { Library, LibraryRail, type LibraryProps } from '../layout-editor/Library'
import { carriedItem, carriesItem, type LibraryItem } from '../layout-editor/libraryItem'
import { INNER_TABS, LIBRARY_TABS, type LibraryTab } from '../layout-editor/libraryTabs'
import { isMoving, poseAt, setMove } from '../layout-editor/moves'
import { endFrame, openingFrame, setEnd } from '../layout-editor/phoneMotion'
import { OVERLAY_TOOLS } from '../layout-editor/phoneSteps'
import type { Posing } from '../layout-editor/usePhoneLoop'
import { Notices } from '../layout-editor/Notices'
import { AgentPanel, FlowView, PageTimeline, PhoneEditor, VersionsBoard } from '../layout-editor/parts'
import { Player } from '../layout-editor/Playing'
import { PHOTO_TOOL } from '../layout-editor/photoTool'
import { photoHolder, photoInput, photoPatch, photoRef } from '../layout-editor/photo'
import type { Uploads } from '../layout-editor/PhotoPicker'
import { carryPhotos } from '../layout-editor/photoFiles'
import { createPlayhead } from '../layout-editor/playhead'
import { pageSample } from '../layout-editor/samples'
import { backCanvas, drawPagePictures, exportPictures } from '../layout-editor/sheetPictures'
import { elementsOn, isFinished, OUTSIDE, type Inside } from '../layout-editor/sheets'
import { placeConfig, savePage, startWithTool } from '../layout-editor/storage'
import { SHAPE_STYLES } from '../layout-editor/shapeStyles'
import { useElementName } from '../layout-editor/useElementName'
import { TEXT_STYLES } from '../layout-editor/textStyles'
import { useAgentTalk } from '../layout-editor/useAgentTalk'
import { useDraw } from '../layout-editor/useDraw'
import { useLayoutEditor, type PageSource } from '../layout-editor/useLayoutEditor'
import { pageCanvas, usePagePicture } from '../layout-editor/usePagePicture'
import { framesAt } from '../layout-editor/usePagePictures'
import { usePages } from '../layout-editor/usePages'
import { useCreditMark } from '../hooks/useCreditMark'
import { useRememberedFlag } from '../hooks/useRememberedFlag'
import type { ExportScale } from '../lib/exportScales'
import { nextPaint } from '../lib/nextPaint'
import { slowToast } from '../lib/slowToast'
import { draggingFiles } from '../lib/imageUpload'
import { countExport } from '../lib/stats'
import { KEPT_UPLOADS, keepUpload, restoreUploads } from '../lib/keptUploads'
import { keptPage } from '../lib/keptPages'
import { recordHref } from '../lib/routes'
import { recordOf } from '../mockup/look'
import { readLibraryClosed, rememberLibraryClosed } from '../lib/libraryFold'
import { readSnapping, rememberSnapping } from '../lib/snapping'
import type { PageSample } from '../lib/pageSamples'
import { modifierLabel } from '../lib/keys'
import { frameRect } from '../page/grid'
import type { AcrylicPlate } from '../acrylic/acrylic'
import type { FinishPlate } from '../finish/finish'
import { effectPass, pageMoves } from '../page/effects'
import { pageSeparation } from '../page/plates'
import { pageDrawer, renderPage, sideOf } from '../page/render'
import { separatedFrameSvg } from '../separation/browser'
import type { AxisPage, ClearArea, Frame, ShapeElement } from '../page/types'
import { resolvePage } from '../page/resolve'
import { allVersions } from '../page/versions'
import { readSvgShapes } from '../shape/svg'
import { isAbort, renderPool } from '../render/pool'
import { findTool, tools } from '../tools'
import { TOOL_CATALOG } from '../tools/catalog'
import { registerToolImageInfo, toolImageInfo } from '../tools/image/store'
import { RATIO_SIZES } from '../tools/ratios'
import { defaultToolParameters } from '../tools/request'
import { frameCount, frameTime, videoSize } from '../tools/timeline'

/** What the next drawn frame is for: new text, or the chosen element. */
type Drawing = { kind: 'text' } | { kind: 'clear'; add: (area: ClearArea) => void } | { kind: 'move'; id: string }

/** Controls that use these keys themselves: typing, sliders, lists, menus and groups walked with the arrows. The bars at an element and at the foot of the page leave them to the page. */
const OWNS_KEYS = 'input, textarea, select, [contenteditable="true"], [role="slider"], [role="combobox"], [role="listbox"], [role="menu"], [role="dialog"], [role="toolbar"], [role="group"]:not(.element-bar, .page-bar)'
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
/** Columns and rows of a text frame when a click draws none, and of a picture dropped on the page. */
const CLICKED = [6, 2] as const
const DROPPED = [6, 6] as const
/** Two of several things with their middles nearer than this, canvas px, hide each other. */
const BESIDE = 64
/** Of a new shape, in the middle of the page unless it is dropped somewhere: it is a ground, so it needs no room of its own. */
const SHAPED = [8, 8] as const
/** Frames of a video whose pictures are drawn before their turn. */
const AHEAD = 3
/** The preset that shows a photo as it is, cut out of its background. */
const PHOTO = { tool: PHOTO_TOOL, preset: 'cutout' }

function useUploads(): Uploads {
  const { t } = useI18n()
  const [list, setList] = useState<Uploads['list']>([])
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false })
  useEffect(() => {
    void restoreUploads().then((kept) => setList((now) => [...now, ...kept.filter(({ key }) => !now.some((item) => item.key === key))]))
  }, [])
  async function add(file: File) {
    if (!file.type.startsWith('image/')) {
      setState({ busy: false, error: t('upload.notImage', { type: file.type || file.name }) })
      return undefined
    }
    setState({ busy: true })
    try {
      const image = await renderPool().decode(file)
      registerToolImageInfo(toolImageInfo(image))
      void keepUpload(image.key, image.label, file)
      setList((now) => [{ key: image.key, label: image.label, href: image.href }, ...now.filter(({ key }) => key !== image.key)].slice(0, KEPT_UPLOADS))
      setState({ busy: false })
      return image.key
    } catch {
      // The browser says it in English and in its own terms.
      setState({ busy: false, error: t('upload.unreadable') })
      return undefined
    }
  }
  return { list, ...state, add }
}

/**
 * The layout editor: pictures the tools draw and text, placed in frames on the page's grid. The library is
 * open at the start until it is closed, what is most often changed is in the bar over the page, and the full
 * settings open at the end when asked for. Pages are kept in this browser and saved as files.
 */
interface LayoutPageProps {
  /** The page's id; one the browser does not keep is a new page. */
  id: string
  /** The tool whose picture a new page starts with. */
  tool?: string
  /** The preset and the seed of that picture. */
  preset?: string
  seed?: number
  /** The sample a new page starts as. */
  sample?: PageSample
  initialSelected?: string
  /** The page is a file of the local workspace: it is read and saved there, and exports go beside it. */
  source?: PageSource
  /** The posters that lie in the folder beside it. */
  folder?: ReactNode
}

/** The part of the library a sample is about. */
const SAMPLE_TABS = { lamp: 'layers', folded: 'paper', sheets: 'overlays' } as const satisfies Record<PageSample, LibraryTab>
/** The part of the library a tool is listed in. */
const tabOf = (tool: string | undefined): LibraryTab => (tool && OVERLAY_TOOLS.includes(tool) ? 'overlays' : 'graphics')

export function LayoutPage(props: LayoutPageProps) {
  const compact = useCompact()
  // What is open stays open from page to page, so the list of pages can be walked.
  const [first] = useState<LibraryTab>(() => (props.sample ? SAMPLE_TABS[props.sample] : !props.source && props.id && keptPage(props.id)?.was ? 'copy' : props.source || (props.id && keptPage(props.id)) ? 'layers' : tabOf(props.tool)))
  const [tab, setTab] = useState<LibraryTab>(isPagePart(first) ? 'layers' : first)
  const [part, setPart] = useState<LibraryTab | undefined>(isPagePart(first) ? first : undefined)
  const [timing, setTiming] = useState(false)
  const [closed, setClosed] = useState(readLibraryClosed)
  function onClosed(next: boolean) {
    setClosed(next)
    rememberLibraryClosed(next)
  }
  return <Editor key={props.id} {...props} tab={tab} onTab={setTab} part={part} onPart={setPart} timing={timing} onTiming={setTiming} closed={closed} onClosed={onClosed} compact={compact} />
}

interface EditorProps extends LayoutPageProps {
  /** A phone: light edits in a sheet under the page. */
  compact: boolean
  tab: LibraryTab
  onTab: (tab: LibraryTab) => void
  /** What is open of the whole page's settings, at the foot of the canvas. */
  part?: LibraryTab
  onPart: (part: LibraryTab | undefined) => void
  /** The timeline is open, in place of the line that plays the page. */
  timing: boolean
  onTiming: (open: boolean) => void
  /** The library is closed. */
  closed: boolean
  onClosed: (closed: boolean) => void
}

function Editor({ id, tool, preset, seed, sample, initialSelected, source, folder, tab: askedTab, onTab, part, onPart, timing, onTiming, closed, onClosed, compact }: EditorProps) {
  const { t, tool: localize } = useI18n()
  const elementName = useElementName()
  // Room for the library, the page and the settings side by side: with less, the page would be the smallest of the three.
  const wide = useMediaQuery('(min-width: 80rem)')
  const roomy = useMediaQuery('(min-width: 105rem)')
  const editor = useLayoutEditor(id, () => (sample ? pageSample(sample, t) : startWithTool(tool, { preset, seed })), () => toast.error(t('page.notKept'), { id: 'not-kept' }), source)
  usePagePicture(editor, !source)
  const talk = useAgentTalk(editor, source)
  const card = useDraw(editor, !talk.here)
  const board = talk.turns.find(({ id, versions }) => id === talk.board && versions?.length)
  const uploads = useUploads()
  const { page, resolved, whole, inside, edit } = editor
  /** The editor is in a sheet that lies on the page. */
  const inSheet = inside.element !== undefined
  const tabs = isFinished(inside) ? LIBRARY_TABS : INNER_TABS
  const tab = tabs.includes(askedTab) ? askedTab : 'layers'
  const { pages, nameOf, openNew, openFile: openPageFile, actions: pageActions, dialog: renameDialog } = usePages({ id, page: editor.root })
  const name = source?.name ?? nameOf(id)
  useEffect(() => {
    const site = document.title
    document.title = `${name} | ATOM63`
    return () => {
      document.title = site
    }
  }, [name])
  const [was] = useState(() => (source ? undefined : keptPage(id)?.was))
  const [selected, setSelected] = useState(initialSelected)
  const [drawing, setDrawing] = useState<Drawing>()
  /** The panel that lists the areas without words is open, so the page shows them. */
  const [clearShown, setClearShown] = useState(false)
  const [guides, setGuides] = useState(false)
  const [snapping, setSnapping] = useState(readSnapping)
  /** The shape whose corners are up for pulling. */
  const [pulled, setPulled] = useState<string>()
  const [scale, setScale] = useState<ExportScale>(2)
  const [mark, setMark] = useCreditMark()
  const [withSources, setWithSources] = useRememberedFlag('axis-studio:export-sources', false)
  const [exporting, setExporting] = useState<'still' | 'versions'>()
  const [versionsProgress, setVersionsProgress] = useState<{ done: number; total: number }>()
  const [over, setOver] = useState(false)
  const [searching, setSearching] = useState(false)
  const [wanted, setWanted] = useState<string>()
  // A new page from a tool opens on the tool's settings, as the tool's own page does.
  /** Whether the settings have a column of their own; until a hand says so, the room there is does. */
  const [pinAsked, setPinned] = useState<boolean>()
  const [details, setDetails] = useState(!!tool && !keptPage(id))
  const [wording, setWording] = useState(false)
  /** The text that is typed in on the page itself. */
  const [typing, setTyping] = useState<string>()
  /** It is typed in, in the bar of a phone. */
  const [writing, setWriting] = useState(false)
  /** The page shows as the steps it is made of, not as its canvas. */
  const [inFlow, setInFlow] = useState(false)
  // The agent's versions stand in its place until one is chosen.
  const flowing = inFlow && !board
  /** The page as it was opened, for a look back at it. */
  const [opened, setOpened] = useState(editor.root)
  const [zoomSlot, setZoomSlot] = useState<HTMLElement | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [playhead] = useState(() => createPlayhead(whole && openingFrame(whole)))
  const [playingAsked, setPlaying] = useState(false)
  const moves = resolved?.timeline.tracks ?? []
  const playing = playingAsked && !!resolved && (moves.length > 0 || pageMoves(resolved))
  /** The end of an element's travel that the fingers on a phone set. */
  const [posing, setPosing] = useState<Posing>()
  const [video, setVideo] = useState<{ progress?: { done: number; total: number }; message?: string }>({})
  const videoAbort = useRef<AbortController>(undefined)
  useEffect(() => () => videoAbort.current?.abort(), [])
  const elements = elementsOn(page, inside.side)
  const chosen = elements.find(({ id }) => id === selected)
  // The panels keep to the page as it is while a choice pointed at shows on the canvas.
  const panels = { ...editor, ...editor.held, enter: go }
  const shown = panels.resolved?.elements.find(({ id }) => id === selected)

  /** With the panel gone there is nothing to frame an area for. */
  const showClear = useCallback((on: boolean) => {
    setClearShown(on)
    if (!on) setDrawing((now) => (now?.kind === 'clear' ? undefined : now))
  }, [])

  function select(id: string | undefined) {
    setSelected(id)
    if (id !== selected) setWording(false)
    if (id !== typing) setTyping(undefined)
  }

  /** To a side of the page or of a sheet on it. The sheet that is left is the chosen element. */
  function go(next: Inside) {
    setPlaying(false)
    setDrawing(undefined)
    select(next.element === undefined ? inside.element : undefined)
    editor.enter(next)
  }

  function snap(on: boolean) {
    setSnapping(on)
    rememberSnapping(on)
  }

  /** So many columns and rows about the middle of the page. */
  function middleOf(columns: number, rows: number): Frame {
    const { area } = resolved!.grid
    const { w, h } = frameRect(resolved!.grid, frameAt(resolved!.grid, area, columns, rows))
    return frameAt(resolved!.grid, { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2 }, columns, rows)
  }

  /** A drawing as shapes: where it was drawn when it was drawn on this page, else in one frame. */
  function placeDrawing(svg: string): boolean {
    const drawing = resolved && readSvgShapes(svg, RATIO_SIZES[resolved.canvas])
    if (!drawing) return false
    const { asDrawn, shapes } = drawing
    const added: ShapeElement[] = []
    // The colours a drawing turns text to only mean something on the page it was drawn for.
    const parts = asDrawn ? shapes : [{ shape: shapes.flatMap(({ shape }) => shape) }]
    for (const part of parts) added.push({ id: freeId({ ...page, elements: [...page.elements, ...added] }, 'shape'), ...part, ...(asDrawn ? {} : { frame: middleOf(...SHAPED) }) })
    edit((now) => addShapes(now, added))
    setDrawing(undefined)
    select(added[0].id)
    return true
  }

  /** Puts something from the library on the page: where it was dropped, else where there is room. */
  function place(item: LibraryItem, at?: Point) {
    if (!resolved) return
    const { grid, elements, overrides } = resolved
    const style = item.kind === 'text' ? TEXT_STYLES.find(({ id }) => id === item.style) : undefined
    const [columns, rows] = style?.span ?? (item.kind === 'shape' ? SHAPED : DROPPED)
    const id = freeId(page, item.kind === 'text' ? 'text' : item.kind === 'shape' ? item.shape : item.tool)
    const tool = item.kind === 'graphic' ? tools.find((candidate) => candidate.id === item.tool) : undefined
    if (item.kind === 'graphic' && tool?.piece) {
      const { width, height } = RATIO_SIZES[resolved.canvas]
      const size = tool.piece.size({ ...defaultToolParameters(tool), ...tool.presets.find((preset) => preset.id === item.preset)?.parameters }, { width, height, margin: grid.margin })
      const [w, h] = [Math.round(size.w), Math.round(size.h)]
      // A piece lies on the page and not in its grid: in the middle, or where it was dropped, unless it fills the page.
      const middle = at && (w < grid.area.w || h < grid.area.h) ? at : { x: width / 2, y: height / 2 }
      const lies = { x: Math.round(middle.x - w / 2), y: Math.round(middle.y - h / 2), w, h }
      // One of several goes by the grid like a photo, and the next does not hide the one that was put there before it.
      let frame: Frame = !tool.piece.many ? lies : at ? snapFrame(grid, lies) : middleFrame(grid, lies)
      const hidden = () => elements.some((element) => {
        const own = element.kind === 'graphic' && element.config.tool.piece?.many && (overrides[element.id]?.frame ?? element.frame)
        if (!own) return false
        const [rect, next] = [frameRect(grid, own), frameRect(grid, frame)]
        return Math.hypot(rect.x + rect.w / 2 - next.x - next.w / 2, rect.y + rect.h / 2 - next.y - next.h / 2) < BESIDE
      })
      for (let step = 0; !at && tool.piece.many && step < 8 && hidden(); step += 1) frame = besideFrame(grid, frame)
      edit((now) => patchOverride(addElement(now, { id, tool: tool.id, preset: item.preset, ...(item.inputs ? { inputs: item.inputs } : {}), frame }), id, { rotate: size.turn }))
      setDrawing(undefined)
      setSelected(id)
      setWording(false)
      return
    }
    let frame: Frame
    if (at) frame = frameAt(grid, at, columns, rows)
    else if (item.kind === 'shape') frame = middleOf(columns, rows)
    else {
      const taken = elements.flatMap((element) => {
        const own = overrides[element.id]?.hidden || element.kind === 'shape' || (element.kind === 'graphic' && element.config.tool.piece && !element.config.tool.piece.printed) ? undefined : (overrides[element.id]?.frame ?? element.frame)
        return own ? [frameRect(grid, own)] : []
      })
      frame = roomFor(grid, taken)
      // Text starts at the corner of the room; a picture fills it.
      if (style) frame = frameAt(grid, frameRect(grid, frame), columns, rows)
    }
    if (item.kind === 'graphic') edit((now) => addElement(now, { id, tool: item.tool, preset: item.preset, ...(item.inputs ? { inputs: item.inputs } : {}), frame }))
    else if (item.kind === 'shape') edit((now) => addShapes(now, [{ id, ...SHAPE_STYLES[item.shape], textOver: 'background', frame }]))
    else if (style) edit((now) => addElement(now, { id, text: t(style.words), ...style.set, frame }))
    setDrawing(undefined)
    setSelected(id)
    setWording(false)
    // A phone has a bar for it.
    setTyping(item.kind === 'text' && !compact ? id : undefined)
  }

  /** A photo for the chosen picture, or the one under the chosen glass, or on the page by itself. */
  function setPhoto(key: string) {
    const holder = photoHolder(page, selected)
    if (holder) edit((now) => patchElement(now, holder.id, photoPatch(holder, key)))
    else place({ kind: 'graphic', ...PHOTO, inputs: { [photoInput(PHOTO.tool)!]: photoRef(key) } })
  }

  function onDraw(drawn: Frame, clicked: boolean) {
    if (!drawing || !resolved) return
    setDrawing(undefined)
    const { grid } = resolved
    if (drawing.kind === 'clear') {
      // A click says nothing about a size.
      if (!clicked) drawing.add(areaAt(frameRect(grid, drawn), editor.layers))
      return
    }
    if (drawing.kind === 'move') {
      // A click says nothing about a size: the element keeps its frame.
      if (!clicked) edit((now) => setFrame(now, drawing.id, drawn))
      return
    }
    const frame = clicked ? frameAt(grid, frameRect(grid, drawn), ...CLICKED) : drawn
    const id = freeId(page, 'text')
    // New text is half as tall as its frame, so a line of it fits what was drawn.
    const size = Math.round(Math.min(400, Math.max(32, frameRect(grid, frame).h / 2)))
    edit((now) => addElement(now, { id, text: t('page.newText'), size, frame }))
    setSelected(id)
    setTyping(id)
  }

  function remove() {
    if (!chosen) return
    edit((now) => removeElement(now, chosen.id))
    setSelected(undefined)
  }

  function duplicate() {
    if (!chosen || !resolved) return
    const copy = freeId(page, chosen.id)
    setSelected(copy)
    edit((now) => setBeside(duplicateElement(now, chosen.id), resolved.grid, copy, shown && ownFrame(shown)))
  }

  /** The loop position on the canvas. */
  function playheadTime() {
    return resolved ? frameTime(resolved.timeline, Math.min(playhead.get(), frameCount(resolved.timeline) - 1)) : 0
  }

  function nudge([x, y]: [number, number], far: boolean) {
    if (!chosen || !resolved || page.overrides?.[chosen.id]?.locked) return
    const { cell, gutter } = resolved.grid
    if (isMoving(resolved.timeline, chosen.id, 'position')) {
      const at = playheadTime()
      const { position } = poseAt(resolved, chosen.id, at)
      setPlaying(false)
      edit((now) => setMove(now, resolved.timeline, chosen.id, 'position', shiftBy(resolved.grid, position, { x: x * (cell.w + gutter), y: y * (cell.h + gutter) }, false), at), `${chosen.id}:nudge:${at}`)
      return
    }
    const frame = page.overrides?.[chosen.id]?.frame ?? (shown && ownFrame(shown))
    if (!frame) return
    const step = onGrid(frame) ? { x: cell.w + gutter, y: cell.h + gutter } : { x: far ? 10 : 1, y: far ? 10 : 1 }
    edit((now) => setFrame(now, chosen.id, moveFrame(resolved.grid, frame, { x: x * step.x, y: y * step.y })), `${chosen.id}:nudge`)
  }

  /** The steps are those of the whole page: a sheet that is entered is left. */
  function showFlow(on: boolean) {
    if (on && (inSheet || inside.side === 'back')) go(OUTSIDE)
    setPlaying(false)
    setDrawing(undefined)
    setInFlow(on)
    if (on) talk.setBoard(undefined)
  }

  /** The agent has a column of its own; no other part of the editor is there for a local page alone. */
  const agentBeside = !!source && wide && !compact
  const pinned = pinAsked ?? (!agentBeside || roomy)

  function openTab(next: LibraryTab) {
    showFlow(false)
    // A phone has them in its steps.
    if (isPagePart(next) && !compact) return onPart(next)
    onTab(next)
    onClosed(false)
    talk.setBoard(undefined)
    // In a narrow window the full settings stand in the library's place.
    if (!wide) setDetails(false)
    if (agentBeside && !roomy) setPinned(false)
  }

  /** In a narrow window the settings stand in the library's place, so the rail then goes back to the library. */
  const inPlace = !flowing && !wide && details && !!shown
  /** The full settings lie over the canvas while they are not in a column. */
  const floating = wide && !pinned
  /** With the agent there too, the library gives way to them in a window with no room for four columns. */
  const crowded = agentBeside && !roomy && pinned && details && !!shown
  const open = !flowing && !closed && !inPlace && !crowded && !board
  function toggleLibrary() {
    if (open) onClosed(true)
    else openTab(tab)
  }

  function onKey(event: KeyboardEvent) {
    // Everything means everything in a field; elsewhere the browser would mark every word of the interface.
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a' && !(event.target instanceof Element && event.target.closest('input, textarea, [contenteditable="true"]'))) return event.preventDefault()
    if (event.defaultPrevented || (event.target instanceof Element && event.target.closest(OWNS_KEYS))) return
    // The page lies under the versions: a key must not change what is not seen.
    if (flowing && !((event.metaKey || event.ctrlKey) && ['z', 'y'].includes(event.key.toLowerCase()))) return undefined
    if (board) return event.key === 'Escape' ? talk.setBoard(undefined) : undefined
    const key = event.key.toLowerCase()
    const act = ((): (() => void) | undefined => {
      if (event.metaKey || event.ctrlKey) {
        if (key === 'z') return event.shiftKey ? editor.redo : editor.undo
        if (key === 'y') return editor.redo
        if (key === 'd') return duplicate
        if (key === 'b') return toggleLibrary
        return undefined
      }
      if (event.altKey) return undefined
      if (event.key in ARROWS) return chosen ? () => nudge(ARROWS[event.key], event.shiftKey) : undefined
      if (event.key === 'Escape') return () => (drawing ? setDrawing(undefined) : pulled && pulled === selected ? setPulled(undefined) : selected || !inSheet ? setSelected(undefined) : go(OUTSIDE))
      if (key === 'delete' || key === 'backspace') return remove
      if (key === 't') return () => setDrawing({ kind: 'text' })
      if (key === 'f' && chosen) return () => setDrawing({ kind: 'move', id: chosen.id })
      if (key === 'g') return () => setGuides((on) => !on)
      if (key === 'r' && card.ready) return () => void card.draw()
      if (key === 's' && !compact) return () => snap(!snapping)
      if (key === ']' && chosen) return () => edit((now) => shiftElement(now, chosen.id, 1))
      if (key === '[' && chosen) return () => edit((now) => shiftElement(now, chosen.id, -1))
      return undefined
    })()
    if (!act) return
    event.preventDefault()
    act()
  }
  async function openFile(file: File) {
    if (file.type.startsWith('image/')) {
      // A photo goes to the chosen picture, as on its tool's page, or on the page by itself.
      const ended = slowToast(t('upload.reading'))
      const key = await uploads.add(file).finally(ended)
      if (key) setPhoto(key)
      return
    }
    // A tool's configuration joins the page as a picture.
    await openPageFile(file, (config) => {
      const placed = placeConfig(page, config)
      if (!placed) return false
      edit(() => placed.page)
      setSelected(placed.id)
      return true
    })
  }

  /** The system's own copy, cut and paste, by whatever keys or menu it has for them. */
  function onClipboard(event: ClipboardEvent) {
    const transfer = event.clipboardData
    if (!transfer || event.defaultPrevented || flowing || board || (event.target instanceof Element && event.target.closest(OWNS_KEYS))) return
    if (event.type !== 'paste') {
      // Words marked on the screen are what is meant.
      if (!chosen || window.getSelection()?.toString() || !copyElement(transfer, page, chosen.id, shown && ownFrame(shown))) return
      event.preventDefault()
      if (event.type === 'cut') remove()
      return
    }
    const pasted = resolved && pasteElement(transfer, page, resolved.grid, !inSheet)
    const picture = [...transfer.files].find((file) => file.type.startsWith('image/'))
    if (!pasted && !picture) return
    event.preventDefault()
    if (pasted) {
      edit(() => pasted.page)
      select(pasted.id)
    } else if (picture) void openFile(picture)
  }

  const keys = useRef(onKey)
  const clipboard = useRef(onClipboard)
  useEffect(() => {
    keys.current = onKey
    clipboard.current = onClipboard
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => keys.current(event)
    const onTransfer = (event: ClipboardEvent) => clipboard.current(event)
    window.addEventListener('keydown', listen)
    for (const type of ['copy', 'cut', 'paste'] as const) window.addEventListener(type, onTransfer)
    return () => {
      window.removeEventListener('keydown', listen)
      for (const type of ['copy', 'cut', 'paste'] as const) window.removeEventListener(type, onTransfer)
    }
  }, [])

  /** What a file system takes of the page's name. */
  const fileName = name.replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 60)

  /** Exports go to the person, who hears `done`, and beside the page when it is a file. */
  async function saved(save: (keep: (blob: Blob, filename: string) => unknown) => Promise<unknown>, done: string) {
    if (!source) return saveOut(save, t, done)
    const paths: string[] = []
    const keep = async (blob: Blob, filename: string) => {
      const path = await source.writeOut(filename, blob)
      if (path) paths.push(path)
    }
    await save(keep)
    toast.success(t('workspace.exported', { paths: paths.join(' · ') }))
  }

  async function handleExport() {
    if (!whole) return
    setExporting('still')
    try {
      await nextPaint()
      // The still is the frame on the canvas, and the file says which.
      const at = playheadTime()
      const pictures = await exportPictures(whole, editor.pictures, scale)
      const { svg, print, width, height, finishes, acrylics } = renderPage({ ...sideOf(whole, 'front'), t: at }, pictures, { frames: await framesAt(whole, at) })
      const back = whole.fold && (await backCanvas({ ...whole, t: at }, pictures, scale))
      // The file carries its photos, so it opens on any computer; in the workspace the page is a file already.
      const file = source ? undefined : await carryPhotos({ ...page, t: (pageMoves(whole) && at) || undefined, output: { ...page.output, png: { scale }, svg: true } })
      // Beside a page that is a file, `saved` says where it went.
      const done = t(withSources ? 'export.done' : 'export.done.png', { width: Math.round(width * scale), height: Math.round(height * scale) })
      await saved((save) => exportSvgBundle(`${fileName}.axis`, svg, width, height, file, scale, effectPass(whole, at, finishes, acrylics), pageSeparation(whole, scale), print, back, mark, save, !source && !withSources), done)
      countExport('still')
    } catch (caught) {
      toast.error(t('page.exportFailed', { error: caught instanceof Error ? caught.message : String(caught) }))
    } finally {
      setExporting(undefined)
    }
  }

  /** The front of every version as a PNG, all in one zip. */
  async function exportVersions() {
    setExporting('versions')
    try {
      await nextPaint()
      const { zipSync } = await import('fflate')
      const { list } = allVersions(page)
      const files: Record<string, Uint8Array> = {}
      for (const [index, version] of list.entries()) {
        setVersionsProgress({ done: index, total: list.length })
        const read = resolvePage(version, tools)
        if (!('elements' in read)) continue
        // Each at the frame on the canvas, or its own last one.
        const one = { ...read, t: frameTime(read.timeline, Math.min(playhead.get(), frameCount(read.timeline) - 1)) }
        const { width, height } = RATIO_SIZES[one.canvas]
        const png = await canvasPng(await pageCanvas(one, await exportPictures(one, await drawPagePictures(one), scale), Math.max(width, height) * scale))
        files[`${fileName}-${versionName(index)}.png`] = new Uint8Array(await (await credited(mark ? await markedPng(png) : png)).arrayBuffer())
      }
      // A PNG is packed already.
      await saved(async (save) => save(new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' }), `${fileName}.zip`), t('export.versions.done', { count: Object.keys(files).length }))
      countExport('still')
    } catch (caught) {
      toast.error(t('page.exportFailed', { error: caught instanceof Error ? caught.message : String(caught) }))
    } finally {
      setExporting(undefined)
      setVersionsProgress(undefined)
    }
  }

  async function exportVideo() {
    if (!whole) return
    setPlaying(false)
    const controller = new AbortController()
    videoAbort.current = controller
    const { timeline, canvas } = whole
    const total = frameCount(timeline)
    const size = videoSize(RATIO_SIZES[canvas].width, RATIO_SIZES[canvas].height)
    setVideo({ progress: { done: 0, total } })
    try {
      const share = size.width / RATIO_SIZES[canvas].width
      const draw = pageDrawer(sideOf(whole, 'front'), editor.pictures)
      /** The plates of the frame drawn last; its effects are asked for right after it. */
      let plates: [FinishPlate[], AcrylicPlate[]] = [[], []]
      const separation = pageSeparation(whole, share)
      const back = whole.fold && (await backCanvas(whole, editor.pictures, share))
      const { blob, extension, codec } = await encodeLoop({
        ...size,
        fps: timeline.fps,
        frameCount: total,
        signal: controller.signal,
        onProgress: (done) => setVideo({ progress: { done, total } }),
        frame: async (index) => {
          // The next few are drawn meanwhile, on the other workers.
          for (let ahead = 1; ahead <= AHEAD && index + ahead < total; ahead += 1) framesAt(whole, frameTime(timeline, index + ahead), controller.signal).catch(() => undefined)
          const t = frameTime(timeline, index)
          const { print, finishes, acrylics } = draw(t, await framesAt(whole, t, controller.signal))
          plates = [finishes, acrylics]
          return separation ? separatedFrameSvg(print, size.width, size.height, separation) : print
        },
        effects: (index) => effectPass(whole, frameTime(timeline, index), ...plates),
        back,
        mark,
      })
      const message = t('loop.done', { format: extension.toUpperCase(), codec, ...size, size: (blob.size / 1024 / 1024).toFixed(1) })
      await saved(async (save) => save(blob, `${fileName}.${extension}`), message)
      countExport('video')
      setVideo({ message })
      if (source) toast.success(message)
    } catch (caught) {
      const message = isAbort(caught) ? t('loop.cancelled') : t('loop.failed', { error: caught instanceof Error ? caught.message : String(caught) })
      setVideo({ message })
      if (!isAbort(caught)) toast.error(message)
    }
  }

  function startText() {
    showFlow(false)
    setDrawing({ kind: 'text' })
  }

  function toggleGuides() {
    showFlow(false)
    setGuides((on) => !on)
  }

  function showLayer(id: string) {
    showFlow(false)
    select(id)
  }

  function showTool(tool: string) {
    openTab(tabOf(tool))
    setWanted(tool)
  }

  const commands: PaletteItem[] = [
    ...(chosen && !flowing
      ? [
          { id: 'action:duplicate', group: 'actions' as const, label: t('page.duplicate'), run: duplicate },
          { id: 'action:delete', group: 'actions' as const, label: t('page.delete'), run: remove },
          { id: 'action:redraw', group: 'actions' as const, label: t('page.redraw'), shortcut: 'F', run: () => setDrawing({ kind: 'move', id: chosen.id }) },
        ]
      : []),
    ...(card.ready && !flowing ? [{ id: 'action:draw', group: 'actions' as const, label: t('page.draw.hint'), shortcut: 'R', run: () => void card.draw() }] : []),
    { id: 'action:text', group: 'actions', label: t('page.addTextHint'), shortcut: 'T', run: () => startText() },
    { id: 'action:library', group: 'actions', label: t(open ? 'page.library.close' : 'page.library.open'), shortcut: `${modifierLabel()}B`, run: toggleLibrary },
    { id: 'action:guides', group: 'actions', label: t('page.guides'), shortcut: 'G', run: () => toggleGuides() },
    { id: 'action:snapping', group: 'actions', label: t(snapping ? 'page.snapping.off' : 'page.snapping.on'), shortcut: 'S', run: () => snap(!snapping) },
    ...tabs.map((item) => ({ id: `tab:${item}`, group: 'actions' as const, label: t(`page.library.${item}`), path: t('page.library'), run: () => openTab(item) })),
    { id: 'action:new', group: 'actions', label: t('page.new'), run: pageActions.create },
    { id: 'action:folded', group: 'actions', label: t('page.folded'), run: () => openPaper('folded') },
    { id: 'action:sheets', group: 'actions', label: t('page.sheets.sample'), run: () => openPaper('sheets') },
    ...(source || page.elements.length === 0 ? [] : [{ id: 'action:record', group: 'actions' as const, label: t('record.open'), run: showRecord }]),
    { id: 'action:open', group: 'actions', label: t('page.open'), run: () => picker.current?.click() },
    ...pages.filter((item) => item.id !== id).map((item) => ({ id: `page:${item.id}`, group: 'actions' as const, label: nameOf(item.id), path: t('page.library.pages'), run: () => pageActions.show(item.id) })),
    ...TOOL_CATALOG.flatMap(({ toolId }) => {
      const tool = tools.find((item) => item.id === toolId)
      return tool ? [{ id: `tool:${toolId}`, group: 'tools' as const, label: localize(tool).name, path: t(`page.library.${tabOf(toolId)}`), keywords: toolId, run: () => showTool(toolId) }] : []
    }),
    ...elements.map((element) => ({ id: `layer:${element.id}`, group: 'steps' as const, label: elementName(element, page.sheets), path: t('page.library.layers'), run: () => showLayer(element.id) })),
  ]

  /** A page that was only opened, or that there was no room for, is not kept yet, and the record is of what is kept. */
  function showRecord() {
    if (JSON.stringify(keptPage(id)?.page) !== JSON.stringify(editor.root) && !savePage(id, editor.root)) return void toast.error(t('page.notKept'), { id: 'not-kept' })
    window.location.assign(recordHref(recordOf(id)))
  }

  function statusText() {
    if (drawing?.kind === 'clear') return t('page.generate.clear.draw')
    if (drawing) return t('page.drawHint', { name: drawing.kind === 'text' ? t('page.text') : t('page.chosen') })
    if (!editor.dragging) return ''
    return t(chosen && moves.some(({ target }) => target.startsWith(`${chosen.id}.`)) ? 'page.keyHint' : snapping ? 'page.moveHint' : 'page.moveHint.free')
  }

  const pinLabel = t(pinned ? 'page.settings.unpin' : 'page.settings.pin')
  const inspector =
    details && shown && !flowing ? (
      <ScrollArea className="editor-scroll">
        <Inspector
          editor={panels}
          playhead={playhead}
          element={shown}
          uploads={uploads}
          onClose={() => setDetails(false)}
          action={
            wide ? (
              <Hint label={pinLabel}>
                <Button variant="ghost" tone="muted" size="icon-sm" aria-label={pinLabel} aria-pressed={pinned} onClick={() => setPinned(!pinned)}>
                  {pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
                </Button>
              </Hint>
            ) : undefined
          }
        />
      </ScrollArea>
    ) : undefined
  const settings =
    inspector && !floating ? (
      <section className="editor-column" aria-label={t('page.settings')}>
        {inspector}
      </section>
    ) : undefined

  const agent = source ? (
    <div className="editor-column">
      <AgentPanel talk={talk} chosen={flowing ? undefined : chosen?.id} />
    </div>
  ) : undefined

  /** A sample takes the place of an empty page, and stands beside any other. */
  function openStart(sample: AxisPage) {
    if (editor.root.elements.length) return openNew(sample)
    editor.open(sample)
    setOpened(sample)
  }

  const openSample = () => openStart(pageSample('lamp', t))

  function openPaper(sample: 'folded' | 'sheets') {
    openStart(pageSample(sample, t))
    openTab(SAMPLE_TABS[sample])
  }

  const pageMenu = source ? (
    <span className="page-name">{name}</span>
  ) : (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" tone="muted" size="sm" />}>
        <span className="page-name">{name}</span>
        <ChevronDown aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onClick={pageActions.create}>{t('page.new')}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => picker.current?.click()}>{t('page.open')}</DropdownMenuItem>
        <DropdownMenuItem onClick={openSample}>{t('page.sample')}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => openPaper('folded')}>{t('page.folded')}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => openPaper('sheets')}>{t('page.sheets.sample')}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => pageActions.rename(id)}>{t('page.rename')}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => pageActions.copy(id)}>{t('page.duplicatePage')}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => pageActions.remove(id)}>{t('page.deletePage')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
  const count = allVersions(page).list.length
  // A sheet is part of the page, which is what is exported: from inside one, the way is back to it.
  const exportMenu = inSheet ? (
    <Button size="sm" onClick={() => go(OUTSIDE)}>
      {t('page.sheet.done')}
    </Button>
  ) : (
    <ToolExportMenu
      canvas={RATIO_SIZES[resolved?.canvas ?? '4:5']}
      scale={scale}
      onScaleChange={setScale}
      mark={mark}
      onMarkChange={setMark}
      sources={source ? undefined : { on: withSources, onChange: setWithSources }}
      onExport={() => void handleExport()}
      versions={count > 1 ? { count, onExport: () => void exportVersions() } : undefined}
      onRecord={source || page.elements.length === 0 ? undefined : showRecord}
      toFolder={!!source}
      exporting={exporting}
      disabled={!editor.settled || page.elements.length === 0}
      iconOnly={compact}
      loopProgress={video.progress ?? versionsProgress}
      loop={
        whole && page.elements.length > 0 ? (
          <LoopExport timeline={whole.timeline} moves={pageMoves(whole)} progress={video.progress} message={video.message} supported={videoExportSupported() && editor.settled} onExport={() => void exportVideo()} onCancel={() => videoAbort.current?.abort()} />
        ) : undefined
      }
    />
  )
  const timed = !!resolved && page.elements.length > 0 && isFinished(inside)
  const canvas = (
    <LayoutCanvas
      editor={editor}
      playhead={playhead}
      playing={playing}
      onPause={() => setPlaying(false)}
      selected={selected}
      onSelect={select}
      guides={guides || over}
      // A phone has no switch for it.
      snapping={snapping}
      drawing={drawing?.kind === 'clear' ? 'free' : !!drawing}
      clear={clearShown}
      pulling={!!selected && pulled === selected}
      onDraw={onDraw}
      zoomSlot={zoomSlot}
      work={talk.work}
      bar={
        shown && !compact && !talk.here && !(details && floating) ? (
          <ElementBar
            key={shown.id}
            editor={panels}
            playhead={playhead}
            element={shown}
            name={talk.nameOf(shown.id)}
            uploads={uploads}
            pulling={!!selected && pulled === selected}
            onPulling={(on) => setPulled(on ? selected : undefined)}
            wording={wording}
            onWording={setWording}
            details={details}
            onDetails={setDetails}
            onAsk={agentBeside ? (text) => void talk.send(text, shown.id) : undefined}
            onDuplicate={duplicate}
            onRemove={remove}
          />
        ) : undefined
      }
      touch={compact ? { onDuplicate: duplicate, onRemove: remove, end: posing && { id: posing.id, frame: (resolved && endFrame(resolved.timeline, posing.id, posing.end)) ?? 0, set: (now, before, pose) => setEnd(now, before, posing.id, posing.end, pose) } } : undefined}
      // An undo may have taken it away.
      typing={page.elements.some(({ id }) => id === typing) ? typing : undefined}
      onTyped={() => setTyping(undefined)}
      writing={writing}
      onOpen={(id) => {
        setSelected(id)
        const element = page.elements.find((item) => item.id === id)
        // At once: a phone opens its keyboard only within the press that asks for it.
        if (element && isText(element)) flushSync(() => (compact ? setWording(true) : setTyping(id)))
        else if (element && isSheet(element) && !compact) go({ element: id, side: element.flip ? 'back' : 'front' })
        else if (!compact) setDetails(true)
      }}
      empty={
        elements.length > 0 || drawing ? null : !isFinished(inside) ? (
          <p>{t(inside.side === 'back' ? 'page.side.empty' : 'page.empty.inside')}</p>
        ) : page.elements.length === 0 ? (
          <>
            <p>{t(compact ? 'page.empty.phone' : 'page.empty')}</p>
            <div className="layout-canvas__starts">
              {compact ? null : (
                <Button variant="secondary" size="sm" onClick={() => openTab('arrange')}>
                  {t('page.empty.arrange')}
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={openSample}>
                {t('page.sample')}
              </Button>
            </div>
          </>
        ) : null
      }
    />
  )
  const filePicker = (
    <>
      {/* eslint-disable-next-line atom63/no-raw-control -- the browser's file picker; the document menu opens it */}
      <input
        ref={picker}
        type="file"
        hidden
        accept="application/json,.json"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void openFile(file)
        }}
      />
    </>
  )
  const library: LibraryProps = {
    editor: panels,
    playhead,
    onFold: () => select(undefined),
    tab,
    selected,
    onSelect: select,
    was,
    onPhotos: (id) => {
      select(id)
      openTab('photos')
    },
    uploads,
    pages: pageActions,
    folder,
    tool: wanted,
    onAdd: place,
    onDrawing: placeDrawing,
    onSwap: (id, preset) => {
      const tool = findTool(id)
      if (chosen && tool) edit((now) => swapGraphic(now, chosen.id, tool, preset, photoInput(id)))
    },
    onPhoto: setPhoto,
    clearing: {
      on: drawing?.kind === 'clear',
      toggle: (add) => {
        setPlaying(false)
        setDrawing((now) => (now?.kind === 'clear' ? undefined : { kind: 'clear', add }))
      },
      onShown: showClear,
    },
  }

  if (compact)
    return (
      <PhoneEditor
        playhead={playhead}
        playing={playing}
        onPlaying={setPlaying}
        posing={posing}
        onPosing={setPosing}
        title={pageMenu}
        exportMenu={exportMenu}
        canvas={canvas}
        library={library}
        card={card}
        element={shown}
        onSelect={select}
        guides={guides}
        snapping={snapping}
        onSnapping={snap}
        onGuides={setGuides}
        opened={opened}
        wording={wording}
        onWorded={() => setWording(false)}
        onWriting={setWriting}
        onUndo={editor.canUndo ? editor.undo : undefined}
        onRedo={editor.canRedo ? editor.redo : undefined}
        onDuplicate={duplicate}
        onRemove={remove}
      >
        {selected ? <Notices editor={editor} id={selected} /> : null}
        {filePicker}
        {renameDialog}
      </PhoneEditor>
    )

  return (
    <div className="studio-bench">
      <aside className="studio-bench__rail" aria-label={t('page.library')}>
        <ScrollArea orientation="vertical">
          <LibraryRail tabs={tabs.filter((item) => !isPagePart(item))} tab={open ? tab : undefined} onTab={(next) => (open && next === tab ? onClosed(true) : openTab(next))} />
        </ScrollArea>
      </aside>
      <AppView
        chrome="flush"
        className="studio-shell studio-bench__sheet layout-editor"
        // Beside the open library a narrow window has no room for the name and the export.
        topBarSpan={wide ? 'main' : undefined}
        topBar={
          <TopBar
            bare
            heading={name}
            onSearch={() => setSearching(true)}
            crumb={pageMenu}
            controls={
              <>
                <SegmentedControl
                  size="sm"
                  aria-label={t('flow.view')}
                  value={flowing ? 'flow' : 'canvas'}
                  onValueChange={(view) => showFlow(view === 'flow')}
                  items={[
                    { value: 'canvas', label: t('flow.view.canvas') },
                    { value: 'flow', label: t('flow.view.flow') },
                  ]}
                />
                <Hint label={t('page.undo')} keys={`${modifierLabel()}Z`}>
                  <Button variant="ghost" tone="muted" size="icon-sm" aria-label={t('page.undo')} disabled={!editor.canUndo} onClick={editor.undo}>
                    <Undo2 aria-hidden />
                  </Button>
                </Hint>
                <Hint label={t('page.redo')} keys={`${modifierLabel()}Y`}>
                  <Button variant="ghost" tone="muted" size="icon-sm" aria-label={t('page.redo')} disabled={!editor.canRedo} onClick={editor.redo}>
                    <Redo2 aria-hidden />
                  </Button>
                </Hint>
                {flowing ? <span className="layout-zoom" ref={setZoomSlot} /> : null}
                <Hint label={t(shown ? 'page.details' : 'page.details.none')}>
                  <Button variant={inspector ? 'secondary' : 'ghost'} tone={inspector ? undefined : 'muted'} size="icon-sm" aria-label={t('page.details')} aria-pressed={!!inspector} disabled={!shown || flowing} onClick={() => setDetails(!details)}>
                    <PanelRight aria-hidden />
                  </Button>
                </Hint>
              </>
            }
            action={exportMenu}
          />
        }
        // A window with no room for a third column shows the full settings in the library's place.
        panel={
          inPlace ? (
            settings
          ) : !open ? undefined : (
            <Library {...library} onClose={() => onClosed(true)} />
          )
        }
        panelLabel={inPlace ? t('page.settings') : t('page.library')}
        panelWidth="20rem"
        aside={
          wide && (settings || agent) ? (
            <div className="layout-aside">
              {settings}
              {agent}
            </div>
          ) : undefined
        }
        asideLabel={agent ? t('agent.title') : t('page.settings')}
        asideWidth={agent && settings ? '38rem' : '20rem'}
      >
        {filePicker}
        {flowing ? (
          <FlowView editor={editor} uploads={uploads} start={selected ? stageOf(editor.root, selected) : undefined} zoomSlot={zoomSlot} onOpen={() => showFlow(false)} />
        ) : (
          <div
            className="editor-canvas layout-stage"
            data-over={over || undefined}
            onDragOver={(event) => {
              if (!draggingFiles(event.dataTransfer) && !carriesItem(event.dataTransfer)) return
              event.preventDefault()
              event.dataTransfer.dropEffect = 'copy'
              setOver(true)
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
            }}
            onDrop={(event) => {
              event.preventDefault()
              setOver(false)
              const item = carriedItem(event.dataTransfer)
              const matrix = event.currentTarget.querySelector<SVGSVGElement>('.layout-canvas__svg')?.getScreenCTM()
              const file = event.dataTransfer.files[0]
              if (item && matrix) place(item, new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()))
              else if (file) void openFile(file)
            }}
          >
            <div className="layout-view" data-bar>
              {canvas}
              {selected ? <Notices editor={editor} id={selected} /> : null}
              <PageBar
                library={library}
                card={card}
                tabs={tabs}
                part={part}
                onPart={onPart}
                guides={guides}
                onGuides={setGuides}
                snapping={snapping}
                onSnapping={snap}
                onPlay={moves.length > 0 || (resolved && pageMoves(resolved)) ? () => setPlaying(!playing) : undefined}
                playing={playing}
                onTimeline={timed ? () => onTiming(!timing) : undefined}
                timeline={timing}
                working={talk.here}
                onStop={talk.stop}
                zoom={setZoomSlot}
              />
              {board ? <VersionsBoard turn={board} talk={talk} /> : null}
              {inspector && floating && !board ? <FloatingPanel label={t('page.settings')}>{inspector}</FloatingPanel> : null}
              {talk.busy ? null : (
                <p className="layout-status" role="status">
                  {statusText()}
                </p>
              )}
            </div>
            {timed && !timing ? <Player playhead={playhead} playing={playing} count={frameCount(resolved.timeline)} fps={resolved.timeline.fps} /> : null}
            {timed && timing ? <PageTimeline editor={editor} playhead={playhead} playing={playing} onPlayingChange={setPlaying} selected={selected} onSelect={select} /> : null}
          </div>
        )}
        <OpenedPalette open={searching} onOpenChange={setSearching} items={commands} />
        {renameDialog}
      </AppView>
    </div>
  )
}

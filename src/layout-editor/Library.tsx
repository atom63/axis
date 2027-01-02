import { Button, MediaTile, ScrollArea, SearchField } from '@atom63/ui-react'
import { PanelLeftClose, Plus, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SliderField } from '../components/fields'
import { CopyPanel } from './CopyPanel'
import { FieldRows } from '../components/fieldRows'
import { Hint } from '../components/Hint'
import { PresetCard, type PresetStatus } from '../components/PresetGrid'
import { StudioRail } from '../components/StudioRail'
import { useCompact } from '../hooks/useCompact'
import { useI18n } from '../i18n/context'
import { UPLOAD_ACCEPT } from '../lib/imageUpload'
import { GRID_DEFAULTS, GRID_RANGES } from '../page/grid'
import { DEFAULT_PALETTE, pagePalettes } from '../page/resolve'
import type { AxisPage, GraphicElement, PageGridSettings } from '../page/types'
import { tools } from '../tools'
import { TOOL_CATALOG } from '../tools/catalog'
import { SAMPLE_IMAGES } from '../tools/image/store'
import { PALETTE_PARAMETER } from '../tools/request'
import type { ToolDefinition, ToolPreset } from '../tools/types'
import { isGraphic } from './document'
import { AcrylicSheets } from './AcrylicPanel'
import { FilmPanel } from './FilmPanel'
import { DropsPanel, InkPanel, SlidePanel } from './MarkPanels'
import { SheetFinishPanel } from './FinishPanel'
import { FoldPanel } from './FoldPanel'
import { EffectsPanel } from './EffectsPanel'
import { GeneratePanel } from './parts'
import { LayersPanel } from './LayersPanel'
import { SeparationPanel } from './SeparationPanel'
import { PaperPanel } from './PaperPanel'
import { LIBRARY_ICONS } from './libraryIcons'
import { carryItem, type LibraryItem } from './libraryItem'
import { FIRST, picturePresets, type LibraryTab } from './libraryTabs'
import { WearPanel } from './WearPanel'
import { showsOwnPhoto } from '../render/ownStills'
import { givenInputs, givenPhoto, photoHolder, photoInput, photoKey } from './photo'
import { PagesPanel } from './PagesPanel'
import { PanelHead } from './PanelHead'
import type { PageActions } from './pageActions'
import type { Uploads } from './PhotoPicker'
import type { Playhead } from './playhead'
import { GRID_PARTS, OVERLAY_TOOLS, SHEETS, STICKERS, type GridPart, type ToolGroup } from './phoneSteps'
import { regrid } from './regrid'
import { isFinished } from './sheets'
import { SectionHead } from './SectionHead'
import { SheetsPanel } from './SheetsPanel'
import { ShapesSection } from './ShapesSection'
import { SHAPE_IDS } from './shapeStyles'
import { NumberRow, Reset, Section } from './rows'
import { PalettePicture } from './PalettePicture'
import { TEXT_STYLES } from './textStyles'
import { TextSample } from './TextSample'
import type { Clearing } from './GeneratePanel'
import type { LayoutEditor } from './useLayoutEditor'

/** The editor's rail: each part of the library opens beside it, and closes when picked again. */
export function LibraryRail({ tabs, tab, onTab }: { tabs: readonly LibraryTab[]; tab?: LibraryTab; onTab: (tab: LibraryTab) => void }) {
  const { t } = useI18n()
  return <StudioRail toggles mark items={tabs.map((id) => ({ id, label: t(`page.library.${id}`), icon: LIBRARY_ICONS[id] }))} current={tab} onPick={onTab} />
}

export interface LibraryProps {
  editor: LayoutEditor
  playhead: Playhead
  tab: LibraryTab
  selected?: string
  onSelect: (id: string) => void
  /** What the poster this page was made from said and showed. */
  was?: readonly string[]
  /** Opens the photos for the one in this element. */
  onPhotos: (id: string) => void
  uploads: Uploads
  /** Puts something new on the page. */
  onAdd: (item: LibraryItem) => void
  /** Puts an SVG drawing on the page as shapes; false when there is nothing in it to draw. */
  onDrawing: (svg: string) => boolean
  /** Draws the chosen graphic with this preset instead. */
  onSwap: (tool: string, preset: string) => void
  /** Sets the photo of the chosen graphic, or adds the photo where there is none. */
  onPhoto: (key: string) => void
  pages: PageActions
  /** The posters of the folder the page is a file of, in place of the pages the browser keeps. */
  folder?: ReactNode
  /** Framing the areas the generated words keep out of. */
  clearing: Clearing
  /** The page was folded from here: it is shown so, not lying open for the hand. */
  onFold: () => void
  /** The tool to bring into view, such as one found by search. */
  tool?: string
}

/** What can go on the page, open beside it until it is closed. */
export function Library({ onClose, ...props }: LibraryProps & { onClose: () => void }) {
  const { t } = useI18n()
  const { tab } = props
  return (
    <div className="editor-column library" data-a63-ground="base">
      <PanelHead title={t(`page.library.${tab}`)} close={t('page.library.close')} onClose={onClose}>
        <PanelLeftClose aria-hidden />
      </PanelHead>
      <ScrollArea className="editor-scroll" key={tab}>
        <LibraryPart {...props} />
      </ScrollArea>
    </div>
  )
}

/** One part of the library, without its head. */
export function LibraryPart(props: LibraryProps) {
  const { tab, editor, selected, onSelect } = props
  const { page, inside } = editor
  const finished = isFinished(inside)
  const chosen = page.elements.find(({ id }) => id === selected)
  const graphic = chosen && isGraphic(chosen) ? chosen : undefined
  return (
    <FieldRows value>
      {tab === 'pages' ? (props.folder ?? <PagesPanel id={editor.id} page={page} actions={props.pages} kept={editor.kept} />) : null}
      {tab === 'copy' ? <CopyPanel editor={editor} was={props.was} selected={selected} onSelect={onSelect} onPhotos={props.onPhotos} /> : null}
      {/* Another graphic, or another tool asked for, starts its section anew. */}
      {tab === 'graphics' ? <GraphicsPanel key={props.tool} {...props} graphic={graphic} /> : null}
      {tab === 'text' ? <TextsPanel onAdd={props.onAdd} /> : null}
      {tab === 'photos' ? <PhotosPanel {...props} graphic={graphic} /> : null}
      {tab === 'arrange' ? <ArrangePanel editor={editor} clearing={props.clearing} /> : null}
      {tab === 'palettes' ? (
        <>
          {finished ? <SeparationPanel editor={editor} /> : null}
          <PalettesPanel editor={editor} />
        </>
      ) : null}
      {tab === 'effects' ? (
        <>
          <EffectsPanel editor={editor} playhead={props.playhead} />
          <InkPanel editor={editor} />
          {finished ? <SlidePanel editor={editor} /> : null}
        </>
      ) : null}
      {tab === 'paper' ? (
        <>
          <PaperPanel editor={editor} />
          {/* A sheet on the page has no effects of its own, where the page has its inking. */}
          {finished ? null : <InkPanel editor={editor} />}
          {/* A board has its metal on the front. */}
          {inside.side === 'front' ? <SheetFinishPanel editor={editor} playhead={props.playhead} /> : null}
          <WearPanel editor={editor} />
          <FoldPanel editor={editor} playhead={props.playhead} onFold={props.onFold} />
        </>
      ) : null}
      {tab === 'overlays' ? (
        <>
          <GraphicsPanel key={`${props.tool} sheets`} {...props} graphic={graphic} only={SHEETS} boards={finished ? (replaces) => <AcrylicSheets editor={editor} replaces={replaces} onAdded={onSelect} /> : undefined} />
          {finished ? <FilmPanel editor={editor} /> : null}
          {finished ? <DropsPanel editor={editor} /> : null}
          <GraphicsPanel key={`${props.tool} stickers`} {...props} graphic={graphic} only={STICKERS} />
          {finished ? <SheetsPanel editor={editor} onAdded={onSelect} /> : null}
        </>
      ) : null}
      {tab === 'layers' ? <LayersPanel editor={editor} selected={selected} onSelect={onSelect} /> : null}
    </FieldRows>
  )
}

const isPiece = (id: string) => !!tools.find((tool) => tool.id === id)?.piece

interface GraphicsPanelProps extends Pick<LibraryProps, 'tool' | 'onAdd' | 'onDrawing' | 'onSwap'> {
  /** The chosen graphic, which a pick draws anew. */
  graphic?: GraphicElement
  /** These tools alone, in this order, without shapes and search. */
  only?: readonly ToolGroup[]
  /** The kinds of acrylic, among the boards; one picked takes the place of the element `replaces`. */
  boards?: (replaces?: string) => ReactNode
}

export function GraphicsPanel({ graphic, only, boards, tool: wanted, onAdd, onDrawing, onSwap }: GraphicsPanelProps) {
  const compact = useCompact()
  const { t, tool: localize } = useI18n()
  const [query, setQuery] = useState('')
  /** Whether the next pick adds a graphic although one is chosen. Of some things a page takes several, so there it does unless asked not to. */
  const several = !!tools.find(({ id }) => id === graphic?.tool)?.piece?.many
  const [other, setOther] = useState(false)
  const adding = several !== other
  const asked = query.trim().toLowerCase()
  /** What lies over the poster has a tab of its own in a window; a search finds it here too. */
  const here = (tool: string) => (only ? only.some(({ tools }) => tools.includes(tool)) : compact || !OVERLAY_TOOLS.includes(tool))
  const swapping = graphic && !adding && here(graphic.tool) ? graphic : undefined
  // What the chosen graphic can turn into first, else what lies on the page: it is looked for as a thing and not by a tool's name.
  const first = swapping ? isPiece(swapping.tool) : true
  const ordered = [...TOOL_CATALOG].sort((a, b) => Number(isPiece(b.toolId) === first) - Number(isPiece(a.toolId) === first))
  const sections = (only ? TOOL_CATALOG.filter(({ toolId }) => here(toolId)) : ordered.filter(({ toolId }) => asked || here(toolId))).flatMap(({ toolId }) => {
    const source = tools.find(({ id }) => id === toolId)
    if (!source) return []
    const tool = localize(source)
    const presets = picturePresets(tool)
    if (!asked || [toolId, source.name, tool.name].some((name) => name.toLowerCase().includes(asked))) return [{ tool, presets }]
    const named = presets.filter(({ label }) => label.toLowerCase().includes(asked))
    return named.length ? [{ tool, presets: named }] : []
  })
  const shown: (Pick<ToolSectionProps, 'name' | 'note' | 'lead' | 'items'> & { id: string })[] = only
    ? only.map(({ name, note, tools: ids }) => {
        const parts = ids.flatMap((id) => sections.filter(({ tool }) => tool.id === id))
        return { id: ids[0], name: name ? t(`page.overlay.${name}`) : parts[0].tool.name, note: note && t(`page.overlay.${note}.note`), lead: name === 'board' ? boards?.(swapping && isPiece(swapping.tool) ? swapping.id : undefined) : undefined, items: firstOfEach(parts.map(itemsOf)) }
      })
    : sections.map((part) => ({ id: part.tool.id, name: part.tool.name, items: itemsOf(part) }))
  const shapesAsked = !asked || t('page.library.shapes').toLowerCase().includes(asked)
  const shapes = only ? [] : SHAPE_IDS.filter((shape) => shapesAsked || t(`page.shape.${shape}`).toLowerCase().includes(asked))
  const status = (tool: string, preset: ToolPreset): PresetStatus => {
    if (!graphic || graphic.tool !== tool || graphic.preset !== preset.id) return undefined
    return Object.keys(graphic.parameters ?? {}).some((key) => key !== PALETTE_PARAMETER) ? 'edited' : 'current'
  }
  const graphicTool = graphic && here(graphic.tool) && sections.find(({ tool }) => tool.id === graphic.tool)?.tool
  return (
    <div className="library-panel">
      {only ? null : <SearchField size={compact ? 'md' : 'sm'} variant="filled" placeholder={t('page.library.search')} aria-label={t('page.library.search')} clearLabel={t('page.library.searchClear')} value={query} onValueChange={setQuery} />}
      {shapes.length ? <ShapesSection shapes={shapes} all={!!asked} onAdd={onAdd} onDrawing={onDrawing} /> : null}
      {graphic && graphicTool ? (
        <div className="library-aim">
          <p>{swapping ? t('page.library.swaps', { name: graphicTool.name }) : t('page.library.adds')}</p>
          <Button variant="ghost" tone="muted" size={compact ? 'sm' : 'xs'} edge="end" onClick={() => setOther(!other)}>
            {swapping ? <Plus aria-hidden /> : null}
            {swapping ? t('page.library.add') : t('page.library.swap')}
          </Button>
        </div>
      ) : null}
      {shown.map(({ id, ...section }) => (
        <ToolSection
          key={id}
          {...section}
          all={!!asked}
          wanted={section.items.some(({ tool }) => tool.id === wanted)}
          chosen={graphic}
          swapping={swapping}
          status={({ tool, preset }) => status(tool.id, preset)}
          onPick={({ tool, preset }) => {
            // A sticker beside a chosen picture is one more thing on the page, not another picture.
            if (swapping && isPiece(swapping.tool) === !!tool.piece) onSwap(tool.id, preset.id)
            else onAdd({ kind: 'graphic', tool: tool.id, preset: preset.id })
            setOther(false)
          }}
        />
      ))}
      {sections.length || shapes.length ? null : <p className="library-none">{t('search.empty')}</p>}
    </div>
  )
}

interface ToolItem {
  tool: ToolDefinition
  preset: ToolPreset
}

const itemsOf = ({ tool, presets }: { tool: ToolDefinition; presets: ToolPreset[] }): ToolItem[] => presets.map((preset) => ({ tool, preset }))

/** All of them in order, with one of each further tool in the row that shows before "All". */
function firstOfEach([items, ...others]: ToolItem[][]): ToolItem[] {
  const own = FIRST - others.length
  return [...items.slice(0, own), ...others.flatMap((other) => other.slice(0, 1)), ...items.slice(own), ...others.flatMap((other) => other.slice(1))]
}

interface ToolSectionProps {
  name: string
  /** What this kind of thing is for. */
  note?: string
  /** The kinds of acrylic, before the presets; then each of the two has its name. */
  lead?: ReactNode
  items: ToolItem[]
  /** Every preset shows: these are what a search found. */
  all: boolean
  wanted: boolean
  /** The chosen graphic, whichever tool's it is. */
  chosen?: GraphicElement
  /** It, when a pick draws it anew and so keeps its photo. */
  swapping?: GraphicElement
  status: (item: ToolItem) => PresetStatus
  onPick: (item: ToolItem) => void
}

function ToolSection({ name, note, lead, items, all, wanted, chosen, swapping, status, onPick }: ToolSectionProps) {
  const { t } = useI18n()
  const [opened, setOpened] = useState(wanted)
  const section = useRef<HTMLElement>(null)
  // The preset in use is never behind "All".
  const hidden = items.findIndex(({ tool, preset }) => tool.id === chosen?.tool && preset.id === chosen.preset) >= FIRST
  const open = all || opened || hidden
  const current = wanted || items.some(({ tool }) => tool.id === chosen?.tool)
  useEffect(() => {
    if (current) section.current?.scrollIntoView({ block: 'nearest' })
  }, [current])
  return (
    <section className="library-section" ref={section} aria-label={name}>
      <SectionHead name={name} open={open} onToggle={all || hidden || items.length <= FIRST ? undefined : () => setOpened(!opened)} />
      {note ? <p className="library-note">{note}</p> : null}
      {lead ? (
        <>
          <h3 className="library-section__part">{t('page.overlay.acrylic')}</h3>
          <p className="library-note">{t('page.overlay.acrylic.note')}</p>
          {lead}
          <h3 className="library-section__part">{items[0]?.tool.name}</h3>
        </>
      ) : null}
      <div className="library-grid">
        {(open ? items : items.slice(0, FIRST)).map(({ tool, preset }) => {
          // A sticker is not drawn anew as a picture, nor a picture as a sticker: such a pick starts with its own photo.
          const from = swapping && showsOwnPhoto(tool.id) && isPiece(swapping.tool) === !!tool.piece ? swapping : undefined
          return (
            <Hint key={`${tool.id}/${preset.id}`} label={preset.label}>
              <PresetCard tool={tool} preset={preset} status={status({ tool, preset })} photo={from && givenPhoto(from, tool.id)} onPick={() => onPick({ tool, preset })} onDragStart={(event) => carryItem(event.dataTransfer, { kind: 'graphic', tool: tool.id, preset: preset.id, inputs: from && givenInputs(from, tool.id) })} />
            </Hint>
          )
        })}
      </div>
    </section>
  )
}

function TextsPanel({ onAdd }: Pick<LibraryProps, 'onAdd'>) {
  const { t } = useI18n()
  return (
    <div className="library-panel">
      <div className="library-texts">
        {TEXT_STYLES.map((style) => (
          <MediaTile
            key={style.id}
            size="sm"
            aspectRatio={4 / 3}
            media={<TextSample of={style} />}
            label={t(style.label)}
            onActivate={() => onAdd({ kind: 'text', style: style.id })}
            draggable
            onDragStart={(event) => carryItem(event.dataTransfer, { kind: 'text', style: style.id })}
          />
        ))}
      </div>
    </div>
  )
}

function PhotosPanel({ editor, uploads, graphic, onPhoto }: LibraryProps & { graphic?: GraphicElement }) {
  const { t, sample: sampleName, tool: localize } = useI18n()
  const picker = useRef<HTMLInputElement>(null)
  const holder = photoHolder(editor.page, graphic?.id)
  const input = holder && photoInput(holder.tool)
  const tool = tools.find(({ id }) => id === holder?.tool)
  const own = input ? holder.inputs?.[input] : undefined
  const chosen = tools.find(({ id }) => id === graphic?.tool)
  const current = tool && input ? (own && typeof own !== 'string' ? photoKey(own) : (tool.presets.find(({ id }) => id === holder?.preset)?.inputs[input] ?? '')) : ''
  const photos = [...uploads.list, ...SAMPLE_IMAGES.map(({ key, label, thumb }) => ({ key, label: sampleName(key, label), href: `${import.meta.env.BASE_URL}${thumb}` }))]
  return (
    <div className="library-panel">
      <Button variant="secondary" size="sm" loading={uploads.busy} onClick={() => picker.current?.click()}>
        <Upload aria-hidden />
        {t('page.library.upload')}
      </Button>
      {/* eslint-disable-next-line atom63/no-raw-control -- the browser's file picker; the button above opens it */}
      <input
        ref={picker}
        type="file"
        hidden
        accept={UPLOAD_ACCEPT}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void uploads.add(file).then((key) => key && onPhoto(key))
        }}
      />
      {uploads.error ? (
        <p className="library-none" role="alert">
          {t('upload.failed', { error: uploads.error })}
        </p>
      ) : null}
      <p className="library-note">{holder && chosen ? t(holder.id === graphic?.id ? 'page.library.photoSwaps' : 'page.library.photoUnder', { name: localize(chosen).name }) : t('page.library.photoAdds')}</p>
      <div className="library-grid">
        {photos.map(({ key, label, href }) => (
          <MediaTile key={key} size="sm" media={<img src={href} alt="" loading="lazy" draggable={false} />} label={label} pressed={key === current} onPressedChange={() => onPhoto(key)} />
        ))}
      </div>
    </div>
  )
}

function ArrangePanel({ editor, clearing }: Pick<LibraryProps, 'editor' | 'clearing'>) {
  return (
    <>
      {isFinished(editor.inside) ? <GeneratePanel editor={editor} clearing={clearing} /> : null}
      <GridPanel editor={editor} />
    </>
  )
}

const GRID_ROWS = ['columns', 'rows', 'margin', 'gutter', 'bleed'] as const

/** The columns and rows the frames are measured in, and the margin round them; of `part` only its own, as sliders. */
export function GridPanel({ editor, part }: { editor: LayoutEditor; part?: GridPart }) {
  const { t } = useI18n()
  const { page, resolved, edit } = editor
  if (!resolved) return null
  const { grid, canvas } = resolved
  const set = (key: keyof PageGridSettings) => (value: number) => edit(regrid(canvas, { ...page.grid, [key]: value }), `grid:${key}`)
  if (part) {
    const keys: readonly (keyof PageGridSettings)[] = GRID_PARTS[part]
    const back = Object.fromEntries(Object.entries(page.grid ?? {}).filter(([key]) => !keys.includes(key as keyof PageGridSettings)))
    return (
      <Section title={t(`phone.tool.${part}`)} action={<Reset label={t('page.reset')} shown={keys.some((key) => page.grid?.[key] !== undefined)} onClick={() => edit(regrid(canvas, Object.keys(back).length ? back : undefined))} />}>
        {keys.map((key) => (
          <SliderField key={key} id={`layout-${key}`} label={t(`page.${key}`)} name={t(`page.${key}`)} min={GRID_RANGES[key][0]} max={GRID_RANGES[key][1]} step={1} value={grid[key]} home={key === 'rows' ? undefined : GRID_DEFAULTS[key]} onChange={set(key)} />
        ))}
        {part === 'bleed' ? <p className="layout-generate__note">{t('page.bleed.hint')}</p> : null}
      </Section>
    )
  }
  return (
    <Section title={t('page.grid')} action={<Reset label={t('page.gridReset', { columns: GRID_DEFAULTS.columns })} shown={!!page.grid} onClick={() => edit(regrid(canvas, undefined))} />}>
      {GRID_ROWS.map((key) => (
        <NumberRow key={key} id={`layout-${key}`} label={t(`page.${key}`)} value={grid[key]} range={GRID_RANGES[key]} onChange={set(key)} />
      ))}
    </Section>
  )
}

export function PalettesPanel({ editor: { page, edit, preview } }: { editor: LayoutEditor }) {
  const { tool } = useI18n()
  const set = (palette: string) => (now: AxisPage) => ({ ...now, palette })
  return (
    <div className="library-panel">
      <div className="library-palettes" onPointerLeave={() => preview()}>
        {pagePalettes(tools.map(tool)).map(({ id, label, roles }) => (
          <MediaTile key={id} size="sm" aspectRatio={3 / 2} label={label} pressed={id === (page.palette ?? DEFAULT_PALETTE)} onPressedChange={() => edit(set(id))} onPointerEnter={() => preview(set(id))} media={<PalettePicture roles={roles} />} />
        ))}
      </div>
    </div>
  )
}

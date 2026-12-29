import { Button, Popover, PopoverContent, PopoverTrigger } from '@atom63/ui-react'
import { Dices, Grid3x3, Magnet, VectorSquare } from 'lucide-react'
import { useMemo, useRef } from 'react'
import { SelectField } from '../components/fields'
import { Hint } from '../components/Hint'
import { useI18n } from '../i18n/context'
import type { ResolvedElement } from '../page/types'
import { FLAT } from '../shape/warp'
import { RATIO_IDS, RATIO_SIZES, type RatioId } from '../tools/ratios'
import { frameCount, snapTime } from '../tools/timeline'
import { patchElement, type ElementPatch } from './document'
import { PaletteChooser } from './PaletteChooser'
import { PhotoCut } from './PhotoCut'
import { PhotoPicker, type Uploads } from './PhotoPicker'
import { canPull, isPulled, setCorners } from './moves'
import { useFrame, type Playhead } from './playhead'
import { regrid } from './regrid'
import { ShapeLook } from './ShapeLook'
import { TextLook } from './TextLook'
import { SheetLook } from './SheetLook'
import { useGraphic, type Graphic } from './useGraphic'
import type { LayoutEditor } from './useLayoutEditor'
import { WordsField } from './WordsField'

type Text = Extract<ResolvedElement, { kind: 'text' }>

export interface ElementControlsProps {
  editor: LayoutEditor
  playhead: Playhead
  element: ResolvedElement
  uploads: Uploads
  /** The chosen text's words are open for typing. */
  wording: boolean
  onWording: (open: boolean) => void
  /** The chosen shape's corners are up for pulling. */
  pulling: boolean
  onPulling: (on: boolean) => void
}

/** What is most often changed on an element of its kind. */
export function ElementControls({ element, ...props }: ElementControlsProps) {
  const { id, kind } = element
  if (kind === 'text') return <TextControls key={id} {...props} element={element} />
  if (kind === 'shape') return <ShapeControls key={id} {...props} id={id} />
  if (kind === 'sheet') return <SheetLook key={id} bare editor={props.editor} element={element} />
  return <GraphicControls key={id} {...props} element={element} />
}

/** The page's shape. */
export function RatioField({ editor: { page, resolved, edit } }: { editor: Pick<LayoutEditor, 'page' | 'resolved' | 'edit'> }) {
  const { t } = useI18n()
  if (!resolved) return null
  return (
    <SelectField
      bare
      id="layout-canvas"
      label={t('page.ratio')}
      value={resolved.canvas}
      options={RATIO_IDS.map((ratio) => ({ value: ratio, label: t('editor.ratioOption', { ratio, ...RATIO_SIZES[ratio] }), proportion: RATIO_SIZES[ratio].width / RATIO_SIZES[ratio].height }))}
      // The rows follow the new page unless they were set by hand.
      onChange={(value) => edit(regrid(value as RatioId, page.grid))}
    />
  )
}

interface GuidesToggleProps {
  guides: boolean
  onGuides: (on: boolean) => void
}

export function GuidesToggle({ guides, onGuides }: GuidesToggleProps) {
  const { t } = useI18n()
  return (
    <Hint label={t('page.guides')} keys="G">
      <Button variant={guides ? 'secondary' : 'ghost'} tone={guides ? undefined : 'muted'} size="icon-sm" aria-pressed={guides} aria-label={t('page.guides')} onClick={() => onGuides(!guides)}>
        <Grid3x3 aria-hidden />
      </Button>
    </Hint>
  )
}

/** Whether a drag keeps to the grid. */
export function SnapToggle({ snapping, onSnapping }: { snapping: boolean; onSnapping: (on: boolean) => void }) {
  const { t } = useI18n()
  return (
    <Hint label={t('page.snapping')} keys="S">
      <Button variant={snapping ? 'secondary' : 'ghost'} tone={snapping ? undefined : 'muted'} size="icon-sm" aria-pressed={snapping} aria-label={t('page.snapping')} onClick={() => onSnapping(!snapping)}>
        <Magnet aria-hidden />
      </Button>
    </Hint>
  )
}

function TextControls({ editor, element: { id, text }, wording, onWording }: Pick<ElementControlsProps, 'editor' | 'wording' | 'onWording'> & { element: Text }) {
  const { t } = useI18n()
  const { edit, preview, resolved, layers } = editor
  const patch = (fields: ElementPatch, touched?: string) => edit((now) => patchElement(now, id, fields), touched && `${id}:${touched}`)
  const trigger = useRef<HTMLButtonElement>(null)
  const box = layers.find((layer) => layer.id === id)?.box
  const [top, foot] = box ? [box.y, box.y + box.h] : [0, 0]
  /** The bar and the text on the page as one: the field opens clear of both, and follows as the text grows. */
  const clear = useMemo(
    () => ({
      getBoundingClientRect() {
        const bar = trigger.current!.closest('.element-bar')!.getBoundingClientRect()
        const drawn = document.querySelector(`.layout-canvas__svg [data-element="${CSS.escape(id)}"]`)?.getBoundingClientRect()
        if (!drawn?.width) return bar
        const [y, end] = [Math.min(bar.top, drawn.top), Math.max(bar.bottom, drawn.bottom)]
        return new DOMRect(bar.x, y, bar.width, end - y)
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `top` and `foot` say that the text stands elsewhere
    [id, top, foot],
  )
  return (
    <>
      <Popover open={wording} onOpenChange={onWording}>
        <PopoverTrigger render={<Button ref={trigger} variant="outline" size="sm" className="element-bar__words" aria-label={`${t('page.words')}: ${text.text}`} />}>
          <span className="layout-photo__name">{text.text.replace(/\s+/g, ' ')}</span>
        </PopoverTrigger>
        <PopoverContent
          side="bottom"
          align="start"
          anchor={clear}
          className="element-bar__typing"
          // What is typed first takes the place of the words that are there.
          onFocus={({ target }) => {
            if (target instanceof HTMLTextAreaElement) target.select()
          }}
        >
          <WordsField id="layout-text" editor={editor} element={id} text={text.text} />
        </PopoverContent>
      </Popover>
      <TextLook bare id="bar" text={text} palette={resolved!.palette} onChange={patch} onPreview={(fields) => preview(fields && ((now) => patchElement(now, id, fields)))} />
    </>
  )
}

function ShapeControls({ editor, id, playhead, pulling, onPulling }: Pick<ElementControlsProps, 'editor' | 'playhead' | 'pulling' | 'onPulling'> & { id: string }) {
  const { t } = useI18n()
  const { timeline } = editor.resolved!
  const at = snapTime(timeline, useFrame(playhead) / frameCount(timeline))
  return (
    <>
      <ShapeLook bare id="bar" editor={editor} shape={id} />
      {canPull(timeline, id) ? (
        <Hint label={t('page.corners.pullHint')}>
          <Button variant={pulling ? 'secondary' : 'ghost'} tone={pulling ? undefined : 'muted'} size="sm" aria-pressed={pulling} onClick={() => onPulling(!pulling)}>
            <VectorSquare aria-hidden />
            {t('page.corners.pull')}
          </Button>
        </Hint>
      ) : null}
      {pulling && isPulled(timeline, id, at) ? (
        <Button variant="ghost" tone="muted" size="sm" onClick={() => editor.edit((now) => setCorners(now, timeline, id, FLAT, at))}>
          {t('page.corners.reset')}
        </Button>
      ) : null}
    </>
  )
}

function GraphicControls({ editor, element, uploads, playhead }: Pick<ElementControlsProps, 'editor' | 'uploads' | 'playhead'> & { element: Graphic }) {
  const { t } = useI18n()
  const { config } = element
  const graphic = useGraphic(editor, element, playhead)
  const { tool, palette } = graphic
  const photo = tool.inputs.find((input) => input.kind === 'image')
  return (
    <>
      {tool.seedless ? null : (
        <Hint label={t('page.reshuffleHint')}>
          <Button variant="outline" size="icon-sm" aria-label={t('tool.reshuffle')} onClick={graphic.reshuffle}>
            <Dices aria-hidden />
          </Button>
        </Hint>
      )}
      {photo?.kind === 'image' ? <PhotoPicker input={photo} config={config} graphic={graphic} uploads={uploads} side="bottom" /> : null}
      <PhotoCut editor={editor} element={{ id: element.id, tool: config.tool.id }} />
      <PaletteChooser boxed id="bar-palette" palette={palette} />
    </>
  )
}

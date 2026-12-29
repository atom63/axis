import { Button, Collapsible, CollapsibleContent, CollapsibleTrigger } from '@atom63/ui-react'
import { ChevronLeft, ChevronRight, ClipboardPaste, LayoutTemplate, SquareDashed, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SelectField, TextareaField, TextField } from '../components/fields'
import { useI18n } from '../i18n/context'
import { LAYOUT_LOOKS, LAYOUT_STYLES, type ClearArea, type LayoutLook, type LayoutStyle, type LayoutText, type PageLayout } from '../page/types'
import { tools } from '../tools'
import { fetchToolAsset } from '../tools/assets'
import { completeOutlines } from '../tools/outlines'
import { loadFaces } from '../tools/layout/face'
import { loadPhrases } from '../tools/layout/phrases'
import { nextPaint } from '../lib/nextPaint'
import { isGraphic } from './document'
import { generateFaces, generateLayout, groundOf, needsCover, readLayoutFrom, type Pixels } from './generate'
import { splitCopy } from '../tools/layout/splitCopy'
import type { LayoutEditor } from './useLayoutEditor'
import { picturePixels } from './usePagePictures'

/** The list without one of it; an empty one is none. */
const without = <T,>(list: T[], index: number) => (list.length > 1 ? list.filter((_, i) => i !== index) : undefined)

const NO_PICTURE = '__none'
const NO_LOOK = 'none'
/** How many arrangements each generated layout is one of: known for this visit only, and right after an undo. */
const counts = new WeakMap<PageLayout, number>()

/** The areas the generated words keep out of are framed on the canvas, which the page has in hand. */
export interface Clearing {
  /** The next drag on the canvas frames one. */
  on: boolean
  toggle: (add: (area: ClearArea) => void) => void
  /** The canvas shows them for as long as the panel is there. */
  onShown: (shown: boolean) => void
}

/** The page's words and picture, and the buttons that have the layout engine arrange them. */
export function GeneratePanel({ editor, clearing }: { editor: LayoutEditor; clearing: Clearing }) {
  const { t, tool: localize } = useI18n()
  const { page, resolved, layers, pictures, errors, edit, arranging, setArranging } = editor
  /** The run whose picture is still being drawn: the button that began it turns until that is there. */
  const [pressed, setPressed] = useState<{ step?: number }>()
  const [problem, setProblem] = useState<string>()
  /** Copy pasted in one piece, while it is there to be sorted. */
  const [copy, setCopy] = useState<string>()
  const { onShown } = clearing
  useEffect(() => {
    onShown(true)
    return () => onShown(false)
  }, [onShown])
  const latest = useRef(editor)
  useEffect(() => {
    latest.current = editor
  })
  const pixels = useRef<{ key: string; pixels?: Pixels }>(undefined)
  if (!resolved) return null

  const layout = resolved.layout ?? readLayoutFrom(resolved, layers)
  const set = (fields: Partial<PageLayout>, touched?: string) => {
    setProblem(undefined)
    edit((now) => ({ ...now, layout: { ...layout, ...fields } }), touched)
  }
  const field = (part: LayoutText) => ({ id: `layout-generate-${part}`, label: t(`page.generate.${part}`), value: layout[part] ?? '', onChange: (value: string) => set({ [part]: value }, `layout:${part}`) })
  const ground = groundOf(resolved)
  const graphics = page.elements.flatMap((element) => {
    const tool = isGraphic(element) ? tools.find((item) => item.id === element.tool) : undefined
    return tool && tool.id !== 'data-chart' && layout.made?.[element.id] !== 'look' && resolved.elements.some(({ id, frame }) => id === element.id && (frame || page.overrides?.[id]?.frame || id === ground)) ? [{ value: element.id, label: localize(tool).name }] : []
  })
  // Rows are written once: in the page's Data Chart where it has one, else with the words until there is one.
  const chart = page.elements.find((element) => isGraphic(element) && element.tool === 'data-chart')
  const style = layout.style ?? (chart ? 'dense' : 'plain')
  const shownChart = resolved.elements.find((element) => element.id === chart?.id)
  const rows = shownChart?.kind === 'graphic' ? (shownChart.config.texts.rows ?? '') : (layout.rows ?? '')
  const setRows = (value: string) => {
    if (!chart) return set({ rows: value }, 'layout:rows')
    setProblem(undefined)
    edit((now) => ({ ...now, elements: now.elements.map((element) => (element.id === chart.id && isGraphic(element) ? { ...element, inputs: { ...element.inputs, rows: value } } : element)) }), 'layout:rows')
  }
  const picture = graphics.some(({ value }) => value === layout.picture) ? layout.picture : undefined
  const waiting = !!picture && !pictures[picture] && !(picture in errors)
  if (pressed && !arranging && !waiting) setPressed(undefined)

  /** To the layout as it is once the drag has ended. */
  function addArea(area: ClearArea) {
    const { resolved: now, layers: placed } = latest.current
    if (!now) return
    const shown = now.layout ?? readLayoutFrom(now, placed)
    setProblem(undefined)
    edit((from) => ({ ...from, layout: { ...shown, clear: [...(shown.clear ?? []), area] } }))
  }

  /** Arranges the page: `step` arrangements on from the one it shows, or, with none given, with the words as they are now. */
  async function run(step?: number) {
    setArranging({ step })
    setPressed({ step })
    setProblem(undefined)
    try {
      // Arranging holds the page up: the button and the canvas say so first.
      await nextPaint()
      await loadFaces(generateFaces({ ...latest.current.page, layout }), fetchToolAsset, `${Object.values(layout).filter((value) => typeof value === 'string').join('')}${rows}`)
      await completeOutlines()
      // Chinese titles break between words.
      await loadPhrases()
      const shown = picture ? latest.current.pictures[picture] : undefined
      const cover = needsCover(layout)
      const key = `${shown?.key}|${cover}`
      if (shown && pixels.current?.key !== key) pixels.current = { key, pixels: await picturePixels(shown, cover) }
      const now = latest.current
      if (!now.resolved) return
      const source = { ...now.page, layout: now.resolved.layout ?? layout }
      const from = source.layout.pick ?? 1
      const at = (pick: number) => generateLayout(source, { ...now.resolved!, layout: source.layout }, now.layers, pick, shown && pixels.current?.pixels)
      let next = at(from + (step ?? 0))
      // Asked again with nothing changed: the next one.
      if (step === undefined && 'page' in next && JSON.stringify(next.page.elements) === JSON.stringify(now.page.elements)) next = at(from + 1)
      if ('refused' in next) {
        setProblem(t(`page.generate.refused.${next.refused}`, { text: next.missing ?? '' }))
        return
      }
      counts.set(next.page.layout!, next.count)
      now.open(next.page)
    } catch (error) {
      setProblem(t('page.generate.failed', { error: error instanceof Error ? error.message : String(error) }))
    } finally {
      setArranging(undefined)
    }
  }

  const count = page.layout && counts.get(page.layout)
  const at = arranging ?? (waiting ? pressed : undefined)
  const turns = (step?: number) => {
    const loading = !!at && at.step === step
    return { loading, disabled: !loading && (!!arranging || waiting) }
  }
  return (
    <section className="parameter-panel" aria-label={t('page.generate')}>
      <div className="parameter-panel__header">
        <h2>{t('page.generate')}</h2>
      </div>
      <div className="parameter-list">
        <SelectField
          id="layout-generate-style"
          label={t('page.generate.style')}
          value={style}
          options={LAYOUT_STYLES.map((value) => ({ value, label: t(`page.generate.style.${value}`) }))}
          onChange={(value) => set({ style: value as LayoutStyle, pick: undefined })}
        />
        <SelectField
          id="layout-generate-look"
          label={t('page.generate.look')}
          value={layout.look ?? NO_LOOK}
          options={([NO_LOOK, ...LAYOUT_LOOKS] as const).map((value) => ({ value, label: t(`page.generate.look.${value}`) }))}
          onChange={(value) => set({ look: value === NO_LOOK ? undefined : (value as LayoutLook), pick: undefined })}
        />
        <Collapsible className="layout-generate__copy" open={copy !== undefined} onOpenChange={(open) => setCopy(open ? '' : undefined)}>
          <CollapsibleTrigger render={<Button variant="outline" size="sm" />}>
            <ClipboardPaste aria-hidden />
            {t('page.generate.copy')}
          </CollapsibleTrigger>
          <CollapsibleContent className="layout-generate__copy">
            <TextareaField id="layout-generate-copy" label={t('page.generate.copy.text')} value={copy ?? ''} onChange={setCopy} maxRows={10} />
            <Button
              size="sm"
              disabled={!copy?.trim()}
              onClick={() => {
                set(splitCopy(copy ?? ''))
                setCopy(undefined)
              }}
            >
              {t('page.generate.copy.split')}
            </Button>
            <p className="layout-generate__note">{t('page.generate.copy.hint')}</p>
          </CollapsibleContent>
        </Collapsible>
        <TextareaField {...field('title')} maxRows={3} />
        <TextField {...field('subtitle')} />
        <TextField {...field('meta')} />
        <TextareaField {...field('body')} />
        {style === 'dense' ? <TextareaField id="layout-generate-rows" label={t('page.generate.rows')} value={rows} onChange={setRows} /> : null}
        {graphics.length ? (
          <SelectField
            id="layout-generate-picture"
            label={t('page.generate.picture')}
            value={picture ?? NO_PICTURE}
            options={[...graphics, { value: NO_PICTURE, label: t('page.generate.noPicture') }]}
            onChange={(value) => set({ picture: value === NO_PICTURE ? undefined : value })}
          />
        ) : null}
        <div className="layout-generate__areas">
          <Button variant="outline" size="sm" aria-pressed={clearing.on} onClick={() => clearing.toggle(addArea)}>
            <SquareDashed aria-hidden />
            {t(clearing.on ? 'page.generate.clear.cancel' : 'page.generate.clear')}
          </Button>
          {layout.clear?.length ? (
            <ul>
              {layout.clear.map(({ of }, index) => (
                <li key={index}>
                  <span className="layout-generate__note">{t(of ? 'page.generate.clear.onPicture' : 'page.generate.clear.area', { number: index + 1 })}</span>
                  <Button variant="ghost" tone="muted" size="icon-sm" aria-label={t('page.generate.clear.remove', { number: index + 1 })} onClick={() => set({ clear: without(layout.clear!, index) })}>
                    <X aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="layout-generate">
          <Button size="sm" className="layout-generate__run" {...turns()} onClick={() => void run()}>
            <LayoutTemplate aria-hidden />
            {t('page.generate.run')}
          </Button>
          {layout.pick ? (
            <>
              <Button variant="ghost" tone="muted" size="icon-sm" aria-label={t('page.generate.previous')} {...turns(-1)} onClick={() => void run(-1)}>
                <ChevronLeft aria-hidden />
              </Button>
              <span className="layout-generate__at" role="status">
                {count ? t('page.generate.of', { pick: layout.pick, count }) : t('page.generate.at', { pick: layout.pick })}
              </span>
              <Button variant="ghost" tone="muted" size="icon-sm" aria-label={t('page.generate.next')} {...turns(1)} onClick={() => void run(1)}>
                <ChevronRight aria-hidden />
              </Button>
            </>
          ) : null}
        </div>
        <p className="layout-generate__note" role={problem ? 'alert' : undefined} data-problem={problem ? '' : undefined}>
          {problem ?? t('page.generate.hint')}
        </p>
      </div>
    </section>
  )
}

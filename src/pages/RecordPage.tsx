import { Button, LoadingRegion, SegmentedControl, Slider, toast } from '@atom63/ui-react'
import { AppView } from '@atom63/ui-react/layout'
import { ArrowLeft, ChevronLeft, Disc3, Download, Pause, RotateCcw } from 'lucide-react'
import { useShown } from '../hooks/useShown'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { SelectField, SwitchField } from '../components/fields'
import { FieldRows } from '../components/fieldRows'
import { FitScroll } from '../components/FitScroll'
import { Hint } from '../components/Hint'
import { RecordStage, type RecordCamera } from '../components/mockup/RecordStage'
import { ImportInput } from '../components/mockup/ImportInput'
import { SideTile } from '../components/mockup/SideTile'
import { SwatchRow } from '../components/mockup/SwatchRow'
import { Opening } from '../components/Opening'
import { TopBar } from '../components/TopBar'
import { useCompact } from '../hooks/useCompact'
import { useCreditMark } from '../hooks/useCreditMark'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useI18n } from '../i18n/context'
import { markedPng } from '../io/export'
import { saveOut } from '../io/saveOut'
import { KindTile, KindTiles } from '../layout-editor/KindTiles'
import { addPage, pageContent } from '../layout-editor/pageStore'
import { Section } from '../layout-editor/rows'
import { usePages } from '../layout-editor/usePages'
import '../layout-editor/storage'
import { MINE_HREF, pageHref, RECORD_HREF, recordHref } from '../lib/routes'
import { countExport } from '../lib/stats'
import { groundColor, pressedFrom } from '../mockup/colors'
import { GROUNDS, keepLook, keepSideOf, keptLook, recordOf, type OtherSide, type RecordLook } from '../mockup/look'
import { pressingSwatch, PRESSINGS, SIDES, type SideId } from '../mockup/renderer'
import { FRAMES, LIGHTS, PULL_MAX, PULLED, VIEWS, type View } from '../mockup/scenes'
import { madeSide } from '../mockup/sidePages'
import { useSides } from '../mockup/useSides'
import { isAbort } from '../render/pool'
import type { AxisPage } from '../page/types'
import { RATIO_SIZES } from '../tools/ratios'

/** A page that only changes when what it holds does: another tab that writes any page has all of them read again. */
function useSame(page: AxisPage | undefined): AxisPage | undefined {
  const text = useMemo(() => page && JSON.stringify(page), [page])
  return useMemo(() => text && JSON.parse(text), [text])
}

/** A page of this browser as a vinyl record: it is the cover, and the rest is made from it until a hand puts something else there. */
export function RecordPage({ id, listed }: { id: string; listed: boolean }) {
  const { t } = useI18n()
  const compact = useCompact()
  // AppView has an aside from there on; in a smaller window the settings stand beside the picture in the main region.
  const wide = useMediaQuery('(min-width: 64rem)')
  const { pages, nameOf, importFile, actions } = usePages()
  const kept = pages.find((page) => page.id === id)
  const cover = useSame(kept && pageContent(kept))
  const name = cover ? nameOf(id) : ''

  const [look, setLook] = useState<RecordLook>(() => keptLook(id))
  // A file may still be on its way in when something else changes.
  const latest = useRef(look)
  function change(next: Partial<RecordLook>) {
    latest.current = { ...latest.current, ...next }
    setLook(latest.current)
    keepLook(id, latest.current)
  }

  const contentOf = (page: string | undefined) => {
    const other = page && pages.find((item) => item.id === page)
    return other ? pageContent(other) : undefined
  }
  const [backPage, aPage, bPage] = [useSame(contentOf(look.back)), useSame(contentOf(look.a)), useSame(contentOf(look.b))]
  const sides = useMemo(
    () => cover && { front: cover, back: backPage ?? madeSide('back', cover, name), a: aPage ?? madeSide('a', cover, name), b: bPage ?? madeSide('b', cover, name) },
    [cover, name, backPage, aPage, bPage],
  )
  const square = (cover?.canvas ?? '4:5') === '1:1'
  const { prints, tiles, colors, failed, late } = useSides(sides, !!look.fill)

  const pressed = useMemo((): [string, string, string] => pressedFrom(look.color ?? colors?.vinyl[0] ?? '#8d8a86', colors ?? { vinyl: [], main: '#8d8a86' }), [look.color, colors])
  const swatches = useMemo(() => Object.fromEntries(PRESSINGS.map((pressing) => [pressing, colors && pressingSwatch(pressing, pressed)])), [colors, pressed])

  const [pulled, setPulled] = useState<Partial<Record<View, number>>>({})
  const out = pulled[look.view] ?? PULLED[look.view]
  const [spinning, setSpinning] = useState(false)
  const [turned, setTurned] = useState(false)
  const [works, setWorks] = useState(true)
  const [made, setMade] = useState(0)
  const [mark, setMark] = useCreditMark()
  const camera = useRef<RecordCamera>(null)

  const [progress, setProgress] = useState<number>()
  const stop = useRef<AbortController>(undefined)
  useEffect(() => () => stop.current?.abort(), [])
  // The button under the focus gives way to another, which takes it.
  const exportRoom = useRef<HTMLSpanElement>(null)
  const saving = progress !== undefined
  const wasSaving = useRef(saving)
  useEffect(() => {
    if (wasSaving.current === saving) return
    wasSaving.current = saving
    if (document.activeElement === document.body) exportRoom.current?.querySelector('button')?.focus()
  }, [saving])

  useEffect(() => {
    const site = document.title
    document.title = `${name ? `${name} · ` : ''}${t('record.title')} | ATOM63`
    return () => {
      document.title = site
    }
  }, [name, t])

  async function save() {
    if (!camera.current) return
    const controller = new AbortController()
    stop.current = controller
    setProgress(0)
    try {
      const { width, height } = RATIO_SIZES[look.frame]
      const png = await camera.current.picture(width, height, setProgress, controller.signal)
      const file = `${name.replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 60)}.record.png`
      await saveOut(async (keep) => keep(mark ? await markedPng(png) : png, file), t, t('export.done.png', { width, height }))
      countExport('still')
    } catch (caught) {
      if (!isAbort(caught)) toast.error(t('page.exportFailed', { error: caught instanceof Error ? caught.message : String(caught) }))
    } finally {
      setProgress(undefined)
    }
  }

  const picker = useRef<HTMLInputElement>(null)
  /** The side a file is being chosen for. */
  const importing = useRef<SideId>('front')
  const shown = useShown()
  function bring(file: File) {
    // Another side may be chosen while this file is read.
    const side = importing.current
    void importFile(file, (page) => {
      if (shown.current) put(side, page)
    })
  }
  /** Another cover is another record, with a look of its own. */
  function put(side: SideId, page: string | undefined) {
    if (side !== 'front') change({ [side]: page })
    else if (page) window.location.assign(recordHref(page, listed))
  }

  /** To the page that is on a side; one made from the cover becomes a page of its own first. */
  function edit(side: OtherSide) {
    const own = look[side]
    if (own && contentOf(own)) return actions.show(own)
    const added = sides && addPage(sides[side], t(`record.${side}.of`, { name }))
    if (!added) return void toast.error(t('page.notKept'), { id: 'not-kept' })
    change({ [side]: added })
    keepSideOf(added, id)
    actions.show(added)
  }

  if (!cover)
    return (
      <AppView layout={compact ? 'phone' : 'window'} className="studio-shell">
        <div className="record-none">
          <p>{t('record.none')}</p>
          <Button variant="secondary" size="sm" render={<a href={MINE_HREF} />}>
            {t('record.none.mine')}
          </Button>
        </div>
      </AppView>
    )

  const others = pages.filter((page) => page.id !== id && pageContent(page)).sort((one, other) => other.at - one.at).map((page) => ({ id: page.id, name: nameOf(page.id) }))
  // A page made as a side is seen on its own cover's record.
  const covers = others.filter((page) => recordOf(page.id) === page.id)
  const ready = works && !!prints && !failed
  const frame = RATIO_SIZES[look.frame]

  const exportAction = saving ? (
    <span className="record-saving">
      <span role="status">{t('export.progress', { percent: Math.round(progress * 100) })}</span>
      <Button variant="secondary" size="sm" onClick={() => stop.current?.abort()}>
        {t('record.stop')}
      </Button>
    </span>
  ) : compact ? (
    <Button variant="ghost" tone="muted" size="icon" aria-label={t('export.png', { scale: 1 })} disabled={!ready || late} onClick={() => void save()}>
      <Download aria-hidden />
    </Button>
  ) : (
    <Button variant="primary" size="sm" disabled={!ready || late} onClick={() => void save()}>
      <Download aria-hidden />
      {t('record.export')}
    </Button>
  )

  const stage = (
    <div className="record-view">
      <div className="record-view__room">
        {works ? (
          // eslint-disable-next-line atom63/no-inline-style -- a runtime proportion, as a custom property
          <div className="record-view__frame" style={{ '--frame': frame.width / frame.height } as CSSProperties}>
            <RecordStage
              key={made}
              ref={camera}
              prints={prints}
              pressing={look.pressing}
              colors={pressed}
              ground={groundColor(look.ground, colors ?? { vinyl: pressed, main: pressed[0] })}
              light={look.light}
              view={look.view}
              out={out}
              spinning={spinning && !saving}
              label={t('record.label', { name })}
              onTurned={setTurned}
              onFail={() => setWorks(false)}
              onLost={() => setMade((now) => now + 1)}
            />
            {failed ? (
              <p className="record-view__note" role="alert">
                {failed === 'front' ? t('record.failed.front') : t('record.failed', { side: t(`record.${failed}`) })}
              </p>
            ) : (
              <LoadingRegion className="record-view__note" loading={!prints} fallback={<Opening label={t('record.opening')} />} />
            )}
            {turned && !saving ? (
              <div className="record-view__back">
                <Hint label={t('record.straighten')}>
                  <Button variant="raised" size={compact ? 'icon' : 'icon-sm'} aria-label={t('record.straighten')} onClick={() => camera.current?.straighten()}>
                    <RotateCcw aria-hidden />
                  </Button>
                </Hint>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="record-none">{t('record.unsupported')}</p>
        )}
      </div>
      {works ? (
        <div className="record-dock" inert={saving}>
          <SegmentedControl size={compact ? 'md' : 'sm'} aria-label={t('record.view')} value={look.view} onValueChange={(view) => change({ view: view as View })} items={VIEWS.map((value) => ({ value, label: t(`record.view.${value}`) }))} />
          <div className="record-dock__pull">
            <span id="record-pull">{t('record.pull')}</span>
            <Slider min={0} max={PULL_MAX} step={0.01} value={out} getThumbAriaLabel={() => t('record.pull')} onValueChange={(next) => setPulled({ ...pulled, [look.view]: next as number })} />
            <Button variant={spinning ? 'secondary' : 'ghost'} tone={spinning ? undefined : 'muted'} size="sm" aria-pressed={spinning} onClick={() => setSpinning(!spinning)}>
              {spinning ? <Pause aria-hidden /> : <Disc3 aria-hidden />}
              {t('record.spin')}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )

  const settings = (
    <FieldRows value>
      <div className="record-settings" inert={saving}>
        <Section title={t('record.sides')}>
          <div className="record-sides">
            {SIDES.map((side) => (
              <SideTile
                key={side}
                name={t(`record.${side}`)}
                picture={tiles[side]}
                round={side === 'a' || side === 'b'}
                onEdit={() => (side === 'front' ? actions.show(id) : edit(side))}
                pages={side === 'front' ? covers : others}
                page={side === 'front' ? undefined : look[side]}
                onPage={(page) => put(side, page)}
                onImport={() => {
                  importing.current = side
                  picker.current?.click()
                }}
              />
            ))}
          </div>
          <ImportInput ref={picker} onFile={bring} />
          {square ? null : <SwitchField id="record-fill" label={t('record.fill')} checked={!!look.fill} onChange={(fill) => change({ fill: fill || undefined })} />}
        </Section>
        <Section title={t('record.vinyl')}>
          <KindTiles>
            {PRESSINGS.map((pressing) => (
              <KindTile
                key={pressing}
                label={t(`record.pressing.${pressing}`)}
                pressed={look.pressing === pressing}
                onPressedChange={() => change({ pressing })}
                media={<span className="record-pressing">{swatches[pressing] ? <img src={swatches[pressing]} alt="" /> : null}</span>}
              />
            ))}
          </KindTiles>
          {colors && look.pressing !== 'black' ? (
            <SwatchRow label={t('record.color')} value={pressed[0]} options={colors.vinyl.map((color, index) => ({ value: color, color, label: t('record.color.nth', { number: index + 1 }) }))} onChange={(color) => change({ color })} />
          ) : null}
        </Section>
        <Section title={t('record.scene')}>
          <SelectField id="record-light" label={t('record.light')} value={look.light} options={LIGHTS.map((value) => ({ value, label: t(`record.light.${value}`) }))} onChange={(light) => change({ light: light as RecordLook['light'] })} />
          {colors ? <SwatchRow label={t('record.ground')} value={look.ground} options={GROUNDS.map((value) => ({ value, color: groundColor(value, colors), label: t(`record.ground.${value}`) }))} onChange={(ground) => change({ ground: ground as RecordLook['ground'] })} /> : null}
          <SelectField id="record-frame" label={t('record.frame')} value={look.frame} options={FRAMES.map((value) => ({ value, label: value }))} onChange={(next) => change({ frame: next as RecordLook['frame'] })} />
          <SwitchField id="record-mark" label={t('export.mark')} checked={mark} onChange={setMark} />
        </Section>
      </div>
    </FieldRows>
  )

  const back = listed ? { href: RECORD_HREF, label: t('record.return.list') } : { href: pageHref(id), label: t('record.return', { name }) }
  const inside = <FitScroll className="record-page__settings">{settings}</FitScroll>
  const exportButton = (
    <span ref={exportRoom} className="record-export">
      {exportAction}
    </span>
  )

  // One tree for every width: a window that changes its size keeps the record and a picture that is being saved.
  return (
    <AppView
      layout={compact ? 'phone' : 'window'}
      chrome={compact ? undefined : 'flush'}
      className={compact ? 'record-page record-page--phone' : 'studio-shell record-page'}
      topBar={
        compact ? (
          <div className="phone-bar phone-bar--page">
            <Button variant="ghost" tone="muted" size="icon" aria-label={back.label} render={<a href={back.href} />}>
              <ChevronLeft aria-hidden />
            </Button>
            <h1 className="phone-bar__title record-page__title">{t('record.title')}</h1>
            <div className="phone-bar__actions">{exportButton}</div>
          </div>
        ) : (
          <TopBar
            heading={`${name} · ${t('record.title')}`}
            crumb={
              <Button variant="ghost" tone="muted" size="sm" aria-label={back.label} render={<a href={back.href} />}>
                <ArrowLeft aria-hidden />
                <span className="page-name">{listed ? t('record.place') : name}</span>
              </Button>
            }
            action={exportButton}
          />
        )
      }
      aside={wide ? inside : undefined}
      asideLabel={t('page.settings')}
      asideWidth="21rem"
    >
      <div className="record-page__body" data-beside={(!compact && !wide) || undefined}>
        {stage}
        {wide ? null : inside}
      </div>
    </AppView>
  )
}

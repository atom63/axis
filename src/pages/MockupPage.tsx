import { Button, LoadingRegion, SegmentedControl, Slider, toast } from '@atom63/ui-react'
import { AppView } from '@atom63/ui-react/layout'
import { ArrowLeft, ChevronLeft, Disc3, Download, Pause, RotateCcw } from 'lucide-react'
import { useShown } from '../hooks/useShown'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { SelectField, SwitchField } from '../components/fields'
import { FieldRows } from '../components/fieldRows'
import { FitScroll } from '../components/FitScroll'
import { Hint } from '../components/Hint'
import { ImportInput } from '../components/mockup/ImportInput'
import { MockupKinds } from '../components/mockup/MockupKinds'
import { MockupStage, type MockupCamera } from '../components/mockup/MockupStage'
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
import { MINE_HREF, mockupHref, mockupsHref, pageHref } from '../lib/routes'
import { countExport } from '../lib/stats'
import { groundColor, pressedFrom } from '../mockup/colors'
import { choicesOf } from '../mockup/kind'
import { mockupKind } from '../mockup/kinds'
import { coverOf, keepKind, keepLook, keepSideOf, keptLook, kindOf, type MockupLook } from '../mockup/look'
import { plateSwatch } from '../mockup/renderer'
import { FRAMES, GROUNDS, LIGHTS } from '../mockup/scene'
import { tileOf } from '../mockup/tiles'
import { useSides } from '../mockup/useSides'
import { wordOf } from '../mockup/words'
import { isAbort } from '../render/pool'
import type { AxisPage } from '../page/types'
import { RATIO_SIZES } from '../tools/ratios'

/** A page that only changes when what it holds does: another tab that writes any page has all of them read again. */
function useSame(page: AxisPage | undefined): AxisPage | undefined {
  const text = useMemo(() => page && JSON.stringify(page), [page])
  return useMemo(() => text && JSON.parse(text), [text])
}

/** A page of this browser as a mockup: it is the cover, and the rest is made from it until a hand puts something else there. */
export function MockupPage({ id, as, listed }: { id: string; as?: string; listed: boolean }) {
  const { t } = useI18n()
  const compact = useCompact()
  // AppView has an aside from there on; in a smaller window the settings stand beside the picture in the main region.
  const wide = useMediaQuery('(min-width: 64rem)')
  const { pages, nameOf, importFile, actions } = usePages()
  const kept = pages.find((page) => page.id === id)
  const cover = useSame(kept && pageContent(kept))
  const name = cover ? nameOf(id) : ''

  const [kind] = useState(() => mockupKind(as) ?? kindOf(id))
  useEffect(() => keepKind(id, kind.id), [id, kind])
  const front = kind.sides[0].id
  const own = (path: string) => wordOf(kind.id, path)

  const [look, setLook] = useState<MockupLook>(() => keptLook(kind, id))
  // A file may still be on its way in when something else changes.
  const latest = useRef(look)
  function change(next: Partial<MockupLook>) {
    latest.current = { ...latest.current, ...next }
    setLook(latest.current)
    keepLook(kind, id, latest.current)
  }
  const choose = (choice: string, value: string) => change({ choices: { ...latest.current.choices, [choice]: value } })
  const setSide = (side: string, page: string | undefined) => change({ sides: Object.fromEntries(Object.entries({ ...latest.current.sides, [side]: page }).flatMap(([at, on]) => (on ? [[at, on]] : []))) })

  const contentOf = (page: string | undefined) => {
    const other = page && pages.find((item) => item.id === page)
    return other ? pageContent(other) : undefined
  }
  const { pages: sidePages, prints, drawn, colors, failed, late } = useSides(kind, { cover, name, own: Object.fromEntries(Object.entries(look.sides).map(([side, page]) => [side, contentOf(page)])), fill: !!look.fill })
  const shape = RATIO_SIZES[cover?.canvas ?? '4:5']
  const cut = kind.cut !== undefined && shape.width / shape.height !== kind.cut

  const parts = useMemo((): [string, string, string] => pressedFrom(look.color ?? colors?.strong[0] ?? '#8d8a86', colors ?? { strong: [], main: '#8d8a86' }), [look.color, colors])
  const plated = kind.choices.find((choice) => choice.id === kind.plate?.choice)
  const swatches = useMemo(() => Object.fromEntries((plated?.values ?? []).map((value, index) => [value, colors && plateSwatch(kind, index, parts)])), [kind, plated, colors, parts])
  const choices = choicesOf(kind, look.choices)

  const [moved, setMoved] = useState<Partial<Record<string, number>>>({})
  const amount = look.amount ?? moved[look.view] ?? kind.views[look.view].amount
  const [spinning, setSpinning] = useState(false)
  const [turned, setTurned] = useState(false)
  const [works, setWorks] = useState(true)
  const [made, setMade] = useState(0)
  const [mark, setMark] = useCreditMark()
  const camera = useRef<MockupCamera>(null)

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
    document.title = `${name ? `${name} · ` : ''}${t(wordOf(kind.id))} · ${t('mockup.title')} | ATOM63`
    return () => {
      document.title = site
    }
  }, [name, kind, t])

  async function save() {
    if (!camera.current) return
    const controller = new AbortController()
    stop.current = controller
    setProgress(0)
    try {
      const { width, height } = RATIO_SIZES[look.frame]
      const png = await camera.current.picture(width, height, setProgress, controller.signal)
      const file = `${name.replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 60)}.${kind.id}.png`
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
  const importing = useRef<string>(front)
  const shown = useShown()
  function bring(file: File) {
    // Another side may be chosen while this file is read.
    const side = importing.current
    void importFile(file, (page) => {
      if (shown.current) put(side, page)
    })
  }
  /** Another cover is another mockup, with a look of its own. */
  function put(side: string, page: string | undefined) {
    if (side !== front) setSide(side, page)
    else if (page) window.location.assign(mockupHref(page, kind.id, listed))
  }

  /** To the page that is on a side; one made from the cover becomes a page of its own first. */
  function edit(side: string) {
    const there = look.sides[side]
    if (there && contentOf(there)) return actions.show(there)
    const made = sidePages[side]
    // The cover's colours are not read yet.
    if (!made) return
    const added = addPage(made, t(own(`side.${side}.of`), { name }))
    if (!added) return void toast.error(t('page.notKept'), { id: 'not-kept' })
    setSide(side, added)
    keepSideOf(added, id)
    actions.show(added)
  }

  if (!cover)
    return (
      <AppView layout={compact ? 'phone' : 'window'} className="studio-shell">
        <div className="mockup-none">
          <p>{t('mockup.none')}</p>
          <Button variant="secondary" size="sm" render={<a href={MINE_HREF} />}>
            {t('mockup.none.mine')}
          </Button>
        </div>
      </AppView>
    )

  const others = pages.filter((page) => page.id !== id && pageContent(page)).sort((one, other) => other.at - one.at).map((page) => ({ id: page.id, name: nameOf(page.id) }))
  // A page made as a side is seen on its own cover's mockup.
  const covers = others.filter((page) => coverOf(page.id) === page.id)
  const ready = works && !!prints && !failed
  const frame = RATIO_SIZES[look.frame]

  const exportAction = saving ? (
    <span className="mockup-saving">
      <span role="status">{t('export.progress', { percent: Math.round(progress * 100) })}</span>
      <Button variant="secondary" size="sm" onClick={() => stop.current?.abort()}>
        {t('mockup.stop')}
      </Button>
    </span>
  ) : compact ? (
    <Button variant="ghost" tone="muted" size="icon" aria-label={t('export.png', { scale: 1 })} disabled={!ready || late} onClick={() => void save()}>
      <Download aria-hidden />
    </Button>
  ) : (
    <Button variant="primary" size="sm" disabled={!ready || late} onClick={() => void save()}>
      <Download aria-hidden />
      {t('mockup.export')}
    </Button>
  )

  const stage = (
    <div className="mockup-view">
      <div className="mockup-view__room">
        {works ? (
          // eslint-disable-next-line atom63/no-inline-style -- a runtime proportion, as a custom property
          <div className="mockup-view__frame" style={{ '--frame': frame.width / frame.height } as CSSProperties}>
            <MockupStage
              key={made}
              ref={camera}
              kind={kind}
              prints={prints}
              choices={look.choices}
              colors={parts}
              ground={groundColor(look.ground, colors ?? { strong: parts, main: parts[0] })}
              light={look.light}
              view={look.view}
              amount={amount}
              spinning={spinning && !saving}
              label={t('mockup.label', { name, kind: t(wordOf(kind.id)) })}
              onTurned={setTurned}
              onFail={() => setWorks(false)}
              onLost={() => setMade((now) => now + 1)}
            />
            {failed ? (
              <p className="mockup-view__note" role="alert">
                {failed === front ? t('mockup.failed.cover') : t('mockup.failed', { side: t(own(`side.${failed}`)) })}
              </p>
            ) : (
              <LoadingRegion className="mockup-view__note" loading={!prints} fallback={<Opening label={t('mockup.opening')} />} />
            )}
            {turned && !saving ? (
              <div className="mockup-view__back">
                <Hint label={t('mockup.straighten')}>
                  <Button variant="raised" size={compact ? 'icon' : 'icon-sm'} aria-label={t('mockup.straighten')} onClick={() => camera.current?.straighten()}>
                    <RotateCcw aria-hidden />
                  </Button>
                </Hint>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="mockup-none">{t('mockup.unsupported')}</p>
        )}
      </div>
      {works ? (
        <div className="mockup-dock" inert={saving}>
          <SegmentedControl size={compact ? 'md' : 'sm'} aria-label={t('mockup.view')} value={look.view} onValueChange={(view) => change({ view: String(view) })} items={Object.keys(kind.views).map((value) => ({ value, label: t(own(`view.${value}`)) }))} />
          {!kind.slider.when || kind.slider.when(look.choices) ? (
            <div className="mockup-dock__pull">
              <span>{t(own('slider'))}</span>
              <Slider min={kind.slider.min} max={kind.slider.max} step={0.01} value={amount} getThumbAriaLabel={() => t(own('slider'))} onValueChange={(next) => (kind.slider.own ? change({ amount: next as number }) : setMoved({ ...moved, [look.view]: next as number }))} />
              {kind.spins ? (
                <Button variant={spinning ? 'secondary' : 'ghost'} tone={spinning ? undefined : 'muted'} size="sm" aria-pressed={spinning} onClick={() => setSpinning(!spinning)}>
                  {spinning ? <Pause aria-hidden /> : <Disc3 aria-hidden />}
                  {t(own('spin'))}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )

  const settings = (
    <FieldRows value>
      <div className="mockup-settings" inert={saving}>
        <Section title={t('mockup.title')}>
          <MockupKinds value={kind.id} onChange={(next) => window.location.replace(mockupHref(id, next, listed))} />
        </Section>
        <Section title={t('mockup.sides')}>
          <div className="mockup-sides">
            {kind.sides.map(({ id: side, round }) => (
              <SideTile
                key={side}
                name={t(own(`side.${side}`))}
                picture={drawn[side]?.tile}
                round={round}
                onEdit={() => (side === front ? actions.show(id) : edit(side))}
                pages={side === front ? covers : others}
                page={side === front ? undefined : look.sides[side]}
                onPage={(page) => put(side, page)}
                onImport={() => {
                  importing.current = side
                  picker.current?.click()
                }}
              />
            ))}
          </div>
          <ImportInput ref={picker} onFile={bring} />
          {!cut ? null : <SwitchField id="mockup-fill" label={t(own('fill'))} checked={!!look.fill} onChange={(fill) => change({ fill: fill || undefined })} />}
        </Section>
        <Section title={t(own(choices[0].id))}>
          {choices.map((choice) =>
            choice.tiles ? (
              <KindTiles key={choice.id}>
                {choice.values.map((value) => (
                  <KindTile
                    key={value}
                    label={t(own(`${choice.id}.${value}`))}
                    pressed={look.choices[choice.id] === value}
                    onPressedChange={() => choose(choice.id, value)}
                    media={choice === plated ? <span className="mockup-pressing">{swatches[value] ? <img src={swatches[value]} alt="" /> : null}</span> : <img className="mockup-kind" src={tileOf(kind.id, value)} alt="" />}
                  />
                ))}
              </KindTiles>
            ) : (
              <SelectField key={choice.id} id={`mockup-${choice.id}`} label={t(own(choice.id))} value={look.choices[choice.id]} options={choice.values.map((value) => ({ value, label: t(own(`${choice.id}.${value}`)) }))} onChange={(value) => choose(choice.id, value)} />
            ),
          )}
          {colors && kind.colored?.(look.choices) ? (
            <SwatchRow label={t('mockup.color')} value={parts[0]} options={colors.strong.map((color, index) => ({ value: color, color, label: t('mockup.color.nth', { number: index + 1 }) }))} onChange={(color) => change({ color })} />
          ) : null}
        </Section>
        <Section title={t('mockup.scene')}>
          <SelectField id="mockup-light" label={t('mockup.light')} value={look.light} options={LIGHTS.map((value) => ({ value, label: t(`mockup.light.${value}`) }))} onChange={(light) => change({ light: light as MockupLook['light'] })} />
          {colors ? <SwatchRow label={t('mockup.ground')} value={look.ground} options={GROUNDS.map((value) => ({ value, color: groundColor(value, colors), label: t(`mockup.ground.${value}`) }))} onChange={(ground) => change({ ground: ground as MockupLook['ground'] })} /> : null}
          <SelectField id="mockup-frame" label={t('mockup.frame')} value={look.frame} options={FRAMES.map((value) => ({ value, label: value }))} onChange={(next) => change({ frame: next as MockupLook['frame'] })} />
          <SwitchField id="mockup-mark" label={t('export.mark')} checked={mark} onChange={setMark} />
        </Section>
      </div>
    </FieldRows>
  )

  const back = listed ? { href: mockupsHref(kind.id), label: t('mockup.return.list') } : { href: pageHref(id), label: t('mockup.return', { name }) }
  const inside = <FitScroll className="mockup-page__settings">{settings}</FitScroll>
  const exportButton = (
    <span ref={exportRoom} className="mockup-export">
      {exportAction}
    </span>
  )

  // One tree for every width: a window that changes its size keeps the mockup and a picture that is being saved.
  return (
    <AppView
      layout={compact ? 'phone' : 'window'}
      chrome={compact ? undefined : 'flush'}
      className={compact ? 'mockup-page mockup-page--phone' : 'studio-shell mockup-page'}
      topBar={
        compact ? (
          <div className="phone-bar phone-bar--page">
            <Button variant="ghost" tone="muted" size="icon" aria-label={back.label} render={<a href={back.href} />}>
              <ChevronLeft aria-hidden />
            </Button>
            <h1 className="phone-bar__title mockup-page__title">{t('mockup.title')}</h1>
            <div className="phone-bar__actions">{exportButton}</div>
          </div>
        ) : (
          <TopBar
            heading={`${name} · ${t(wordOf(kind.id))}`}
            crumb={
              <Button variant="ghost" tone="muted" size="sm" aria-label={back.label} render={<a href={back.href} />}>
                <ArrowLeft aria-hidden />
                <span className="page-name">{listed ? t('mockup.title') : name}</span>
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
      <div className="mockup-page__body" data-beside={(!compact && !wide) || undefined}>
        {stage}
        {wide ? null : inside}
      </div>
    </AppView>
  )
}

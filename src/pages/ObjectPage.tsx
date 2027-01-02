import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, LoadingRegion, toast } from '@atom63/ui-react'
import { AppView } from '@atom63/ui-react/layout'
import { ArrowLeft, ChevronLeft, Dices, Download, ImagePlus, Plus, RotateCcw, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { SelectField, SliderField } from '../components/fields'
import { FieldRows } from '../components/fieldRows'
import { FitScroll } from '../components/FitScroll'
import { Hint } from '../components/Hint'
import { SwatchRow } from '../components/mockup/SwatchRow'
import { ColorWell } from '../components/object/ColorWell'
import { ObjectStage, type ObjectCamera } from '../components/object/ObjectStage'
import { Opening } from '../components/Opening'
import { StillPicture } from '../components/StillPicture'
import { TopBar } from '../components/TopBar'
import { ControlRow } from '../components/ControlRow'
import { useCompact } from '../hooks/useCompact'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useI18n } from '../i18n/context'
import { saveOut } from '../io/saveOut'
import { KindTile, KindTiles } from '../layout-editor/KindTiles'
import { pageContent } from '../layout-editor/pageStore'
import { Reset, Section } from '../layout-editor/rows'
import { usePages } from '../layout-editor/usePages'
import { keptPage, pagePicture, writePage } from '../lib/keptPages'
import { newPageHref, OBJECT_HREF, pageHref } from '../lib/routes'
import { countExport } from '../lib/stats'
import { coloursSeen, colourSetOf, finishOf, keepObjectLook, keptObjectLook, LIMITS, otherLook, startLook, STUFFS, type Five, type ObjectLook, type Stuffs } from '../object/look'
import { useObjectNames } from '../object/names'
import { useVolume } from '../object/useVolume'
import { isAbort } from '../render/pool'
import { optionStill } from '../render/stills'
import { LOOKS, type Look as Metal } from '../tools/object-3d/draw'
import { COLOURS, FINISHES, LIGHTS, type ColourId, type FinishId, type LightId, type Stuff } from '../tools/object-3d/finishes'
import { isThing, SOLID_COLOUR, SOLID_DENSE, SOLID_FINISH, SOLID_KIND, SOLID_LEAN, SOLID_LIGHT, SOLID_LONG, SOLID_LOOK, SOLID_OWN, SOLID_TILT, SOLID_TURN, SOLID_WEIGHT, SOLIDS, wears, type SolidKind } from '../tools/object-3d/kinds'

const TOOL = 'object-3d'
/** Px along the longer side of a saved picture; the one a page takes is sharp at any size it is set there. */
const SIZES = ['1024', '2048', '4096']
const FOR_PAGE = 2048
/** Pages offered to put it on. */
const RECENT = 6
/** What it is looked at on. The picture has none of it. */
const GROUNDS = { paper: '#e6e2d8', white: '#ffffff', night: '#151518', signal: '#f25a38' } as const
type Ground = keyof typeof GROUNDS
/** What a set of five that has been changed is called in a list. */
const MIXED = 'mixed'
/** Steps back that are kept. */
const STEPS = 50
/** How long a hand may rest and still be at the same step, ms. */
const PAUSE = 800

const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other)
const wrapped = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180
const held = (value: number, [least, most]: readonly [number, number]) => Math.min(most, Math.max(least, value))

/** One object to turn, dress and light by hand, and to save as a picture on a clear ground or set on a page. */
export function ObjectPage({ kind, onKind }: { kind: SolidKind; onKind: (kind: SolidKind) => void }) {
  const { t } = useI18n()
  const names = useObjectNames()
  const compact = useCompact()
  // AppView has an aside from there on; in a smaller window the settings stand beside the object in the main region.
  const wide = useMediaQuery('(min-width: 64rem)')
  const { pages, nameOf, openPage } = usePages()
  const name = names.option(SOLID_KIND, kind)
  const thing = isThing(kind)

  const [looks, setLooks] = useState<Partial<Record<SolidKind, ObjectLook>>>({})
  const kept = useMemo(() => keptObjectLook(kind), [kind])
  const look = looks[kind] ?? kept
  const start = useMemo(() => startLook(kind), [kind])
  const latest = useRef(look)
  useEffect(() => {
    latest.current = look
  }, [look])
  // There is a step back from everything a hand does. What it goes on changing without a pause is one step.
  const [before, setBefore] = useState<{ kind: SolidKind; look: ObjectLook }[]>([])
  const going = useRef({ what: '', until: 0 })
  function wear(next: ObjectLook) {
    latest.current = next
    setLooks((now) => ({ ...now, [kind]: next }))
    keepObjectLook(kind, next)
  }
  function change(next: Partial<ObjectLook>, what = Object.keys(next).join()) {
    const was = latest.current
    const now = performance.now()
    if (going.current.what !== `${kind} ${what}` || now > going.current.until) setBefore((steps) => [...steps.slice(1 - STEPS), { kind, look: was }])
    going.current = { what: `${kind} ${what}`, until: now + PAUSE }
    wear({ ...was, ...next })
  }
  /** One press that sets several things: always a step of its own. */
  function jump(next: Partial<ObjectLook>) {
    going.current.until = 0
    change(next)
    going.current.until = 0
  }
  const last = before.findLast((step) => step.kind === kind)
  function back() {
    if (!last) return
    going.current.until = 0
    setBefore((steps) => steps.filter((step) => step !== last))
    wear(last.look)
  }

  const { seed, dense, weight, long } = look
  const { volume, late, failed } = useVolume({ kind, seed, dense, weight, long })
  const shown = useMemo(() => ({ kind, look }), [kind, look])
  const parts = thing ? names.parts(kind) : []

  const [ground, setGround] = useState<Ground>('paper')
  const [size, setSize] = useState('2048')
  const [works, setWorks] = useState(true)
  const [made, setMade] = useState(0)
  const camera = useRef<ObjectCamera>(null)
  const [progress, setProgress] = useState<number>()
  const stop = useRef<AbortController>(undefined)
  useEffect(() => () => stop.current?.abort(), [])
  // The button under the focus gives way to another, which takes it.
  const actionRoom = useRef<HTMLSpanElement>(null)
  const saving = progress !== undefined
  const wasSaving = useRef(saving)
  useEffect(() => {
    if (wasSaving.current === saving) return
    wasSaving.current = saving
    if (document.activeElement === document.body) actionRoom.current?.querySelector('button')?.focus()
  }, [saving])

  useEffect(() => {
    const site = document.title
    document.title = `${name} · ${t('object.title')} | ATOM63`
    return () => {
      document.title = site
    }
  }, [name, t])

  /** Draws the picture and hands it on. */
  async function draw(px: number, then: (png: Blob, size: { width: number; height: number }) => Promise<unknown>) {
    if (!camera.current) return
    const controller = new AbortController()
    stop.current = controller
    setProgress(0)
    try {
      const picture = await camera.current.picture(px, setProgress, controller.signal)
      const { width, height } = picture
      const canvas = Object.assign(document.createElement('canvas'), { width, height })
      canvas.getContext('2d')!.putImageData(picture, 0, 0)
      const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t('object.tooLarge')))), 'image/png'))
      controller.signal.throwIfAborted()
      await then(png, { width, height })
    } catch (caught) {
      if (!isAbort(caught)) toast.error(t('page.exportFailed', { error: caught instanceof Error ? caught.message : String(caught) }))
    } finally {
      setProgress(undefined)
    }
  }
  const save = () =>
    draw(Number(size), async (png, { width, height }) => {
      await saveOut(async (keep) => keep(png, `${kind}.png`), t, t('export.done.png', { width, height }))
      countExport('still')
    })
  const put = (on?: string) =>
    draw(FOR_PAGE, async (png, measured) => {
      const { pageWithObject } = await import('../object/onPage')
      const there = on ? keptPage(on) : undefined
      const { page, id } = await pageWithObject(png, kind, measured, there && pageContent(there))
      const open = (at: string) => window.location.assign(pageHref(at, id))
      if (!there) return openPage(page, name, undefined, false, open)
      const { keepPhotos, takePhotos } = await import('../layout-editor/photoFiles')
      const taken = await takePhotos(page)
      const { id: at, ...record } = there
      if (!writePage(at, { ...record, at: Date.now(), page: taken.page })) return toast.error(t('page.notKept'), { id: 'not-kept' })
      await keepPhotos(taken.photos)
      open(at)
    })

  const ready = works && !!volume && !late && !failed
  const recent = pages.filter(pageContent).sort((a, b) => b.at - a.at).slice(0, RECENT)

  const actions = saving ? (
    <span className="object-saving">
      <span role="status">{t('object.progress', { percent: Math.round(progress * 100) })}</span>
      <Button variant="secondary" size="sm" onClick={() => stop.current?.abort()}>
        {t('record.stop')}
      </Button>
    </span>
  ) : (
    <>
      <DropdownMenu>
        {compact ? (
          <DropdownMenuTrigger render={<Button variant="ghost" tone="muted" size="icon" aria-label={t('object.put')} disabled={!ready} />}>
            <ImagePlus aria-hidden />
          </DropdownMenuTrigger>
        ) : (
          <DropdownMenuTrigger render={<Button variant="outline" size="sm" disabled={!ready} />}>
            <ImagePlus aria-hidden />
            {t('object.put')}
          </DropdownMenuTrigger>
        )}
        <DropdownMenuContent align="end" className="object-menu">
          <DropdownMenuItem onClick={() => void put()}>
            <Plus aria-hidden />
            {t('object.put.new')}
          </DropdownMenuItem>
          {recent.length ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>{t('object.put.mine')}</DropdownMenuLabel>
                {recent.map(({ id }) => {
                  const small = pagePicture(id)
                  return (
                    <DropdownMenuItem key={id} onClick={() => void put(id)}>
                      <span className="object-menu__picture">{small ? <img src={small} alt="" /> : null}</span>
                      <span className="object-menu__name">{nameOf(id)}</span>
                    </DropdownMenuItem>
                  )
                })}
              </DropdownMenuGroup>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {compact ? (
        <Button variant="ghost" tone="muted" size="icon" aria-label={t('record.export')} disabled={!ready} onClick={() => void save()}>
          <Download aria-hidden />
        </Button>
      ) : (
        <Button variant="primary" size="sm" disabled={!ready} onClick={() => void save()}>
          <Download aria-hidden />
          {t('record.export')}
        </Button>
      )}
    </>
  )

  const turned = look.turn !== start.turn || look.tilt !== start.tilt || look.lean !== start.lean
  const upright = { turn: start.turn, tilt: start.tilt, lean: start.lean }

  const stage = (
    <div className="object-view">
      {works ? (
        // eslint-disable-next-line atom63/no-inline-style -- an artwork colour, as a custom property
        <div className="object-view__frame" style={{ '--ground': GROUNDS[ground] } as CSSProperties} data-failed={failed || undefined}>
          <ObjectStage
            key={made}
            ref={camera}
            volume={volume}
            shown={shown}
            label={t('object.label', { name })}
            onTurn={(x, y) => change({ turn: wrapped(latest.current.turn + x), tilt: held(latest.current.tilt + y, LIMITS.tilt) })}
            onFail={() => setWorks(false)}
            onLost={() => setMade((now) => now + 1)}
          />
          {failed ? (
            <p className="object-view__note" role="alert">
              {t('object.failed')}
            </p>
          ) : (
            <LoadingRegion className="object-view__note" loading={!volume} fallback={<Opening label={t('object.opening')} />} />
          )}
          {turned && !saving ? (
            <div className="object-view__back">
              <Hint label={t('record.straighten')}>
                <Button variant="raised" size={compact ? 'icon' : 'icon-sm'} aria-label={t('record.straighten')} onClick={() => jump(upright)}>
                  <RotateCcw aria-hidden />
                </Button>
              </Hint>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="object-none">
          <p>{t('object.unsupported')}</p>
          <Button variant="secondary" size="sm" render={<a href={newPageHref(TOOL)} />}>
            {t('object.unsupported.tool')}
          </Button>
        </div>
      )}
      {works ? (
        <div className="object-dock" inert={saving}>
          <SwatchRow label={t('object.ground')} value={ground} options={(Object.keys(GROUNDS) as Ground[]).map((value) => ({ value, color: GROUNDS[value], label: t(`object.ground.${value}`) }))} onChange={(next) => setGround(next as Ground)} />
          <div className="object-dock__throw">
            <Hint label={t('object.back')}>
              <Button variant="ghost" tone="muted" size={compact ? 'icon' : 'icon-sm'} aria-label={t('object.back')} disabled={!last} onClick={back}>
                <Undo2 aria-hidden />
              </Button>
            </Hint>
            {compact ? (
              <Button variant="outline" size="icon" aria-label={t('object.other')} onClick={() => jump(otherLook(kind, latest.current))}>
                <Dices aria-hidden />
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => jump(otherLook(kind, latest.current))}>
                <Dices aria-hidden />
                {t('object.other')}
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )

  const slider = (id: 'turn' | 'tilt' | 'lean' | 'lamp' | 'dense' | 'weight' | 'long', label: string, description?: string) => {
    const [min, max] = LIMITS[id]
    return <SliderField id={`object-${id}`} label={label} name={label} description={description} value={Number(look[id].toFixed(2))} min={min} max={max} step={max > 2 ? 1 : 0.05} home={start[id]} onChange={(value) => change({ [id]: value })} />
  }
  const finish = finishOf(look)
  const set = colourSetOf(look)
  const own = thing ? wears(kind) : undefined
  const ownColours = !!own && same(own.five, look.five)
  const seen = thing ? coloursSeen(look, parts.length) : []
  const colour = (at: number, value: string) => change({ five: look.five.map((one, k) => (k === at ? value : one)) as Five }, `five ${at}`)
  const stuffed = STUFFS.map((value) => ({ value, label: names.option(SOLID_FINISH, value), picture: optionStill(TOOL, SOLID_FINISH, value) }))

  const settings = (
    <FieldRows value>
      <div className="object-settings" inert={saving}>
        <Section title={t('object.shape')}>
          <SelectField id="object-kind" label={names.label(SOLID_KIND)} value={kind} options={(Object.keys(SOLIDS) as SolidKind[]).sort((a, b) => Number(isThing(b)) - Number(isThing(a))).map((value) => ({ value, label: names.option(SOLID_KIND, value), picture: optionStill(TOOL, SOLID_KIND, value) }))} onChange={(next) => onKind(next as SolidKind)} />
          {thing ? null : (
            <>
              {slider('dense', names.label(SOLID_DENSE))}
              {slider('weight', names.label(SOLID_WEIGHT))}
              {slider('long', names.label(SOLID_LONG))}
              <ControlRow label={t('object.seed')}>
                <Button variant="ghost" tone="muted" size="sm" onClick={() => jump({ seed: 1 + Math.floor(Math.random() * LIMITS.seed[1]) })}>
                  <Dices aria-hidden />
                  {t('object.seed.other')}
                </Button>
              </ControlRow>
            </>
          )}
        </Section>
        {own ? (
          <>
            <Section title={names.label(SOLID_FINISH)} action={<Reset label={t('object.own')} shown={finish !== own.finish} onClick={() => jump({ stuffs: start.stuffs })} />}>
              <KindTiles>
                {(Object.keys(FINISHES) as FinishId[]).map((id) => (
                  <KindTile key={id} label={names.option(SOLID_FINISH, id)} pressed={finish === id} onPressedChange={() => jump({ stuffs: [...FINISHES[id].parts] })} media={<StillPicture className="object-tile" src={optionStill(TOOL, SOLID_FINISH, id)} />} />
                ))}
              </KindTiles>
            </Section>
            <Section title={t('object.parts')} action={<Reset label={t('object.own')} shown={!ownColours} onClick={() => jump({ five: start.five })} />}>
              <SelectField
                id="object-colours"
                label={names.label(SOLID_COLOUR)}
                value={ownColours ? SOLID_OWN : (set ?? MIXED)}
                options={[
                  { value: SOLID_OWN, label: names.option(SOLID_COLOUR, SOLID_OWN), swatch: [...own.five] },
                  ...(Object.keys(COLOURS) as ColourId[]).map((value) => ({ value, label: names.option(SOLID_COLOUR, value), swatch: [...COLOURS[value].five] })),
                  ...(ownColours || set ? [] : [{ value: MIXED, label: t('object.mixed'), swatch: [...look.five] }]),
                ]}
                onChange={(next) => next !== MIXED && jump({ five: next === SOLID_OWN ? start.five : ([...COLOURS[next as ColourId].five] as Five) })}
              />
              {parts.map((part, at) => (
                <SelectField
                  key={part}
                  id={`object-part-${at}`}
                  label={part}
                  value={look.stuffs[at]}
                  options={stuffed}
                  action={seen.includes(at) ? <ColorWell id={`object-colour-${at}`} label={t('object.colour', { part })} value={look.five[at]} onChange={(value) => colour(at, value)} /> : undefined}
                  onChange={(next) => jump({ stuffs: look.stuffs.map((one, k) => (k === at ? (next as Stuff) : one)) as Stuffs })}
                />
              ))}
              {seen.filter((at) => at >= parts.length).map((at) => (
                <ControlRow key={at} label={t('object.pattern')} labelFor={`object-colour-${at}`}>
                  <ColorWell id={`object-colour-${at}`} label={t('object.colour', { part: t('object.pattern') })} value={look.five[at]} onChange={(value) => colour(at, value)} />
                </ControlRow>
              ))}
            </Section>
          </>
        ) : (
          <Section title={names.label(SOLID_LOOK)}>
            <KindTiles>
              {(Object.keys(LOOKS) as Metal[]).map((id) => (
                <KindTile key={id} label={names.option(SOLID_LOOK, id)} pressed={look.metal === id} onPressedChange={() => jump({ metal: id })} media={<StillPicture className="object-tile" src={optionStill(TOOL, SOLID_LOOK, id)} />} />
              ))}
            </KindTiles>
            {look.metal === 'colour' ? (
              <ControlRow label={names.label(SOLID_COLOUR)} labelFor="object-tint">
                <ColorWell id="object-tint" label={names.label(SOLID_COLOUR)} value={look.tint} onChange={(tint) => change({ tint })} />
              </ControlRow>
            ) : null}
          </Section>
        )}
        <Section title={names.label(SOLID_LIGHT)}>
          {thing ? <SelectField id="object-light" label={t('object.lamps')} value={look.light} options={(Object.keys(LIGHTS) as LightId[]).map((value) => ({ value, label: names.option(SOLID_LIGHT, value), picture: optionStill(TOOL, SOLID_LIGHT, value) }))} onChange={(next) => jump({ light: next as LightId })} /> : null}
          {slider('lamp', t('object.lamp'), t('object.lamp.hint'))}
        </Section>
        <Section title={t('object.angle')}>
          {slider('turn', names.label(SOLID_TURN))}
          {slider('tilt', names.label(SOLID_TILT))}
          {slider('lean', names.label(SOLID_LEAN))}
        </Section>
        <Section title={t('object.picture')}>
          <SelectField id="object-size" label={t('object.size')} description={t('object.size.hint')} value={size} options={SIZES.map((value) => ({ value, label: value }))} onChange={setSize} />
          <p className="object-settings__note">{t('object.clear')}</p>
        </Section>
      </div>
    </FieldRows>
  )

  const inside = <FitScroll className="object-page__settings">{settings}</FitScroll>
  const actionsRoom = (
    <span ref={actionRoom} className="object-actions">
      {actions}
    </span>
  )

  // One tree for every width: a window that changes its size keeps the object and a picture that is being drawn.
  return (
    <AppView
      layout={compact ? 'phone' : 'window'}
      chrome={compact ? undefined : 'flush'}
      className={compact ? 'object-page object-page--phone' : 'studio-shell object-page'}
      topBar={
        compact ? (
          <div className="phone-bar phone-bar--page">
            <Button variant="ghost" tone="muted" size="icon" aria-label={t('object.return')} render={<a href={OBJECT_HREF} />}>
              <ChevronLeft aria-hidden />
            </Button>
            <h1 className="phone-bar__title object-page__title">{name}</h1>
            <div className="phone-bar__actions">{actionsRoom}</div>
          </div>
        ) : (
          <TopBar
            heading={`${name} · ${t('object.title')}`}
            crumb={
              <Button variant="ghost" tone="muted" size="sm" aria-label={t('object.return')} render={<a href={OBJECT_HREF} />}>
                <ArrowLeft aria-hidden />
                <span className="page-name">{t('object.title')}</span>
              </Button>
            }
            action={actionsRoom}
          />
        )
      }
      aside={wide ? inside : undefined}
      asideLabel={t('page.settings')}
      asideWidth="21rem"
    >
      <div className="object-page__body" data-beside={(!compact && !wide) || undefined}>
        {stage}
        {wide ? null : inside}
      </div>
    </AppView>
  )
}

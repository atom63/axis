import { SliderField, SwitchField } from '../components/fields'
import { useI18n } from '../i18n/context'
import { DROPS, dropDefaults, INK, INK_KINDS, inkDefaults, SLIDE, slideDefaults, type InkValues } from '../surface/marks'
import { without } from './document'
import { KindSettings } from './KindTiles'
import { Another, LookTiles, PixelNote } from './LookTiles'
import { Section } from './rows'
import type { LayoutEditor } from './useLayoutEditor'
import type { Look } from './useSmallPages'

const CHOICES = ['none', ...INK_KINDS] as const
type Choice = (typeof CHOICES)[number]

interface PartRowProps {
  id: string
  label: string
  range: { min: number; max: number; step: number; value: number }
  value: number
  onChange: (value: number) => void
}

function PartRow({ id, label, range: { value: home, ...range }, value, onChange }: PartRowProps) {
  return <SliderField id={id} label={label} name={label} {...range} value={value} home={home} format={(share) => `${Math.round(share * 100)}%`} onChange={onChange} />
}

/** How the ink was laid: this page rolled and brushed, then how much of the sheet stays bare and how far it keeps off small type. */
export function InkPanel({ editor }: { editor: LayoutEditor }) {
  const { t } = useI18n()
  const { resolved, edit } = editor
  if (!resolved) return null
  const { ink, paper, finish, wear, film } = resolved
  const set = (next: InkValues | undefined, touched?: string) => edit((now) => without({ ...now, ink: next }), touched && `ink:${touched}`)
  const under = (kind: Choice) => (kind === 'none' ? undefined : { ...inkDefaults(kind), ...ink, kind })
  const looks = Object.fromEntries(CHOICES.map((kind) => [kind, { ink: under(kind), paper, finish, wear, film }])) as Record<Choice, Look>
  const row = (part: 'amount' | 'clear') => ink && <PartRow key={part} id={`layout-ink-${part}`} label={t(`page.ink.${part}`)} range={INK[part]} value={ink[part]} onChange={(value) => set({ ...ink, [part]: value }, part)} />
  return (
    <Section title={t('page.ink')}>
      <p className="layout-generate__note">{t('page.ink.note')}</p>
      <LookTiles editor={editor} looks={looks} chosen={ink?.kind ?? 'none'} settled={!!ink} name={(kind) => t(`page.ink.${kind}`)} onChoose={(kind) => set(under(kind))} />
      {ink ? (
        <KindSettings main={row('amount')}>
          {row('amount')}
          {row('clear')}
          <Another label={t('page.ink.another')} seed={ink.seed} range={INK.seed} onChange={(seed) => set({ ...ink, seed })} />
        </KindSettings>
      ) : null}
      <PixelNote on={!!ink} text="page.ink.svg" />
    </Section>
  )
}

/** The page as an old slide: light that leaked in, dust and scratches, how far it has aged. */
export function SlidePanel({ editor: { resolved, edit } }: { editor: LayoutEditor }) {
  const { t } = useI18n()
  if (!resolved) return null
  const { slide } = resolved
  const set = (next: typeof slide, touched?: string) => edit((now) => without({ ...now, slide: next }), touched && `slide:${touched}`)
  return (
    <Section title={t('page.slide')}>
      <SwitchField id="layout-slide" label={t('page.slide.on')} description={t('page.slide.hint')} checked={!!slide} onChange={(on) => set(on ? slideDefaults() : undefined)} />
      {slide ? (
        <>
          {(['leak', 'dust', 'age'] as const).map((part) => (
            <PartRow key={part} id={`layout-slide-${part}`} label={t(`page.slide.${part}`)} range={SLIDE[part]} value={slide[part]} onChange={(value) => set({ ...slide, [part]: value }, part)} />
          ))}
          <Another label={t('page.slide.another')} seed={slide.seed} range={SLIDE.seed} onChange={(seed) => set({ ...slide, seed })} />
        </>
      ) : null}
      <PixelNote on={!!slide} text="page.slide.svg" />
    </Section>
  )
}

/** Water that stands on the page: how many drops, how large, and how far they keep off small type. */
export function DropsPanel({ editor: { resolved, edit } }: { editor: LayoutEditor }) {
  const { t } = useI18n()
  if (!resolved) return null
  const { drops } = resolved
  const set = (next: typeof drops, touched?: string) => edit((now) => without({ ...now, drops: next }), touched && `drops:${touched}`)
  return (
    <Section title={t('page.drops')}>
      <SwitchField id="layout-drops" label={t('page.drops.on')} description={t('page.drops.hint')} checked={!!drops} onChange={(on) => set(on ? dropDefaults() : undefined)} />
      {drops ? (
        <>
          {(['amount', 'size', 'clear'] as const).map((part) => (
            <PartRow key={part} id={`layout-drops-${part}`} label={t(`page.drops.${part}`)} range={DROPS[part]} value={drops[part]} onChange={(value) => set({ ...drops, [part]: value }, part)} />
          ))}
          <Another label={t('page.drops.another')} seed={drops.seed} range={DROPS.seed} onChange={(seed) => set({ ...drops, seed })} />
        </>
      ) : null}
      <PixelNote on={!!drops} text="page.drops.svg" />
    </Section>
  )
}

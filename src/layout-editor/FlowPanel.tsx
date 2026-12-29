import { Button, MediaTile, ScrollArea, SegmentedControl } from '@atom63/ui-react'
import { ArrowUpRight, Trash2, Upload, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { TextareaField } from '../components/fields'
import { useI18n } from '../i18n/context'
import { UPLOAD_ACCEPT } from '../lib/imageUpload'
import { PAPER_AMOUNT, PAPER_KINDS, PAPER_SEED } from '../paper/paper'
import type { PageVersion } from '../page/types'
import { sameText } from '../page/versions'
import { tools } from '../tools'
import { TOOL_CATALOG } from '../tools/catalog'
import { SAMPLE_IMAGES } from '../tools/image/store'
import { RATIO_SIZES } from '../tools/ratios'
import { arrangeAlone } from './arrangeAlone'
import { arrangedAs, mainGraphic, photoOf, pictureAlone, unfinished, versionName, withGraphic, withPaper, withPhoto, wordFields, type Flow, type FlowNode, type Words } from './flow'
import type { Refusal } from './generate'
import { picturePresets } from './libraryTabs'
import { PageThumb } from './PageThumb'
import { PanelHead } from './PanelHead'
import { photoKey } from './photo'
import type { Uploads } from './PhotoPicker'
import { stablePage } from './stablePage'

/** Long side of an option's drawing, px. */
const SMALL = 280
/** How many arrangements show at a time. */
const ARRANGED = 6

/** What a choice does: changes the step in every version that goes through it, or makes one version more. */
export type FlowMode = 'swap' | 'branch'
export type FlowChange =
  /** `picture`: the arrangement was made for the one that was there, and is made again where no hand has moved anything. */
  | { change: (version: PageVersion) => PageVersion; picture?: true }
  /** `texts` in place of the words the step has. */
  | { fields: Words[]; texts: string[] }

interface FlowPanelProps {
  flow: Flow
  node: FlowNode
  /** The version the options show, and a branch leaves from. */
  source: number
  mode: FlowMode
  onMode: (mode: FlowMode) => void
  busy: boolean
  uploads: Uploads
  onChoose: (choice: FlowChange) => void
  onOpen: (version: number) => void
  onRemove: (version: number) => void
  onClose: () => void
}

/** What the chosen step can be instead, each drawn with what this poster has. */
export function FlowPanel({ flow, node, source, mode, onMode, busy, uploads, onChoose, onOpen, onRemove, onClose }: FlowPanelProps) {
  const { t } = useI18n()
  const version = flow.versions[source]
  const names = node.versions.map(versionName).join(t('flow.and'))
  const options: Record<FlowNode['stage'], () => ReactNode> = {
    picture: () => <PhotoOptions version={version} uploads={uploads} onChoose={onChoose} />,
    text: () => <WordOptions key={node.key} fields={wordFields(flow, node)} mode={mode} busy={busy} onChoose={onChoose} />,
    graphic: () => <GraphicOptions version={version} onChoose={onChoose} />,
    layout: () => <LayoutOptions version={version} onChoose={onChoose} />,
    finished: () => <PaperOptions version={version} onChoose={onChoose} />,
  }
  return (
    <section className="flow-panel" aria-label={t('flow.options', { step: t(`flow.${node.stage}`) })} aria-busy={busy}>
      <PanelHead title={node.stage === 'finished' ? t('flow.version', { name: versionName(source) }) : t(`flow.${node.stage}`)} close={t('flow.close')} onClose={onClose}>
        <X aria-hidden />
      </PanelHead>
      <ScrollArea className="flow-panel__scroll">
        <div className="library-panel">
          {node.stage === 'finished' ? (
            <div className="flow-panel__row">
              <Button size="sm" variant="secondary" onClick={() => onOpen(source)}>
                <ArrowUpRight aria-hidden />
                {t('flow.open')}
              </Button>
              {flow.versions.length > 1 ? (
                <Button size="sm" variant="ghost" tone="muted" onClick={() => onRemove(source)}>
                  <Trash2 aria-hidden />
                  {t('flow.remove')}
                </Button>
              ) : null}
            </div>
          ) : null}
          <div className="flow-panel__mode">
            <SegmentedControl
              size="sm"
              aria-label={t('flow.mode')}
              value={mode}
              onValueChange={(next) => onMode(next as FlowMode)}
              items={[
                { value: 'swap', label: t('flow.mode.swap') },
                { value: 'branch', label: t('flow.mode.branch') },
              ]}
            />
            <p className="library-note" role="status">
              {busy ? <span className="studio-opening__label">{t('flow.busy')}</span> : mode === 'swap' ? t('flow.mode.swapNote', { names }) : t('flow.mode.branchNote', { name: versionName(source) })}
            </p>
          </div>
          {options[node.stage]()}
        </div>
      </ScrollArea>
    </section>
  )
}

interface OptionsProps {
  version: PageVersion
  onChoose: (choice: FlowChange) => void
}

function PhotoOptions({ version, uploads, onChoose }: OptionsProps & { uploads: Uploads }) {
  const { t, sample: sampleName } = useI18n()
  const picker = useRef<HTMLInputElement>(null)
  const main = mainGraphic(version)
  const shown = main && photoOf(main)
  const current = shown && photoKey(shown.photo)
  const photos = [...uploads.list, ...SAMPLE_IMAGES.map(({ key, label, thumb }) => ({ key, label: sampleName(key, label), href: `${import.meta.env.BASE_URL}${thumb}` }))]
  const choose = (key: string) => onChoose({ change: (one) => withPhoto(one, key), picture: true })
  return (
    <>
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
          if (file) void uploads.add(file).then((key) => key && choose(key))
        }}
      />
      {uploads.error ? (
        <p className="library-none" role="alert">
          {t('upload.failed', { error: uploads.error })}
        </p>
      ) : null}
      <div className="library-grid">
        {photos.map(({ key, label, href }) => (
          <MediaTile key={key} size="sm" media={<img src={href} alt="" loading="lazy" draggable={false} />} label={label} pressed={key === current} onPressedChange={() => choose(key)} />
        ))}
      </div>
    </>
  )
}

function WordOptions({ fields, mode, busy, onChoose }: { fields: Words[]; mode: FlowMode; busy: boolean; onChoose: OptionsProps['onChoose'] }) {
  const { t } = useI18n()
  const [texts, setTexts] = useState(() => fields.map(({ text }) => text))
  // A field left empty keeps its words.
  const next = fields.map(({ text }, index) => (texts[index].trim() ? texts[index] : text))
  const changed = next.some((text, index) => text !== fields[index].text)
  return (
    <form
      className="flow-panel__words"
      onSubmit={(event) => {
        event.preventDefault()
        if (changed) onChoose({ fields, texts: next })
      }}
    >
      {fields.map(({ part }, index) => (
        <TextareaField
          key={index}
          id={`flow-words-${index}`}
          label={part ? t(`page.generate.${part}`) : t('flow.words', { number: index + 1 })}
          value={texts[index]}
          maxRows={5}
          onChange={(value) => setTexts((now) => now.toSpliced(index, 1, value))}
        />
      ))}
      <Button type="submit" size="sm" loading={busy} disabled={!busy && !changed}>
        {t(mode === 'swap' ? 'flow.words.swap' : 'flow.words.branch')}
      </Button>
    </form>
  )
}

/** An option as a small drawing of a page, in the page's own shape. */
function PageOption({ page, label, pressed, onChoose }: { page: PageVersion; label: string; pressed: boolean; onChoose: () => void }) {
  const { width, height } = RATIO_SIZES[page.canvas ?? '4:5']
  return <MediaTile size="sm" aspectRatio={width / height} media={<PageThumb page={stablePage(page)} label="" side={SMALL} waiting={<span className="flow-wait" />} />} label={label} pressed={pressed} onPressedChange={onChoose} />
}

function GraphicOptions({ version, onChoose }: OptionsProps) {
  const { t, tool: localize } = useI18n()
  const main = mainGraphic(version)
  const sections = useMemo(() => {
    const drawn = (tool: string, preset: string) => pictureAlone(withGraphic(version, tool, preset))
    const own = tools.find(({ id }) => id === main?.tool)
    const others = TOOL_CATALOG.flatMap(({ toolId }) => tools.find(({ id }) => id === toolId && id !== main?.tool) ?? []).filter(({ piece }) => !piece)
    return {
      presets: own ? picturePresets(own).map(({ id }) => ({ tool: own.id, preset: id, page: drawn(own.id, id) })) : [],
      others: others.flatMap((tool) => {
        const preset = picturePresets(tool)[0]
        return preset ? [{ tool: tool.id, preset: preset.id, page: drawn(tool.id, preset.id) }] : []
      }),
    }
  }, [version, main])
  const as = main && !Object.keys(main.parameters ?? {}).length ? `${main.tool}/${main.preset}` : undefined
  const tile = ({ tool: id, preset, page }: (typeof sections.presets)[number], named: 'tool' | 'preset') => {
    const tool = localize(tools.find((item) => item.id === id)!)
    return <PageOption key={`${id}/${preset}`} page={page} label={named === 'tool' ? tool.name : (tool.presets.find((item) => item.id === preset)?.label ?? preset)} pressed={as === `${id}/${preset}`} onChoose={() => onChoose({ change: (one) => withGraphic(one, id, preset), picture: true })} />
  }
  return (
    <>
      <section className="flow-panel__group" aria-labelledby="flow-presets">
        <h3 id="flow-presets">{t('flow.graphic.presets')}</h3>
        <div className="library-grid">{sections.presets.map((option) => tile(option, 'preset'))}</div>
      </section>
      <section className="flow-panel__group" aria-labelledby="flow-tools">
        <h3 id="flow-tools">{t('flow.graphic.tools')}</h3>
        <div className="library-grid">{sections.others.map((option) => tile(option, 'tool'))}</div>
      </section>
    </>
  )
}

type Arranged = { pages: PageVersion[]; count?: number; refused?: { why: Refusal; missing?: string }; failed?: true }

function LayoutOptions({ version, onChoose }: OptionsProps) {
  const { t } = useI18n()
  const plain = stablePage(unfinished(version))
  const [most, setMost] = useState(ARRANGED)
  const [found, setFound] = useState<Arranged & { of: PageVersion }>()
  useEffect(() => {
    const stop = new AbortController()
    const find = async () => {
      const ready = await arrangeAlone(plain, stop.signal)
      const pages: PageVersion[] = []
      for (let pick = 1, count = 1; pick <= Math.min(count, most); pick += 1) {
        // The engine holds the page while it looks: a press between two arrangements is answered.
        await new Promise((resolve) => setTimeout(resolve))
        if (stop.signal.aborted) return
        const made = ready?.at(pick)
        if (!made || 'refused' in made) return setFound({ of: plain, pages, ...(made ? { refused: { why: made.refused, missing: made.missing } } : { failed: true }) })
        count = made.count
        pages.push(made.page)
        setFound({ of: plain, pages: [...pages], count })
      }
    }
    find().catch(() => {
      if (!stop.signal.aborted) setFound({ of: plain, pages: [], failed: true })
    })
    return () => stop.abort()
  }, [plain, most])
  const now = found?.of === plain ? found : undefined
  const problem = now?.refused ? t(`page.generate.refused.${now.refused.why}`, { text: now.refused.missing ?? '' }) : now?.failed ? t('flow.layout.failed') : undefined
  if (problem)
    return (
      <p className="library-none" role="alert">
        {problem}
      </p>
    )
  const waiting = Math.max(0, Math.min(now?.count ?? ARRANGED, most) - (now?.pages.length ?? 0))
  const own = sameText(plain.elements)
  const { width, height } = RATIO_SIZES[version.canvas ?? '4:5']
  return (
    <>
      <div className="library-grid">
        {now?.pages.map((page, index) => (
          <PageOption key={index} page={page} label={t('flow.layout.option', { number: index + 1 })} pressed={sameText(page.elements) === own} onChoose={() => onChoose({ change: (one) => arrangedAs(one, page) })} />
        ))}
        {Array.from({ length: waiting }, (_, index) => (
          <MediaTile key={`waiting-${index}`} size="sm" aspectRatio={width / height} media={<span className="flow-wait" />} label={t('flow.layout.option', { number: (now?.pages.length ?? 0) + index + 1 })} disabled />
        ))}
      </div>
      {!waiting && now?.count && now.count > most ? (
        <Button variant="ghost" tone="muted" size="sm" onClick={() => setMost(most + ARRANGED)}>
          {t('flow.layout.more', { count: now.count - most })}
        </Button>
      ) : null}
    </>
  )
}

const PAPERS = ['none', ...PAPER_KINDS] as const

function PaperOptions({ version, onChoose }: OptionsProps) {
  const { t } = useI18n()
  const { amount = PAPER_AMOUNT.value, seed = PAPER_SEED.value } = version.paper ?? {}
  const now = version.paper?.kind ?? 'none'
  return (
    <section className="flow-panel__group" aria-labelledby="flow-paper">
      <h3 id="flow-paper">{t('page.paper')}</h3>
      <div className="library-grid">
        {PAPERS.map((kind) => {
          const paper = kind === 'none' ? undefined : { amount, seed, kind }
          return <PageOption key={kind} page={withPaper(version, paper)} label={t(`page.paper.${kind}`)} pressed={kind === now} onChoose={() => onChoose({ change: (one) => withPaper(one, paper) })} />
        })}
      </div>
    </section>
  )
}

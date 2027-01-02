import { Button, MediaTile, Textarea } from '@atom63/ui-react'
import { Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Hint } from '../components/Hint'
import { useCompact } from '../hooks/useCompact'
import { useComposedText } from '../hooks/useComposedText'
import { useI18n } from '../i18n/context'
import { getToolImageInfo, SAMPLE_IMAGES } from '../tools/image/store'
import { arrangeCopy, COPY_PARTS, copyOf, dropCopy, photosOf, wordsOf, type CopyGroup } from './copy'
import { isGraphic, patchElement } from './document'
import { SectionHead } from './SectionHead'
import { elementsOn } from './sheets'
import type { LayoutEditor } from './useLayoutEditor'
import { useTypedLetters } from './useTypedLetters'
import { useTypedWords } from './useTypedWords'

interface CopyPanelProps {
  editor: LayoutEditor
  /** What the poster said and showed when it was taken from the library; none for a page of one's own. */
  was?: readonly string[]
  selected?: string
  onSelect: (id: string) => void
  /** Opens the photos for the one in this element. */
  onPhotos: (id: string) => void
}

/** A title in single characters keeps its field while it has fewer of them. */
const keysOf = ({ spots, letters }: CopyGroup) => letters?.join(' ') ?? spots.map(({ key }) => key).join(' ')

/** All the words of the page in one list, to be written over, and its photos. */
export function CopyPanel({ editor, was, selected, onSelect, onPhotos }: CopyPanelProps) {
  const { t } = useI18n()
  const { page, inside } = editor
  const elements = elementsOn(page, inside.side)
  const photos = photosOf(page, elements)
  // The list keeps its order while words are typed: they would change their place in it, or join others that say the same.
  const [kept, setKept] = useState(() => {
    const spots = copyOf(page, elements)
    return { key: spots.map((spot) => spot.key).join(' '), groups: arrangeCopy(spots, page) }
  })
  const known = new Set(kept.groups.flatMap(({ spots }) => spots.map((spot) => spot.key)))
  const spots = copyOf(page, elements, known)
  const key = spots.map((spot) => spot.key).join(' ')
  let list = kept
  if (kept.key !== key) {
    // What is new joins it; what was deleted has its place again after an undo.
    const added = arrangeCopy(spots, page).flatMap(({ part, spots, letters }): CopyGroup[] => {
      const more = spots.filter((spot) => !known.has(spot.key))
      return more.length ? [{ part, spots: more, ...(letters && more.length === spots.length ? { letters } : {}) }] : []
    })
    list = { key, groups: [...kept.groups, ...added] }
    setKept(list)
  }
  const now = new Map(spots.map((spot) => [spot.key, spot]))
  const groups = list.groups.flatMap(({ part, spots, letters }): CopyGroup[] => {
    if (letters) {
      const left = spots.flatMap(({ key }) => now.get(key) ?? [])
      return left.length ? [{ part, spots: left, letters }] : []
    }
    // What no longer says the same, after an undo or a hand on one of them, is written by itself.
    const apart = new Map<string, CopyGroup>()
    for (const { key } of spots) {
      const spot = now.get(key)
      if (!spot) continue
      const group = apart.get(spot.text)
      if (group) group.spots.push(spot)
      else apart.set(spot.text, { part, spots: [spot] })
    }
    return [...apart.values()]
  })
  const isOld = (content: string) => !!was?.includes(content)
  const old = groups.filter((group) => isOld(wordsOf(group))).length

  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!root.current?.contains(document.activeElement)) root.current?.querySelector('[data-selected]')?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  if (!groups.length && !photos.length) return <p className="layout-layers__none">{t('page.noLayers')}</p>
  return (
    <div className="library-panel" ref={root}>
      {was ? (
        <p className="library-note" role="status">
          {old ? t('page.copy.old', { count: old }) : t('page.copy.done')}
        </p>
      ) : null}
      {COPY_PARTS.map((part) => {
        const own = groups.filter((group) => group.part === part)
        return own.length ? (
          <section key={part} className="library-section" aria-label={t(`page.copy.${part}`)}>
            <SectionHead name={t(`page.copy.${part}`)} open />
            <ul className="copy-fields">
              {own.map((group) => (
                <CopyField key={keysOf(group)} editor={editor} group={group} old={isOld(wordsOf(group))} selected={group.spots.some(({ element }) => element === selected)} onSelect={onSelect} />
              ))}
            </ul>
          </section>
        ) : null
      })}
      {photos.length ? (
        <section className="library-section" aria-label={t('page.copy.photos')}>
          <SectionHead name={t('page.copy.photos')} open />
          <div className="library-grid">
            {photos.map(({ element, photo }) => (
              <MediaTile key={element} size="sm" media={<PhotoThumb photo={photo} />} label={t(isOld(photo) ? 'page.copy.photoOld' : 'page.copy.photoChange')} onActivate={() => onPhotos(element)} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}

function PhotoThumb({ photo }: { photo: string }) {
  const sample = SAMPLE_IMAGES.find(({ key }) => key === photo)
  const href = sample ? `${import.meta.env.BASE_URL}${sample.thumb}` : getToolImageInfo(photo)?.href
  return href ? <img src={href} alt="" loading="lazy" draggable={false} /> : null
}

function CopyField({ editor, group, old, selected, onSelect }: { editor: LayoutEditor; group: CopyGroup; old: boolean; selected: boolean; onSelect: (id: string) => void }) {
  const { t } = useI18n()
  const compact = useCompact()
  const { spots, letters } = group
  const text = wordsOf(group)
  /** Words cannot be empty: an emptied field waits for the next ones, and has the old ones back when it is left. */
  const [emptied, setEmptied] = useState<string>()
  const writeTexts = useTypedWords(editor, spots.filter(({ input }) => input === undefined).map(({ element }) => element), text)
  const writeLetters = useTypedLetters(editor, letters ?? [])
  const most = Math.min(...spots.map(({ most }) => most ?? Infinity))

  function write(words: string) {
    setEmptied(words.trim() ? undefined : words)
    if (!words.trim()) return
    if (letters) return writeLetters(words)
    if (spots[0].input === undefined) return writeTexts(words)
    editor.edit(
      (page) =>
        spots.reduce((now, { element: id, input }) => {
          const element = now.elements.find((item) => item.id === id)
          return element && isGraphic(element) ? patchElement(now, id, { inputs: { ...element.inputs, [input!]: words } }) : now
        }, page),
      `${spots.map(({ key }) => key).join(' ')}:text`,
    )
  }
  const field = useComposedText<HTMLTextAreaElement>(emptied ?? text, write)
  const name = text.replace(/\s+/g, ' ')
  return (
    <li className="copy-field" data-old={old || undefined} data-selected={selected || undefined}>
      <Textarea
        size={compact ? 'md' : 'sm'}
        rows={1}
        maxRows={6}
        className="copy-field__box"
        textareaClassName="copy-field__words"
        aria-label={t('page.copy.field', { words: name })}
        aria-description={old ? t('page.copy.isOld') : undefined}
        maxLength={Number.isFinite(most) ? most : undefined}
        onFocus={() => onSelect(spots[0].element)}
        onBlur={() => setEmptied(undefined)}
        {...field}
      />
      {spots.every(({ goes }) => goes) ? (
        <Hint label={t('page.copy.drop')}>
          <Button variant="ghost" tone="muted" size={compact ? 'icon' : 'icon-sm'} aria-label={`${t('page.copy.drop')}: ${name}`} onClick={(event) => {
              // The row goes, and the hand on its button with it: the next one has it.
              const buttons = [...(event.currentTarget.closest('.library-panel')?.querySelectorAll<HTMLElement>('.copy-field button') ?? [])]
              const at = buttons.indexOf(event.currentTarget)
              ;(buttons[at + 1] ?? buttons[at - 1])?.focus({ preventScroll: true })
              editor.edit((page) => dropCopy(page, spots))
            }}>
            <Trash2 aria-hidden />
          </Button>
        </Hint>
      ) : null}
    </li>
  )
}

import { Button, MediaTile, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from '@atom63/ui-react'
import { Check, KeyboardOff } from 'lucide-react'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { FieldRows } from '../components/fieldRows'
import { FitScroll } from '../components/FitScroll'
import { SwitchField } from '../components/fields'
import { useComposedText } from '../hooks/useComposedText'
import { useI18n } from '../i18n/context'
import { dropLostTracks } from '../page/motion'
import { TEXT_DEFAULTS, TEXT_RANGES } from '../page/resolve'
import type { ResolvedElement } from '../page/types'
import { isCjk } from '../tools/layout/typeset'
import { FamilyLook } from './FaceChooser'
import { FAMILIES, faceIn, familyOf } from './families'
import { NumberRow, Section } from './rows'
import { TextLook } from './TextLook'
import type { LayoutEditor } from './useLayoutEditor'
import { useFamilyName } from './useFamilyName'
import { useWords } from './useWords'
import { lookOf, offeredLooks, useWordLooks, WORD_LOOKS, type WordLookId } from './wordLooks'

type Text = Extract<ResolvedElement, { kind: 'text' }>
const PARTS = ['looks', 'faces', 'set'] as const
type Part = (typeof PARTS)[number]

/** Less than this is no keyboard: a bar of the browser, or of a keyboard that is not on the screen, px. */
const LEAST_KEYBOARD = 160
/** How high the keyboard last was, for the next time; the first time it is about that of a phone. */
let keyboard = 320

interface PhoneTypingProps {
  editor: LayoutEditor
  element: Text
  /** The words were tapped twice: the keyboard comes, also where this is open already. */
  asked: boolean
  onTyping: (typing: boolean) => void
  onDone: () => void
}

/**
 * The words of a text on a phone. They are typed in a bar that stands on the keyboard, and the page over it shows them as
 * they come. When the keyboard goes, a panel as high with what they look like takes its place, and the bar stays where it is.
 */
export function PhoneTyping({ editor, element, asked, onTyping, onDone }: PhoneTypingProps) {
  const { t } = useI18n()
  const field = useRef<HTMLTextAreaElement>(null)
  const [height, setHeight] = useState(keyboard)
  const [part, setPart] = useState<Part>('looks')

  // At once, within the press that asked for it: a phone opens its keyboard for no other.
  const type = useEffectEvent(() => {
    field.current!.focus({ preventScroll: true })
    field.current!.select()
  })
  useLayoutEffect(() => type(), [])
  useLayoutEffect(() => {
    if (asked) type()
  }, [asked])

  // `AppView` ends the view at the keyboard. The panel gives up as much as that takes, once it is known.
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    let up = false
    function measure() {
      const covered = Math.round(window.innerHeight - view!.height)
      if (view!.scale > 1.01) return
      if (covered < LEAST_KEYBOARD) {
        // The phone's own key puts a keyboard away and leaves the field as it is.
        if (up) field.current?.blur()
        up = false
        return
      }
      up = true
      keyboard = covered
      setHeight(covered)
    }
    view.addEventListener('resize', measure)
    return () => view.removeEventListener('resize', measure)
  }, [])

  return (
    <section
      className="phone-tool-sheet phone-typing"
      aria-label={t('phone.own.words')}
      data-a63-ground="base"
      // eslint-disable-next-line atom63/no-inline-style -- the height of the keyboard, as a custom property
      style={{ '--keyboard': `${height}px` } as CSSProperties}
    >
      <Words key={element.id} editor={editor} element={element} field={field} part={part} onPart={setPart} onTyping={onTyping} onDone={onDone} />
    </section>
  )
}

interface WordsProps extends Omit<PhoneTypingProps, 'asked'> {
  field: RefObject<HTMLTextAreaElement | null>
  part: Part
  onPart: (part: Part) => void
}

function Words({ editor, element, field, part, onPart, onTyping, onDone }: WordsProps) {
  const { t } = useI18n()
  const words = useWords(editor, element.id)
  const typed = useComposedText<HTMLTextAreaElement>(words.emptied ? '' : words.text, words.write)
  const [typing, setTyping] = useState(false)
  const tell = useEffectEvent(onTyping)
  useEffect(() => {
    if (!typing) return
    tell(true)
    return () => tell(false)
  }, [typing])
  return (
    <>
      <div className="phone-typing__bar">
        <Textarea
          ref={field}
          id="phone-words"
          className="phone-typing__field"
          aria-label={t('page.words')}
          rows={1}
          maxRows={3}
          spellCheck={false}
          autoCapitalize="off"
          enterKeyHint={words.letters ? 'done' : undefined}
          {...typed}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            // A title of single characters has no lines to break.
            if (event.key !== 'Escape' && !(event.key === 'Enter' && words.letters)) return
            event.preventDefault()
            event.stopPropagation()
            event.currentTarget.blur()
          }}
          onFocus={() => setTyping(true)}
          onBlur={({ currentTarget }) => {
            // Another window took the keyboard: the hand comes back to where it was.
            if (document.activeElement === currentTarget) return
            setTyping(false)
            words.restore()
          }}
        />
        <Button
          variant="ghost"
          tone={typing ? 'muted' : undefined}
          size="icon"
          aria-label={t(typing ? 'phone.typing.hide' : 'phone.done')}
          // The press is for the button as it was: the field would be left before it, and the tick be what is pressed.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => (typing ? field.current!.blur() : onDone())}
        >
          {typing ? <KeyboardOff aria-hidden /> : <Check aria-hidden />}
        </Button>
      </div>
      <Tabs value={part} onValueChange={(next) => onPart(next as Part)} className="phone-typing__panel">
        <TabsList variant="underline" className="phone-typing__tabs" aria-label={t('phone.typing.parts')}>
          {PARTS.map((id) => (
            <TabsTrigger key={id} value={id}>
              {t(`phone.typing.${id}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        {PARTS.map((id) => (
          <TabsContent key={id} value={id} className="phone-typing__part">
            <FitScroll className="phone-sheet__scroll editor-column library">
              {id === 'looks' ? <Looks editor={editor} element={element} words={words} /> : id === 'faces' ? <Faces element={element} words={words} /> : <Setting editor={editor} element={element} words={words} />}
            </FitScroll>
          </TabsContent>
        ))}
      </Tabs>
    </>
  )
}

interface PartProps {
  element: Text
  words: ReturnType<typeof useWords>
}

function Looks({ editor, element: { text, finish }, words }: PartProps & { editor: LayoutEditor }) {
  const { t } = useI18n()
  const pictures = useWordLooks(text, words.text, editor.held.page.palette)
  const chosen = lookOf(text.outline, finish)
  const nameOf = (id: WordLookId) => {
    const look = { outline: undefined, finish: undefined, ...WORD_LOOKS[id] }
    const kind = look.finish
    const names = [look.outline && t('page.outline'), kind && t(`page.finish.${kind.kind}`), kind?.pattern ? t(`page.finish.pattern.${kind.pattern}`) : kind?.tint && t(`page.finish.tint.${kind.tint}`)].filter(Boolean)
    return names.length ? names.join(' · ') : t('page.finish.none')
  }
  return (
    <div className="phone-typing__looks" role="group" aria-label={t('phone.typing.looks')}>
      {offeredLooks().map(([id, { outline, finish }]) => (
        <MediaTile
          key={id}
          size="sm"
          caption="hidden"
          label={nameOf(id)}
          pressed={id === chosen}
          onPressedChange={() => words.style({ outline, finish }, undefined, dropLostTracks)}
          media={id === 'none' ? <span className="finish-none" aria-hidden /> : pictures[id] ? <img src={pictures[id]} alt="" draggable={false} /> : <Skeleton className="library-paper" />}
        />
      ))}
    </div>
  )
}

function Faces({ element: { text }, words }: PartProps) {
  const { t } = useI18n()
  const nameOf = useFamilyName()
  const { family, weight } = familyOf(text.face)
  const chinese = Array.from(words.text).some(isCjk)
  // The one in use is shown even where it has no such characters: others stand in for them.
  const offered = FAMILIES.filter(({ id, han }) => !chinese || han || id === family.id)
  return (
    <div className="phone-typing__faces" role="group" aria-label={t('page.face')}>
      {offered.map((item) => (
        <MediaTile key={item.id} size="sm" caption="hidden" aspectRatio={3} label={nameOf(item)} pressed={item.id === family.id} onPressedChange={() => words.style({ face: faceIn(item, weight) })} media={<span className="phone-typing__face" aria-hidden><FamilyLook family={item} name={nameOf(item)} /></span>} />
      ))}
    </div>
  )
}

function Setting({ editor, element: { text }, words: { style, styled } }: PartProps & { editor: LayoutEditor }) {
  const { t } = useI18n()
  return (
    <FieldRows value>
      <Section title={t('phone.typing.set')}>
        <TextLook faceless id="phone-text" text={text} palette={editor.resolved!.palette} onChange={style} onPreview={(patch) => editor.preview(patch && styled(patch))} />
        <NumberRow id="phone-text-leading" label={t('page.leading')} value={text.leading} range={TEXT_RANGES.leading} step={0.05} pace={0.01} home={TEXT_DEFAULTS.leading} onChange={(leading) => style({ leading }, 'leading')} />
        <NumberRow id="phone-text-tracking" label={t('page.tracking')} value={text.tracking} range={TEXT_RANGES.tracking} step={10} pace={2} home={TEXT_DEFAULTS.tracking} onChange={(tracking) => style({ tracking }, 'tracking')} />
        <SwitchField id="phone-text-vertical" label={t('page.vertical')} checked={text.vertical} onChange={(vertical) => style({ vertical: vertical || undefined })} />
      </Section>
    </FieldRows>
  )
}

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../i18n/context'
import { layerTransform, type Layer } from '../page/render'
import { caretBox, indexAt, lineEnd, lineFrom, spansOf, stopsOf, type Piece } from './caret'
import { printsOf } from './copy'
import { isText, patchOverride } from './document'
import { titleIn } from './letters'
import { elementsOn } from './sheets'
import type { LayoutEditor } from './useLayoutEditor'
import { useTypedLetters } from './useTypedLetters'
import { useTypedWords } from './useTypedWords'

type TextLayer = Extract<Layer, { kind: 'text' }>

interface InlineTypingProps {
  editor: LayoutEditor
  /** As the playhead has them: the caret goes with the words. */
  layers: readonly Layer[]
  /** The text that was opened. */
  element: string
  /** Where the field lies: over the canvas, at the caret, so that a phone keeps it in sight and an input method opens there. */
  host: HTMLElement
  view: { zoom: number; x: number; y: number }
  /** A finger holds it. */
  touch: boolean
  onEnd: () => void
}

/** The most the caret is wide, screen px. */
const CARET = 2

/**
 * Typing on the page itself: the words stay as they are drawn, in their face, turn and effects. A field that is not seen
 * has the keyboard, and its caret and what is chosen in it are drawn over the words.
 */
export function InlineTyping({ editor, layers, element, host, view, touch, onEnd }: InlineTypingProps) {
  const { t } = useI18n()
  const { page } = editor.held
  const elements = elementsOn(page, editor.inside.side)
  // What is written together is found once: while it is typed in, it says something else.
  const [letters] = useState(() => {
    const ids = titleIn(page, elements)
    return ids.includes(element) ? ids : []
  })
  const [prints] = useState(() => (letters.length ? [] : printsOf(elements, element)))
  const ids = letters.length ? letters : [element]
  const texts = ids.flatMap((id) => elements.filter(isText).find((item) => item.id === id && !page.overrides?.[id]?.hidden) ?? [])
  const text = letters.length ? texts.map(({ text }) => text.trim()).join('') : (texts[0]?.text ?? '')

  const writeWords = useTypedWords(editor, prints, text)
  const writeLetters = useTypedLetters(editor, letters)
  /** The page has no empty text: the words are only hidden until the next ones come, and are back when none do. */
  const [emptied, setEmptied] = useState(false)
  const [composing, setComposing] = useState<string>()
  const [range, setRange] = useState<[number, number]>([0, text.length])

  // While they are hidden, or a font is on its way, the caret stands where the words last were.
  const drawn = texts.flatMap(({ id, text }) => {
    const layer = layers.find((item): item is TextLayer => item.id === id && item.kind === 'text')
    return layer?.runs.length ? [{ layer, text: letters.length ? text.trim() : text }] : []
  })
  const [last, setLast] = useState(drawn)
  const stale = drawn.length === texts.length && drawn.length > 0 && !emptied && (last.length !== drawn.length || drawn.some(({ layer, text }, i) => last[i].layer !== layer || last[i].text !== text))
  if (stale) setLast(drawn)
  const shown = stale ? drawn : last
  const pieces = shown.map(({ layer, text }): Piece => {
    const set = editor.held.resolved?.elements.find(({ id }) => id === layer.id)
    return { text, runs: layer.runs, align: set?.kind === 'text' ? set.align : 'start', step: layer.runs[0].size * (set?.kind === 'text' ? set.text.leading : 1) }
  })
  const stops = stopsOf(pieces)

  const field = useRef<HTMLTextAreaElement>(null)
  const groups = useRef<(SVGGElement | null)[]>([])
  useLayoutEffect(() => {
    // At once, within the press that asked for it: a phone opens its keyboard for no other.
    // There the page may move, or the keyboard would lie over the words.
    field.current!.focus({ preventScroll: !touch })
    field.current!.select()
  }, [touch])
  // Where the page took other words than were typed, as a title does without its spaces, the field would lose its place.
  useLayoutEffect(() => {
    const node = field.current!
    if (composing === undefined && document.activeElement === node && (node.selectionStart !== range[0] || node.selectionEnd !== range[1])) node.setSelectionRange(...range)
  }, [text, range, composing])
  const showWords = useEffectEvent(() => editor.preview(undefined))
  useEffect(() => {
    if (!emptied) return
    return () => showWords()
  }, [emptied])

  function take(words: string, from: number, to: number) {
    const before = (index: number) => (letters.length ? words.slice(0, index).replace(/\s+/gu, '').length : index)
    setRange([before(from), before(to)])
    write(words)
  }
  function write(words: string) {
    const empty = !words.trim()
    setEmptied(empty)
    if (empty) return editor.preview((now) => ids.concat(prints).reduce((next, id) => patchOverride(next, id, { hidden: true }), now))
    if (letters.length) writeLetters(words)
    else writeWords(words)
  }
  function choose(from: number, to = from) {
    field.current!.setSelectionRange(Math.min(from, to), Math.max(from, to), to < from ? 'backward' : 'forward')
    setRange([Math.min(from, to), Math.max(from, to)])
  }
  const pressed = useRef<number | undefined>(undefined)
  const meant = (event: PointerEvent) =>
    indexAt(
      stops,
      pieces.map((_, i) => {
        const matrix = groups.current[i]?.getScreenCTM()
        return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : { x: Infinity, y: Infinity }
      }),
    )

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Safari ends the composing before it tells of the Enter that did it; its code is then that of an input method.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    const { selectionStart, selectionEnd, selectionDirection } = event.currentTarget
    const back = selectionDirection === 'backward'
    const [held, moved] = back ? [selectionEnd, selectionStart] : [selectionStart, selectionEnd]
    const command = event.metaKey || event.ctrlKey
    const act = ((): (() => void) | undefined => {
      if (event.key === 'Escape' || (event.key === 'Enter' && (command || letters.length))) {
        return () => {
          // The next keys are for what is chosen.
          groups.current.find((node) => node)?.ownerSVGElement?.focus({ preventScroll: true })
          onEnd()
        }
      }
      // What was emptied is not written yet: a step back brings its words.
      if (emptied && command && event.key.toLowerCase() === 'z' && !event.shiftKey) {
        return () => {
          setEmptied(false)
          setRange([text.length, text.length])
        }
      }
      // The page's own steps: the field's know nothing of the sizes that went with the words.
      if (command && event.key.toLowerCase() === 'z') return event.shiftKey ? editor.redo : editor.undo
      if (command && event.key.toLowerCase() === 'y') return editor.redo
      if (command || event.altKey || emptied || !stops.length) return undefined
      // The lines are the page's, and not the field's.
      const to =
        event.key === 'ArrowUp' ? lineFrom(stops, moved, -1) : event.key === 'ArrowDown' ? lineFrom(stops, moved, 1) : event.key === 'Home' ? (letters.length ? 0 : lineEnd(stops, moved, 'start')) : event.key === 'End' ? (letters.length ? text.length : lineEnd(stops, moved, 'end')) : undefined
      return to === undefined ? undefined : () => choose(event.shiftKey ? held : to, to)
    })()
    if (!act) return
    event.preventDefault()
    event.stopPropagation()
    act()
  }

  const at = (index: number) => stops[Math.min(index, stops.length - 1)]
  const caret = emptied ? at(0) : at(range[0])
  const [from, to] = range
  const spans = emptied || from === to ? [] : spansOf(pieces, from, to)
  const line = caret && caretBox(caret)
  const seen = caret && shown[caret.piece].layer
  /** The foot of the caret on the canvas, screen px. */
  const foot = (() => {
    if (!line || !seen) return { x: 0, y: 0 }
    const { frame, rotate, shift, zoom } = seen
    const [cx, cy] = [frame.x + frame.w / 2, frame.y + frame.h / 2]
    const turn = (rotate * Math.PI) / 180
    const [dx, dy] = [(line.x2 - cx) * zoom, (line.y2 - cy) * zoom]
    return { x: (cx + shift.x + dx * Math.cos(turn) - dy * Math.sin(turn) - view.x) * view.zoom, y: (cy + shift.y + dx * Math.sin(turn) + dy * Math.cos(turn) - view.y) * view.zoom }
  })()
  const value = composing ?? (emptied ? '' : text)

  return (
    <>
      <g className="inline-typing" data-emptied={emptied || undefined}>
        {shown.map(({ layer }, i) => (
          <g
            key={layer.id}
            ref={(node) => {
              groups.current[i] = node
            }}
            transform={layerTransform(layer) || undefined}
          >
            <rect
              className="inline-typing__words"
              x={layer.box.x}
              y={layer.box.y}
              width={layer.box.w}
              height={layer.box.h}
              // The field keeps the keyboard.
              onMouseDown={(event) => event.preventDefault()}
              onDoubleClick={(event) => {
                event.stopPropagation()
                const word = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)].findLast(({ index }) => index <= from)
                if (word) choose(word.index, word.index + word.segment.length)
              }}
              onPointerDown={(event) => {
                event.stopPropagation()
                if (event.button !== 0 || emptied || composing !== undefined) return
                event.currentTarget.setPointerCapture(event.pointerId)
                const index = meant(event)
                pressed.current = event.shiftKey ? from : index
                choose(pressed.current, index)
                field.current!.focus({ preventScroll: true })
              }}
              onPointerMove={(event) => {
                if (pressed.current !== undefined) choose(pressed.current, meant(event))
              }}
              onPointerUp={(event) => {
                event.stopPropagation()
                pressed.current = undefined
              }}
              onPointerCancel={() => {
                pressed.current = undefined
              }}
            />
            {spans.filter(({ piece }) => piece === i).map(({ line, box }) => <rect key={line} className="inline-typing__chosen" x={box.x} y={box.y} width={box.w} height={box.h} />)}
            {caret?.piece === i && line && (emptied || from === to) ? <line key={`${range[0]} ${text}`} className="inline-typing__caret" {...line} strokeWidth={CARET} /> : null}
          </g>
        ))}
      </g>
      {createPortal(
        <div
          className="inline-typing__field"
          // eslint-disable-next-line atom63/no-inline-style -- where the caret is on screen, as custom properties
          style={{ '--caret-x': `${foot.x}px`, '--caret-y': `${foot.y}px` } as CSSProperties}
          data-composing={composing !== undefined || undefined}
        >
          {/* eslint-disable-next-line atom63/no-raw-control -- the keyboard's way to the words on the page; it is never seen */}
          <textarea
            ref={field}
            aria-label={t('page.words')}
            value={value}
            rows={1}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            onKeyDown={onKeyDown}
            onSelect={({ currentTarget: { selectionStart, selectionEnd } }) => composing === undefined && setRange([selectionStart, selectionEnd])}
            onChange={(event) => {
              const next = event.currentTarget.value
              if ((event.nativeEvent as InputEvent).isComposing) return setComposing(next)
              setComposing(undefined)
              take(next, event.currentTarget.selectionStart, event.currentTarget.selectionEnd)
            }}
            onCompositionEnd={(event) => {
              setComposing(undefined)
              take(event.currentTarget.value, event.currentTarget.selectionStart, event.currentTarget.selectionEnd)
            }}
            onBlur={({ currentTarget }) => {
              // Another window took the keyboard: the hand comes back to where it was.
              if (document.activeElement !== currentTarget) onEnd()
            }}
          />
          {/* What an input method has so far: the page takes only the characters it ends in. */}
          {composing === undefined ? null : (
            <span className="inline-typing__composing" aria-hidden>
              {composing.slice(from, composing.length - (emptied ? 0 : text.length - to))}
            </span>
          )}
        </div>,
        host,
      )}
    </>
  )
}

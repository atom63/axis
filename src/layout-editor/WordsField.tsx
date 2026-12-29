import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { TextareaField } from '../components/fields'
import { useI18n } from '../i18n/context'
import { frameRect } from '../page/grid'
import { gapsFilled, onGapsFilled } from '../tools/outlines'
import { patchElement, setFrame, type ElementPatch } from './document'
import { fitWords, standingOf, type Standing } from './fitWords'
import type { LayoutEditor } from './useLayoutEditor'

/** What the first letter typed found, and what the last one left. */
interface Typing {
  before: Standing
  /** The size as the page has it, which may have none. */
  size?: number
  left: string
}

const seen = ({ text, frame, rotate, grid }: Standing) => JSON.stringify([text, rotate, frame && frameRect(grid, frame)])

/** The words of a text element. A page has no empty text, so the field holds an emptied one until something is typed. */
export function WordsField({ id, editor, element, text }: { id: string; editor: LayoutEditor; element: string; text: string }) {
  const { t } = useI18n()
  const { page, resolved, layers, edit } = editor
  const [typed, setTyped] = useState<string>()
  const typing = useRef<Typing>(undefined)

  function write(words: string) {
    const now = resolved && standingOf(resolved, layers, element)
    // Whatever else changed the text since, an undo or its size, starts it over.
    if (now && typing.current?.left !== seen(now)) {
      const own = page.elements.find((item) => item.id === element)
      typing.current = { before: now, size: own && 'size' in own ? own.size : undefined, left: '' }
    }
    const { before, size } = typing.current ?? {}
    const fit = before && fitWords(before, words)
    if (before && fit) typing.current!.left = seen({ ...before, text: { ...before.text, text: words, size: fit.size }, frame: fit.frame })
    edit((page) => {
      const patch: ElementPatch = fit ? { text: words, size: fit.size === before!.text.size ? size : fit.size } : { text: words }
      const next = patchElement(page, element, patch)
      return fit?.frame ? setFrame(next, element, fit.frame) : next
    }, `${element}:text`)
  }

  // Characters whose outlines came after they were typed are measured once these are here.
  const filled = useSyncExternalStore(onGapsFilled, gapsFilled)
  const measure = useRef(() => {})
  useEffect(() => {
    measure.current = () => {
      const now = resolved && standingOf(resolved, layers, element)
      if (now && typing.current?.left === seen(now)) write(text)
    }
  })
  const [measured] = useState(filled)
  useEffect(() => {
    if (filled !== measured) measure.current()
  }, [filled, measured])

  return (
    <TextareaField
      id={id}
      label={t('page.words')}
      value={typed ?? text}
      onChange={(value) => {
        setTyped(value.trim() ? undefined : value)
        if (value.trim()) write(value)
      }}
    />
  )
}

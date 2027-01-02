import { useEffect, useEffectEvent, useState } from 'react'
import { printsOf } from './copy'
import { isText, patchElement, patchOverride } from './document'
import { resizeTitle, titleIn } from './letters'
import { elementsOn } from './sheets'
import type { LayoutEditor } from './useLayoutEditor'
import type { AxisPage, TextElement } from '../page/types'
import { useTypedLetters } from './useTypedLetters'
import { useTypedWords } from './useTypedWords'

/**
 * The words an opened text is part of, written as one: a title whose characters are elements of their own, or all the
 * prints of the same words. The page has no empty text: emptied words are only hidden until the next ones come.
 */
export function useWords(editor: LayoutEditor, element: string) {
  const { page } = editor.held
  const elements = elementsOn(page, editor.inside.side)
  // What is written together is found once: while it is typed in, it says something else.
  const [letters] = useState(() => {
    const ids = titleIn(page, elements)
    return ids.includes(element) ? ids : []
  })
  const [prints] = useState(() => (letters.length ? [] : printsOf(elements, element)))
  const ids = letters.length ? letters : [element]
  const all = [...new Set([...ids, ...prints])]
  const texts = ids.flatMap((id) => elements.filter(isText).find((item) => item.id === id && !page.overrides?.[id]?.hidden) ?? [])
  const text = letters.length ? texts.map(({ text }) => text.trim()).join('') : (texts[0]?.text ?? '')

  const writeWords = useTypedWords(editor, prints, text)
  const writeLetters = useTypedLetters(editor, letters)
  /** What was emptied. Once the page says something else, by a step back say, it is not empty any more. */
  const [gone, setGone] = useState<string>()
  const emptied = gone === text
  if (gone !== undefined && !emptied) setGone(undefined)
  const showWords = useEffectEvent(() => editor.preview(undefined))
  useEffect(() => {
    if (!emptied) return
    return () => showWords()
  }, [emptied])

  function write(words: string) {
    const empty = !words.trim()
    setGone(empty ? text : undefined)
    if (empty) return editor.preview((now) => all.reduce((next, id) => patchOverride(next, id, { hidden: true }), now))
    if (letters.length) writeLetters(words)
    else writeWords(words)
  }
  /** Sets all of the words alike. The prints of one text keep their own colours: that is what they are for. */
  const styled = (patch: Partial<Omit<TextElement, 'id'>>) => (now: AxisPage) => ('color' in patch ? ids : all).reduce((next, id) => patchElement(next, id, patch), now)
  function style(patch: Partial<Omit<TextElement, 'id'>>, touched?: string, then = (now: AxisPage) => now) {
    if (letters.length && patch.size !== undefined) resizeTitle(page, letters, patch.size)
    editor.edit((now) => then(styled(patch)(now)), touched && `${ids.join(' ')}:${touched}`)
  }

  return { letters: letters.length > 0, texts, text, emptied, write, restore: () => setGone(undefined), styled, style }
}

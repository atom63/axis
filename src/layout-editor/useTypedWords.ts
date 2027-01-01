import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { frameRect } from '../page/grid'
import { gapsFilled, onGapsFilled } from '../tools/outlines'
import { patchElement, setFrame, type ElementPatch } from './document'
import { faceFor, fitWords, standingOf, type Standing } from './fitWords'
import type { FaceName } from '../tools/layout/face'
import type { LayoutEditor } from './useLayoutEditor'

/** What the first letter typed found, and what the last one left. */
interface Typing {
  before: Standing
  /** The size and the face as the page has them, which may have none. */
  size?: number
  face?: FaceName
  left: string
}

const seen = ({ text, frame, rotate, grid }: Standing) => JSON.stringify([text, rotate, frame && frameRect(grid, frame)])

/** Typing in text elements that say the same: each takes the words in its own place. */
export function useTypedWords(editor: LayoutEditor, elements: readonly string[], text: string): (words: string) => void {
  const { page, resolved, layers, edit } = editor
  const typing = useRef(new Map<string, Typing>())

  function write(words: string) {
    const changes = elements.map((element) => {
      const now = resolved && standingOf(resolved, layers, element)
      // Whatever else changed the text since, an undo or its size, starts it over.
      if (now && typing.current.get(element)?.left !== seen(now)) {
        const own = page.elements.find((item) => item.id === element)
        typing.current.set(element, { before: now, ...(own && 'text' in own ? { size: own.size, face: own.face } : {}), left: '' })
      }
      const typed = typing.current.get(element)
      const face = typed && faceFor(resolved!, typed.before.text, words)
      const fit = typed && fitWords(typed.before, words, face)
      if (!typed || !fit) return { element, patch: { text: words } satisfies ElementPatch }
      const { before, size, face: own } = typed
      typed.left = seen({ ...before, text: { ...before.text, text: words, size: fit.size, face: face! }, frame: fit.frame })
      return { element, patch: { text: words, size: fit.size === before.text.size ? size : fit.size, face: face === before.text.face ? own : face } satisfies ElementPatch, frame: fit.frame }
    })
    edit(
      (page) =>
        changes.reduce((now, { element, patch, frame }) => {
          const next = patchElement(now, element, patch)
          return frame ? setFrame(next, element, frame) : next
        }, page),
      `${elements.join(' ')}:text`,
    )
  }

  // Characters whose outlines came after they were typed are measured once these are here.
  const filled = useSyncExternalStore(onGapsFilled, gapsFilled)
  const measure = useRef(() => {})
  useEffect(() => {
    measure.current = () => {
      const typed = elements.some((element) => {
        const now = resolved && standingOf(resolved, layers, element)
        return now && typing.current.get(element)?.left === seen(now)
      })
      if (typed) write(text)
    }
  })
  const [measured] = useState(filled)
  useEffect(() => {
    if (filled !== measured) measure.current()
  }, [filled, measured])

  return write
}

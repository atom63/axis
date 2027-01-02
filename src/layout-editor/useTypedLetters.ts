import { setText } from '../page/text'
import type { AxisPage, ResolvedText } from '../page/types'
import type { FaceName } from '../tools/layout/face'
import { isText } from './document'
import { faceFor } from './fitWords'
import { dealt, facesIn, keepTitle, refaceTitle, typedTitle, wordsIn, writeLetters } from './letters'
import type { LayoutEditor } from './useLayoutEditor'

/** One character may be this much wider than the widest was: they are drawn for the same square. */
const WIDER = 1.15
/** Room in which no line breaks, px. */
const ROOM = { x: 0, y: 0, w: 1e5, h: 1e5 }

const lengthOf = (text: ResolvedText, words: string, face: FaceName) => {
  const { box } = setText({ ...text, text: words, face }, ROOM, 'start', 'start')
  return text.vertical ? box.h : box.w
}

/** Typing in a title whose characters are elements of their own. None is longer than the longest was, and all keep one scale. */
export function useTypedLetters({ page, resolved, edit }: LayoutEditor, ids: readonly string[]): (words: string) => void {
  return (words) => {
    if (!resolved || !ids.length) return
    // Whatever else changed the title since, an undo or a hand on one of them, starts it over.
    const before = new Map(
      resolved.elements.flatMap((element) => {
        const own = page.elements.find(({ id }) => id === element.id)
        return element.kind === 'text' && own && isText(own) && ids.includes(element.id) ? [[element.id, { own, text: element.text }] as const] : []
      }),
    )
    const title = typedTitle(page, ids) ?? keepTitle({ ids, before, said: new Set([wordsIn(page, ids)]), faces: new Set([facesIn(page, ids)]) })
    refaceTitle(title, page, before)
    const places = [...title.before.values()]
    const dealtOut = dealt(words, ids.length)
    const shares = ids.flatMap((id, i) => {
      const place = title.before.get(id)
      return place && dealtOut[i] ? [{ id, ...place, words: dealtOut[i], face: faceFor(resolved, place.text, dealtOut[i]) }] : []
    })
    const room = Math.max(...places.map(({ text }) => lengthOf(text, text.text, text.face)))
    const most = Math.max(...shares.map(({ text, words, face }) => lengthOf(text, words, face)))
    const single = shares.every(({ words }) => Array.from(words).length === 1)
    const scale = most <= room * (single ? WIDER : 1) ? 1 : room / most
    const write = (now: AxisPage) =>
      writeLetters(now, ids, words, (id) => {
        const place = title.before.get(id)
        if (!place) return {}
        const { own, text } = place
        const face = shares.find((item) => item.id === id)?.face ?? text.face
        return { size: scale === 1 ? own.size : Math.floor(text.size * scale * 10) / 10, face: face === text.face ? own.face : face }
      })
    title.said.add(wordsIn(write(page), ids))
    title.faces.add(facesIn(write(page), ids))
    edit(write, `${ids.join(' ')}:text`)
  }
}

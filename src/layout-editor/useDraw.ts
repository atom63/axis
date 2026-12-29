import { toast } from '@atom63/ui-react'
import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n/context'
import { readDrawnParts, rememberDrawnParts, type DrawnPart } from '../lib/drawnParts'
import { restoreUploads } from '../lib/keptUploads'
import { nextPaint } from '../lib/nextPaint'
import type { Drawn } from './draw'
import { isFinished } from './sheets'
import type { LayoutEditor } from './useLayoutEditor'

/** Draws a card for the page in the editor: one press, one step back. `free`: nobody else is at work on the page. */
export function useDraw(editor: LayoutEditor, free: boolean) {
  const { t } = useI18n()
  const [parts, setParts] = useState(readDrawnParts)
  const [busy, setBusy] = useState(false)
  const recent = useRef<Drawn>(undefined)
  const latest = useRef(editor)
  useEffect(() => {
    latest.current = editor
  })

  async function draw() {
    if (busy || latest.current.arranging) return
    const { root, setArranging } = latest.current
    setBusy(true)
    setArranging({})
    try {
      // Arranging holds the page up: the button and the canvas say so first.
      await nextPaint()
      // A photo that is not back yet would be drawn as the tool's own.
      await restoreUploads()
      const { drawCard, remember, NONE_DRAWN } = await import('./draw')
      const words = { title: t('page.draw.title'), subtitle: t('page.draw.subtitle'), meta: t('page.draw.meta') }
      const card = await drawCard(root, parts, words, recent.current)
      // What a hand did meanwhile stays.
      if (latest.current.root !== root) return
      if (!card) throw new Error(t('flow.layout.failed'))
      const { refused } = card
      if (refused) toast.error(t(`page.generate.refused.${refused.refused}`, { text: refused.missing ?? '' }), { id: 'draw' })
      if (!card.page) return
      recent.current = remember(recent.current ?? NONE_DRAWN, card.page)
      latest.current.open(card.page)
    } catch (error) {
      toast.error(t('page.draw.failed', { error: error instanceof Error ? error.message : String(error) }), { id: 'draw' })
    } finally {
      setArranging(undefined)
      setBusy(false)
    }
  }

  return {
    /** Only the finished page is drawn, not a sheet on it or a back. */
    ready: free && isFinished(editor.inside),
    busy,
    disabled: !busy && !!editor.arranging,
    draw,
    parts,
    /** One part at least stays on: a draw of nothing is none. */
    toggle: (part: DrawnPart, on: boolean) => {
      const next = on ? [...parts, part] : parts.filter((item) => item !== part)
      if (!next.length) return
      setParts(next)
      rememberDrawnParts(next)
    },
  }
}

export type Draw = ReturnType<typeof useDraw>

import { useEffect, useState } from 'react'
import { effectsSupported } from '../effects/browser'
import { finishDefaults, type Finish } from '../finish/finish'
import { setText } from '../page/text'
import type { AxisPage, ResolvedText, ShapeColor } from '../page/types'
import { getFace } from '../tools/layout/face'
import { isCjk } from '../tools/layout/typeset'
import { drawSwatches, SQUARE } from './finishSwatches'

/** What words can be made of, in one tap: their outline, and what the printer does to them. Their face and colour stay. */
export interface WordLook {
  outline?: true
  finish?: Finish
}

const foil = (tint: Finish['tint']): Finish => ({ ...finishDefaults('foil'), tint })
const holo = (pattern: Finish['pattern']): Finish => ({ ...finishDefaults('holo'), pattern })

export const WORD_LOOKS = {
  none: {},
  outline: { outline: true },
  gold: { finish: foil('gold') },
  silver: { finish: foil('silver') },
  rose: { finish: foil('rose') },
  pillars: { finish: holo('pillars') },
  'cats-eye': { finish: holo('cats-eye') },
  shards: { finish: holo('shards') },
  rainbow: { finish: holo('rainbow') },
  red: { finish: foil('red') },
  blue: { finish: foil('blue') },
  ink: { finish: finishDefaults('ink') },
  uv: { finish: finishDefaults('uv') },
  emboss: { finish: finishDefaults('emboss') },
  'outline-gold': { outline: true, finish: foil('gold') },
  'outline-pillars': { outline: true, finish: holo('pillars') },
} as const satisfies Record<string, WordLook>
export type WordLookId = keyof typeof WORD_LOOKS

const ALL = Object.entries(WORD_LOOKS) as [WordLookId, WordLook][]
/** Without WebGL there is no finish to be seen. */
export const offeredLooks = () => ALL.filter(([, { finish }]) => !finish || effectsSupported())

/** The look some words have; `undefined` for one that is not among these. */
export const lookOf = (outline: boolean, finish?: Finish): WordLookId | undefined =>
  ALL.find(([, look]) => !!look.outline === outline && look.finish?.kind === finish?.kind && look.finish?.tint === finish?.tint && look.finish?.pattern === finish?.pattern)?.[0]

const SIDE = 1600
/** The room the words have on a tile, and the largest they get there, px. */
const ROOM = { w: 1280, h: 1000 }
/** Long enough for a hand that is still typing, ms. */
const REST = 250

/** As much of the words as a tile can show. */
export function sampleOf(words: string): string {
  const chars = Array.from(words.trim())
  if (chars.some(isCjk)) return chars.filter((char) => isCjk(char)).slice(0, 2).join('')
  return Array.from(words.trim().split(/\s+/u)[0]).slice(0, 3).join('')
}

function tile({ text, palette, look }: { text: ResolvedText; palette?: string; look: WordLook }): AxisPage {
  const { box } = setText({ ...text, size: 400 }, { x: 0, y: 0, w: 1e5, h: 1e5 }, 'start', 'start')
  const size = Math.floor(400 * Math.min(ROOM.w / box.w, ROOM.h / box.h))
  const blind = look.finish?.kind === 'emboss'
  // Words in the page's own ground need the ink behind them.
  const ground: ShapeColor = text.color === 'background' ? 'ink' : 'background'
  return {
    format: 'axis/2',
    canvas: '1:1',
    palette,
    ...(blind ? { paper: { kind: 'cotton' as const } } : {}),
    elements: [
      ...(blind ? [] : [{ id: 'ground', shape: [{ d: SQUARE, fill: ground }], fit: 'stretch' as const, frame: { x: 0, y: 0, w: SIDE, h: SIDE } }]),
      { id: 'words', text: text.text, face: text.face, color: text.color, size, align: 'center', anchor: 'center', frame: { x: 0, y: 0, w: SIDE, h: SIDE }, ...look },
    ],
  }
}

/** The words themselves in each look, in the face and the colour they have. The last pictures stay until the next are drawn. */
export function useWordLooks(text: ResolvedText, words: string, palette?: string) {
  const [pictures, setPictures] = useState<Partial<Record<WordLookId, string>>>({})
  const { face, color } = text
  const sample = sampleOf(words)
  const loaded = !!getFace(face)
  useEffect(() => {
    if (!sample || !loaded) return
    let gone = false
    const timer = setTimeout(() => {
      const shown: ResolvedText = { text: sample, face, color, size: 400, leading: 1, tracking: 0, vertical: false, outline: false }
      const looks = offeredLooks().map(([id]) => id)
      drawSwatches(looks, (id) => tile({ text: shown, palette, look: WORD_LOOKS[id] })).then(
        (drawn) => !gone && setPictures(drawn),
        () => undefined,
      )
    }, REST)
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [sample, loaded, face, color, palette])
  return pictures
}

import type { ImageRef } from '../config/types'
import type { AxisPage, GraphicElement, LayoutText, PageVersion } from '../page/types'
import { LAYOUT_TEXTS } from '../page/types'
import { allVersions, sameText } from '../page/versions'
import { tools } from '../tools'
import { isGraphic, isText, patchElement, swapGraphic, without } from './document'
import { drawsPhoto, photoInput, photoPatch, photoRef } from './photo'

/*
 * A page and its versions read as steps: the photo, the words, the picture a tool makes of the photo, the
 * arrangement, and the finished poster with its paper. Nothing of this is stored. Versions that agree on a step
 * share its node, so a change in either view makes the nodes part or meet by itself.
 */

export const STAGES = ['picture', 'text', 'graphic', 'layout', 'finished'] as const
export type Stage = (typeof STAGES)[number]

/** What a step leads to: a branch pulled out of a node changes that step. */
export const NEXT: Record<Stage, Stage> = { picture: 'graphic', text: 'layout', graphic: 'layout', layout: 'finished', finished: 'finished' }

export interface FlowNode {
  /** Its stage and what the step is: the same for two versions that agree on it. */
  key: string
  stage: Stage
  /** The versions that go through it. */
  versions: number[]
}

export interface Flow {
  versions: PageVersion[]
  /** The version that is open. */
  at: number
  /** By stage, and in a stage by their first version. */
  nodes: FlowNode[]
  wires: { from: string; to: string; versions: number[] }[]
}

/** The fields that finish a poster once it is arranged. */
const FINISH = ['effects', 'ink', 'paper', 'finish', 'light', 'wear', 'fold', 'slide', 'film', 'drops', 'mono'] as const

const toolOf = (element: GraphicElement) => tools.find(({ id }) => id === element.tool)

/** The picture a page is about: the one its layout was made round, else the first that is made of a photo, else the first. */
export function mainGraphic({ elements, layout, overrides }: PageVersion): GraphicElement | undefined {
  const pictures = elements.filter(isGraphic).filter((element) => !toolOf(element)?.piece && layout?.made?.[element.id] !== 'look' && !overrides?.[element.id]?.hidden)
  return pictures.find(({ id }) => id === layout?.picture) ?? pictures.find(({ tool }) => photoInput(tool)) ?? pictures[0]
}

/** The photo a picture is made of, its own or its preset's, with its crop and mask; undefined for a tool that takes none, or draws none in the form it has. */
export function photoOf(element: GraphicElement): { photo: ImageRef; cut: Record<string, unknown> } | undefined {
  const input = photoInput(element.tool)
  const tool = toolOf(element)
  if (!input || !tool || !drawsPhoto(tool, element.preset, element.parameters)) return undefined
  const preset = tool.presets.find(({ id }) => id === element.preset)?.inputs[input] ?? tool.inputs.find(({ id }) => id === input)?.defaultValue
  const own = element.inputs?.[input]
  const photo = typeof own === 'object' ? own : (own ?? preset) ? photoRef(String(own ?? preset)) : undefined
  return photo && { photo, cut: Object.fromEntries(Object.entries(element.inputs ?? {}).filter(([key]) => key.startsWith(`${input}.`))) }
}

const otherInputs = ({ tool, inputs = {} }: GraphicElement) => {
  const photo = photoInput(tool)
  return Object.fromEntries(Object.entries(inputs).filter(([key]) => !photo || (key !== photo && !key.startsWith(`${photo}.`))))
}

const isMade = ({ layout }: PageVersion, id: string) => (LAYOUT_TEXTS as readonly string[]).includes(layout?.made?.[id] ?? '')
/** Its words were arranged by the engine, which breaks them into as many elements as it likes. */
const isArranged = (version: PageVersion) => version.elements.some(({ id }) => isMade(version, id))

/** Words of a page: of a part of its arrangement, or of one text element. */
export interface Words {
  part?: LayoutText
  id?: string
  text: string
}

/** The page's words as they were written: an arranged page's by what they are to it, a piece of text of the hand's by itself. */
export function wordsOf(version: PageVersion): Words[] {
  const arranged = isArranged(version)
  const written = arranged ? LAYOUT_TEXTS.flatMap((part) => (version.layout?.[part]?.trim() ? [{ part, text: version.layout[part]! }] : [])) : []
  const byHand = version.elements.filter(isText).filter(({ id, text }) => !isMade(version, id) && !version.overrides?.[id]?.hidden && text.trim())
  return [...written, ...byHand.map(({ id, text }) => ({ id, text }))]
}

const letters = (text: string) => text.split(/[\s·]+/u).filter(Boolean)

/** What a step is in one version, as far as it matters to the node; undefined where the version has no such step. */
function stepOf(version: PageVersion, stage: Stage, at: number): unknown {
  const main = mainGraphic(version)
  if (stage === 'picture') return main && photoOf(main)
  if (stage === 'graphic') return main && { photo: photoOf(main), picture: without({ ...main, id: undefined, frame: undefined, align: undefined, anchor: undefined, inputs: undefined }), words: otherInputs(main) }
  // The same words stay one step, whether they lie as they were put down or were arranged.
  if (stage === 'text') return wordsOf(version).flatMap(({ text }) => letters(text)).sort().join(' ') || undefined
  return stage === 'layout' ? unfinished(version) : at
}

/** A version without what finishes it. */
export function unfinished(version: PageVersion): PageVersion {
  return without({ ...version, ...Object.fromEntries(FINISH.map((field) => [field, undefined])) }) as PageVersion
}

export function readFlow(page: AxisPage): Flow {
  const { list, at } = allVersions(page)
  const nodes = new Map<string, FlowNode>()
  const wires = new Map<string, Flow['wires'][number]>()
  const paths = list.map((version, index) => {
    const path: Partial<Record<Stage, string>> = {}
    for (const stage of STAGES) {
      const step = stepOf(version, stage, index)
      if (step === undefined) continue
      const key = `${stage}:${sameText(step)}`
      path[stage] = key
      const node = nodes.get(key) ?? { key, stage, versions: [] }
      node.versions.push(index)
      nodes.set(key, node)
    }
    return path
  })
  for (const [index, path] of paths.entries())
    for (const [stage, from] of Object.entries(path) as [Stage, string][]) {
      const to = path[NEXT[stage]]
      if (!to || to === from) continue
      const key = `${from}>${to}`
      const wire = wires.get(key) ?? { from, to, versions: [] }
      wire.versions.push(index)
      wires.set(key, wire)
    }
  return { versions: list, at, nodes: [...nodes.values()].sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) || a.versions[0] - b.versions[0]), wires: [...wires.values()] }
}

export const nodeOf = ({ nodes }: Flow, stage: Stage, version: number): FlowNode | undefined => nodes.find((node) => node.stage === stage && node.versions.includes(version))

/** Which step an element belongs to. */
export function stageOf(version: PageVersion, id: string | undefined): Stage {
  const element = version.elements.find((item) => item.id === id)
  if (!element) return 'finished'
  if (isText(element)) return 'text'
  return element.id === mainGraphic(version)?.id ? 'graphic' : 'layout'
}

/** Another photo in the main picture. */
export function withPhoto(version: PageVersion, photo: string): PageVersion {
  const main = mainGraphic(version)
  return main && photoInput(main.tool) ? patchElement(version, main.id, photoPatch(main, photo)) : version
}

/** Another tool or preset for the main picture, of the same photo. */
export function withGraphic(version: PageVersion, toolId: string, preset: string): PageVersion {
  const main = mainGraphic(version)
  const tool = tools.find(({ id }) => id === toolId)
  if (!main || !tool) return version
  const input = photoInput(toolId)
  const shown = photoOf(main)
  // The photo of a preset is not among the picture's own, and the next tool would bring another one.
  const own = shown && input ? patchElement(version, main.id, { inputs: { ...main.inputs, [photoInput(main.tool)!]: shown.photo } }) : version
  return swapGraphic(own, main.id, tool, preset, input)
}

/** Only the main picture, over the whole canvas: how its node looks. */
export function pictureAlone(version: PageVersion): PageVersion {
  const main = mainGraphic(version)
  return without({ format: version.format, canvas: main?.canvas ?? version.canvas, palette: version.palette, t: version.t, elements: main ? [without({ ...main, frame: undefined, align: undefined, anchor: undefined })] : [] })
}

/** The fields a hand writes the words of a step in: of the version whose words are the least joined. */
export function wordFields({ versions }: Flow, node: FlowNode): Words[] {
  const each = node.versions.map((index) => wordsOf(versions[index]))
  return each.reduce((most, words) => (words.length > most.length ? words : most))
}

const APART = /[\s·]/u
/** Where `sought` stands in `text` as whole words, however either is broken into lines, clear of what is `taken`. */
function spotOf(text: string, sought: string, taken: [number, number][]): [number, number] | undefined {
  const own = [...text.matchAll(/[^\s·]/gu)].map(({ 0: letter, index }) => ({ letter, at: index, end: index + letter.length }))
  const look = [...sought].filter((letter) => !APART.test(letter))
  if (!look.length) return undefined
  const ends = (at: number) => at <= 0 || at >= text.length || APART.test(text[at]) || APART.test(text[at - 1])
  for (let start = 0; start + look.length <= own.length; start += 1) {
    if (look.some((letter, index) => own[start + index].letter !== letter)) continue
    const [from, to] = [own[start].at, own[start + look.length - 1].end]
    if (ends(from) && ends(to) && taken.every(([a, b]) => to <= a || from >= b)) return [from, to]
  }
  return undefined
}

/** Where each field stands in words that say the same but may be joined another way: a place of its own, so equal ones stay apart. `own`: only in the part or the element it names. */
function placesOf(words: Words[], fields: Words[], own: boolean) {
  const places = new Map<number, { word: number; spot: [number, number] }>()
  const taken = words.map((): [number, number][] => [])
  const settle = (whole: boolean, fits: (field: Words, word: Words) => boolean) => {
    // The longest first, so that a short one does not take a place inside it.
    for (const field of [...fields.keys()].sort((a, b) => fields[b].text.length - fields[a].text.length || a - b)) {
      if (places.has(field)) continue
      for (const word of words.keys()) {
        const { text } = words[word]
        const spot = fits(fields[field], words[word]) && (!whole || letters(text).join('') === letters(fields[field].text).join('')) ? spotOf(text, fields[field].text, taken[word]) : undefined
        if (!spot) continue
        places.set(field, { word, spot })
        taken[word].push(spot)
        break
      }
    }
  }
  const same = (field: Words, word: Words) => field.id === word.id && field.part === word.part
  settle(true, same)
  if (!own) settle(true, () => true)
  settle(false, same)
  if (!own) settle(false, () => true)
  return places
}

/** `texts` in place of `fields`, all at once; undefined where a changed one has no place. */
function replaceWords(words: Words[], fields: Words[], texts: string[], places: ReturnType<typeof placesOf>): string[] | undefined {
  const changed = [...fields.keys()].filter((field) => texts[field] !== fields[field].text)
  if (changed.some((field) => !places.has(field))) return undefined
  const next = words.map(({ text }) => text)
  for (const field of changed.sort((a, b) => places.get(b)!.spot[0] - places.get(a)!.spot[0])) {
    const { word, spot } = places.get(field)!
    next[word] = next[word].slice(0, spot[0]) + texts[field] + next[word].slice(spot[1])
  }
  return next
}

/** A version with new words. `arrange`: the lines of its arrangement still say the old ones. */
export function reword(version: PageVersion, fields: Words[], texts: string[]): { version: PageVersion; arrange: boolean } | undefined {
  const words = wordsOf(version)
  const next = replaceWords(words, fields, texts, placesOf(words, fields, false))
  if (!next) return undefined
  const layout = { ...version.layout }
  const said = new Map<string, string>()
  let arrange = false
  for (const [index, { part, id, text }] of words.entries()) {
    if (next[index] === text) continue
    if (id !== undefined) said.set(id, next[index])
    else if (part) {
      layout[part] = next[index]
      arrange = true
    }
  }
  const elements = version.elements.map((element) => (said.has(element.id) ? { ...element, text: said.get(element.id)! } : element)) as PageVersion['elements']
  return { version: { ...version, elements, ...(arrange ? { layout } : {}) }, arrange }
}

/** The same for an arrangement a hand has changed: the words go into the lines that say them, and everything stays where it is. Undefined where a changed text runs over several lines. */
export function rewordInPlace(version: PageVersion, fields: Words[], texts: string[]): PageVersion | undefined {
  const said = reword(version, fields, texts)?.version
  if (!said) return undefined
  const words = wordsOf(version)
  const places = placesOf(words, fields, false)
  // A field as this version knows it: a short text is not to be found in a line of the title.
  const own = fields.map(({ text }, index): Words => ({ ...words[places.get(index)?.word ?? -1], text }))
  const texted = version.elements.filter(isText)
  const lines = texted.map(({ id, text }): Words => (isMade(version, id) ? { part: version.layout!.made![id] as LayoutText, text } : { id, text }))
  const next = replaceWords(lines, own, texts, placesOf(lines, own, true))
  if (!next) return undefined
  const byId = new Map(texted.map(({ id }, index) => [id, next[index]]))
  return { ...said, elements: version.elements.map((element) => (isText(element) && byId.get(element.id) !== element.text ? { ...element, text: byId.get(element.id)! } : element)) }
}

/** Whether a line of its arrangement is locked, so that new words cannot arrange it anew. */
export const isHeld = (version: PageVersion): boolean => Object.keys(version.layout?.made ?? {}).some((id) => isMade(version, id) && version.overrides?.[id]?.locked)

/** The paper a version is printed on. */
export const withPaper = (version: PageVersion, paper: PageVersion['paper']): PageVersion => without({ ...version, paper })

/** A version arranged as another one is, with its own paper and finish. */
export const arrangedAs = (version: PageVersion, arranged: PageVersion): PageVersion => ({ ...unfinished(arranged), ...without(Object.fromEntries(FINISH.map((field) => [field, version[field]]))) }) as PageVersion

/** The name of a version: A, B, C and so on. */
export const versionName = (index: number): string => (index < 26 ? String.fromCharCode(65 + index) : String(index + 1))

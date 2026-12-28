import type opentype from 'opentype.js'
import { commandOf, numbersOf, shapeAt, type OutlineCommand, type OutlineShape } from './outlinePath'
import type { ToolAssetLoader } from './types'

/*
 * The outlines of a font file. A Chinese font is one to five megabytes, and a page writes a few dozen of its characters:
 * a build therefore puts beside each a table of its characters and a file with one outline after the other
 * (`scripts/glyph-stores.ts`), and only the outlines that a text needs are fetched. They are the font's own, number for number, so a drawing is the
 * same either way. A small font is one table with every outline in it, so nothing here needs a font parser. Whatever goes wrong or was not foreseen, the whole font is loaded instead.
 */

export interface GlyphTable {
  unitsPerEm: number
  /** Each character's code, as the step from the one before it. */
  codes: number[]
  /** How many bytes its outline takes. */
  sizes: number[]
  advances: number[]
  /** The outlines nearly every text needs, by their characters' codes. */
  base: Record<string, string>
}

/** An outline as text, with every number as the font has it. */
export const writeOutline = (commands: { type: OutlineCommand['type'] }[]) => commands.map((command) => command.type + numbersOf(command).join(' ')).join('')

export const readOutline = (text: string): OutlineCommand[] =>
  Array.from(text.matchAll(/([MLQCZ])([^MLQCZ]*)/g), ([, type, values]) => commandOf(type as OutlineCommand['type'], values.split(' ').map(Number)))

/** What a drawing takes from a character: `index` is 0 where the font does not have it. */
export interface OutlineGlyph {
  index: number
  unicode?: number
  advanceWidth?: number
  getPath: (x: number, y: number, size: number) => OutlineShape
}

/** More characters than this at once, and the whole font is the shorter way. */
const MANY = 400
/** Two outlines this near each other in the file are fetched as one piece, in bytes. */
const NEAR = 1024
/** An outline was asked for that has not been fetched. */
export class OutlineMissing extends Error {
  store: GlyphStore
  constructor(store: GlyphStore, char: string) {
    super(`The outline of ${char} is not loaded`)
    this.store = store
  }
}

interface Place {
  at: number
  size: number
  advance: number
}

/** A font of which only the outlines asked for are here. */
export class GlyphStore {
  private places = new Map<number, Place>()
  private glyphs = new Map<number, OutlineGlyph>()
  private coming = new Map<number, Promise<void>>()
  private whole?: opentype.Font
  private wholeComing?: Promise<void>
  private table: GlyphTable
  private url: string
  private loadWhole: () => Promise<opentype.Font>

  constructor(table: GlyphTable, url: string, loadWhole: () => Promise<opentype.Font>) {
    this.table = table
    this.url = url
    this.loadWhole = loadWhole
    let code = 0
    let at = 0
    table.codes.forEach((step, index) => {
      code += step
      this.places.set(code, { at, size: table.sizes[index], advance: table.advances[index] })
      at += table.sizes[index]
    })
    for (const [base, outline] of Object.entries(table.base)) this.keep(Number(base), outline)
  }

  get unitsPerEm() {
    return this.table.unitsPerEm
  }

  /** Whether the font draws the character, known without its outline. */
  has(char: string) {
    return this.places.has(char.codePointAt(0)!)
  }

  /** Whether the font draws the character and its outline is not here yet. */
  waits(char: string) {
    return !this.whole && this.has(char) && !this.glyphs.has(char.codePointAt(0)!)
  }

  charToGlyph(char: string): OutlineGlyph {
    if (this.whole) return this.whole.charToGlyph(char) as OutlineGlyph
    if (this.waits(char)) throw new OutlineMissing(this, char)
    return this.glyphs.get(char.codePointAt(0)!) ?? { index: 0, unicode: undefined, advanceWidth: 0, getPath: () => shapeAt([], 1, 0, 0, 1) }
  }

  /** Fetches the outlines of a text that are not here yet; undefined when all of them are. */
  load(text: string): Promise<void> | undefined {
    const wanted = [...new Set(text)].filter((char) => this.waits(char)).map((char) => char.codePointAt(0)!)
    if (!wanted.length) return undefined
    if (wanted.length > MANY) return this.complete()
    const fresh = wanted.filter((code) => !this.coming.has(code)).sort((a, b) => a - b)
    const pieces: number[][] = []
    let end = -Infinity
    for (const code of fresh) {
      const { at, size } = this.places.get(code)!
      if (at - end > NEAR) pieces.push([])
      pieces.at(-1)!.push(code)
      end = at + size
    }
    for (const piece of pieces) {
      const pending = this.fetchPiece(piece)
        .catch(() => this.complete())
        .finally(() => piece.forEach((code) => this.coming.delete(code)))
      piece.forEach((code) => this.coming.set(code, pending))
    }
    return Promise.all(wanted.map((code) => this.coming.get(code))).then(() => undefined)
  }

  get isCompleting() {
    return !!this.wholeComing
  }

  /** Loads the whole font, once, unless every outline is here. */
  complete(): Promise<void> {
    if (this.glyphs.size === this.places.size) return Promise.resolve()
    this.wholeComing ??= this.loadWhole().then(
      (font) => {
        this.whole = font
      },
      (error: unknown) => {
        this.wholeComing = undefined
        throw error
      },
    )
    return this.wholeComing
  }

  private keep(code: number, outline: string) {
    const commands = readOutline(outline)
    this.glyphs.set(code, { index: 1, unicode: code, advanceWidth: this.places.get(code)!.advance, getPath: (x, y, size) => shapeAt(commands, this.table.unitsPerEm, x, y, size) })
  }

  private async fetchPiece(codes: number[]) {
    const from = this.places.get(codes[0])!.at
    const last = this.places.get(codes.at(-1)!)!
    const range = `${from}-${last.at + last.size - 1}`
    // An address for each part: a browser asks for the parts of one address one after the other.
    const response = await fetch(`${this.url}?${range}`, { headers: { Range: `bytes=${range}` } })
    if (response.status !== 206) {
      // The whole file of outlines is larger than the font.
      await response.body?.cancel()
      throw new Error(`${this.url}: ${response.status}`)
    }
    const bytes = await response.arrayBuffer()
    if (bytes.byteLength !== last.at + last.size - from) throw new Error(`${this.url}: ${bytes.byteLength} bytes`)
    await Promise.all(
      codes.map(async (code) => {
        const { at, size } = this.places.get(code)!
        const packed = new Blob([bytes.slice(at - from, at - from + size)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
        this.keep(code, await new Response(packed).text())
      }),
    )
  }
}

export type OutlineFont = opentype.Font | GlyphStore

/** Whether a character's outline is still to come. */
export const waitsFor = (font: OutlineFont, char: string) => font instanceof GlyphStore && font.waits(char)

// Node, which has no such thing, runs this file too.
const env = (import.meta as { env?: { BASE_URL: string; AXIS_GLYPHS?: Record<string, string> } }).env
/** The tables and outlines a build made, by font file. */
const STORES = env?.AXIS_GLYPHS

const fonts = new Map<string, Promise<OutlineFont>>()
const stores = new Set<GlyphStore>()

/** Opens a font file, once for whoever draws with it. */
export function openFont(path: string, loadAsset: ToolAssetLoader): Promise<OutlineFont> {
  let pending = fonts.get(path)
  if (!pending) {
    const whole = async () => {
      const [{ default: parser }, file] = await Promise.all([import('opentype.js'), loadAsset(path)])
      return parser.parse(file)
    }
    const store = typeof DecompressionStream === 'undefined' ? undefined : STORES?.[path]
    pending = (store ? openStore(store, whole).catch(whole) : whole()).catch((error: unknown) => {
      fonts.delete(path)
      throw error
    })
    fonts.set(path, pending)
  }
  return pending
}

async function openStore(name: string, whole: () => Promise<opentype.Font>) {
  const address = (type: string) => new URL(`${env!.BASE_URL}assets/glyphs/${name}.${type}`, globalThis.location.href).href
  const response = await fetch(address('json'))
  if (!response.ok) throw new Error(`${name}: ${response.status}`)
  const store = new GlyphStore((await response.json()) as GlyphTable, address('bin'), whole)
  stores.add(store)
  return store
}

/** Fetches what the open fonts lack of a text; undefined when they have all of it. */
export function loadOutlines(text: string): Promise<void> | undefined {
  const waiting = [...stores].map((store) => store.load(text)).filter((one) => one !== undefined)
  return waiting.length ? Promise.all(waiting).then(() => undefined) : undefined
}

/** Loads the open fonts whole: for work that measures words it was not told of beforehand, and whose result is kept. */
export const completeOutlines = () => Promise.all([...stores].map((store) => store.complete())).then(() => undefined)

let strict = false
let gaps = 0
let filling = 0
let filled = 0
const listeners = new Set<() => void>()

/**
 * An outline that is not here is asked for. A drawing that must be whole stops (`withOutlines`); on a page someone
 * looks at it leaves a gap, and the whole font is loaded, after which the page is drawn again.
 */
export function meetGap(font: OutlineFont, char: string) {
  if (!(font instanceof GlyphStore)) return
  if (strict) throw new OutlineMissing(font, char)
  gaps += 1
  if (font.isCompleting) return
  filling += 1
  void font
    .complete()
    .catch(() => undefined)
    .finally(() => {
      filling -= 1
      filled += 1
      listeners.forEach((listener) => listener())
    })
}

/** How many gaps were met so far: what was measured while this changed must not be remembered. */
export const gapsMet = () => gaps

/** Whether a font is being loaded because of a gap. */
export const gapsOpen = () => filling > 0

/** Hears of a gap that was filled; `gapsFilled` changes then. Returns the unsubscribe. */
export function onGapsFilled(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const gapsFilled = () => filled

/** Runs a drawing that must have every outline: where one is missing, its font is loaded whole and the drawing starts again. */
export async function withOutlines<T>(draw: () => T): Promise<T> {
  for (;;) {
    let missing: OutlineMissing
    strict = true
    try {
      return draw()
    } catch (error) {
      if (!(error instanceof OutlineMissing)) throw error
      missing = error
    } finally {
      strict = false
    }
    await missing.store.complete()
  }
}

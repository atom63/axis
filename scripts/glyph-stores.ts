import { createHash } from 'node:crypto'
import { globSync, readFileSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { deflateRawSync } from 'node:zlib'
import opentype from 'opentype.js'
import type { Plugin } from 'vite'
import { writeOutline, type GlyphTable } from '../src/tools/outlines'

/** From this size on, a font's outlines are fetched one by one; a smaller font is one file with all of them. */
const LARGE = 1_000_000
/** Changes when the files below are written another way. */
const FORMAT = 3

/** Letters, digits, punctuation and full-width forms, and the characters that lines are measured by (`linesOf` in `type/setter.ts`). */
const inBase = (code: number) => code < 0x100 || (code >= 0x2000 && code < 0x2070) || (code >= 0x3000 && code < 0x3040) || (code >= 0xff00 && code < 0xffef) || '国田固門'.includes(String.fromCodePoint(code))

/** A font's table and its outlines, packed one by one in the order of the table. */
export function glyphStore(file: Buffer): { table: GlyphTable; outlines: Buffer } {
  const font = opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength))
  const large = file.length > LARGE
  const table: GlyphTable = { unitsPerEm: font.unitsPerEm, codes: [], sizes: [], advances: [], base: {} }
  const packed: Buffer[] = []
  let before = 0
  const { glyphIndexMap } = font.tables.cmap as unknown as { glyphIndexMap: Record<string, number> }
  for (const code of Object.keys(glyphIndexMap).map(Number).sort((a, b) => a - b)) {
    const glyph = font.charToGlyph(String.fromCodePoint(code))
    if (glyph.index === 0 || glyph.unicode === undefined) continue
    const outline = writeOutline((glyph.path as opentype.Path).commands)
    const bytes = deflateRawSync(outline, { level: 9 })
    table.codes.push(code - before)
    table.sizes.push(bytes.length)
    table.advances.push(glyph.advanceWidth ?? font.unitsPerEm)
    if (!large || inBase(code)) table.base[code] = outline
    packed.push(bytes)
    before = code
  }
  return { table, outlines: large ? Buffer.concat(packed) : Buffer.alloc(0) }
}

/** The fonts that are taken apart (the rare characters, `-extra`, are loaded whole when a text has one), and the name each one's files have in a build: another one whenever the font changes. */
export function glyphStoreNames(): Record<string, string> {
  const files = globSync('public/fonts/*.{woff,ttf}').filter((file) => !file.endsWith('-extra.woff'))
  return Object.fromEntries(
    files.sort().map((file) => {
      const hash = createHash('sha256').update(String(FORMAT)).update(readFileSync(file)).digest('hex').slice(0, 10)
      return [`fonts/${basename(file)}`, `${basename(file, extname(file))}-${hash}`]
    }),
  )
}

/** Puts them into the build. */
export function glyphStores(names: Record<string, string>): Plugin {
  return {
    name: 'axis-glyph-stores',
    apply: 'build',
    generateBundle() {
      for (const [path, name] of Object.entries(names)) {
        const { table, outlines } = glyphStore(readFileSync(`public/${path}`))
        this.emitFile({ type: 'asset', fileName: `assets/glyphs/${name}.json`, source: JSON.stringify(table) })
        if (outlines.length) this.emitFile({ type: 'asset', fileName: `assets/glyphs/${name}.bin`, source: outlines })
      }
    },
  }
}

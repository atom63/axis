/**
 * The outlines a build takes out of its large fonts (`scripts/glyph-stores.ts`) are the fonts' own: the same path,
 * the same bounds and the same width for every character. Also what happens where they cannot be had.
 */
import { readFileSync } from 'node:fs'
import opentype from 'opentype.js'
import { GlyphStore, OutlineMissing, withOutlines, type OutlineGlyph } from '../src/tools/outlines'
import { glyphStore, glyphStoreNames } from './glyph-stores'

const problems: string[] = []
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${said}`)
  if (!ok) problems.push(said)
}

let served: { bytes: Buffer; ranges: boolean; asked: number }
globalThis.fetch = (async (_url: string, init: { headers: { Range: string } }) => {
  served.asked += 1
  if (!served.ranges) return new Response(new Uint8Array(served.bytes), { status: 200 })
  const [from, to] = init.headers.Range.slice('bytes='.length).split('-').map(Number)
  return new Response(new Uint8Array(served.bytes.subarray(from, to + 1)), { status: 206 })
}) as typeof fetch

/** What a drawing takes from a glyph. */
const drawn = (glyph: OutlineGlyph, size: number) => {
  if (glyph.index === 0 || glyph.unicode === undefined) return 'none'
  const path = glyph.getPath(0, 0, size)
  const { x1, y1, x2, y2 } = path.getBoundingBox()
  return JSON.stringify([path.toPathData(1), x1, y1, x2, y2, glyph.advanceWidth])
}

const paths = Object.keys(glyphStoreNames())
check(paths.length > 0, `${paths.length} fonts are taken apart`)
let tried = false
for (const path of paths) {
  const file = readFileSync(`public/${path}`)
  const font = opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength))
  const { table, outlines } = glyphStore(file)
  let whole = 0
  const open = () =>
    new GlyphStore(table, 'outlines', async () => {
      whole += 1
      return font
    })
  served = { bytes: outlines, ranges: true, asked: 0 }
  const store = open()
  let code = 0
  // Every character of a small font; of a large one every ninth, another ninth for each font. And some that no font has.
  const chars = table.codes.map((step) => String.fromCodePoint((code += step))).filter((_, index) => !outlines.length || index % 9 === paths.indexOf(path) % 9)
  for (let at = 0; at < chars.length; at += 300) await store.load(chars.slice(at, at + 300).join(''))
  const differ = [...chars, '\u{1f600}', '\ue000'].filter((char) => drawn(store.charToGlyph(char), 1000) !== drawn(font.charToGlyph(char) as OutlineGlyph, 1000))
  check(!differ.length && whole === 0, `${path}: ${chars.length} characters drawn as the font draws them${differ.length ? `, but not ${differ.slice(0, 10).join('')}` : ''}`)

  const claims = [...chars, ...Array.from({ length: 0x250 }, (_, at) => String.fromCodePoint(at)), '\u{1f600}'].filter((char) => store.has(char) !== font.charToGlyphIndex(char) > 0)
  if (claims.length) check(false, `${path}: ${JSON.stringify(claims.slice(0, 10).join(''))} is taken for drawn, or for missing, where the font says otherwise`)
  if (!outlines.length) {
    await store.complete()
    if (whole || served.asked) check(false, `${path}: a small font is asked for again`)
    continue
  }

  if (tried) continue
  tried = true
  const pair = '船海'
  served.asked = 0
  const again = open()
  await Promise.all([again.load(pair), again.load(pair)])
  check(served.asked <= 2 && again.load(pair) === undefined, 'an outline is fetched once')

  const gap = open()
  const draw = () => drawn(gap.charToGlyph(pair[0]), 1000)
  let stopped = false
  try {
    draw()
  } catch (error) {
    stopped = error instanceof OutlineMissing
  }
  check(stopped, 'a missing outline is never taken for an empty one')
  check((await withOutlines(draw)) === drawn(font.charToGlyph(pair[0]) as OutlineGlyph, 1000) && whole === 1, 'a drawing that meets one starts again with the whole font')

  served.ranges = false
  const plain = open()
  await plain.load(pair)
  check(whole === 2 && drawn(plain.charToGlyph(pair[1]), 1000) === drawn(font.charToGlyph(pair[1]) as OutlineGlyph, 1000), 'a server that sends no parts gives the whole font')
}
if (problems.length) process.exit(1)

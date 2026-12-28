import { createHash } from 'node:crypto'
import { globSync, readFileSync, statSync } from 'node:fs'

/** What a tool's drawing depends on: the code, the libraries, and the fonts, photos and drawings it loads. */
const SOURCES = [
  'src/**/*',
  'package-lock.json',
  'public/{fonts,samples,objects,drawings,materials}/**/*',
]

/** Of the code, only what surely draws no picture is left out, so that a new folder counts. */
const NOT_DRAWN = /^src\/(components|pages|i18n|styles|library)\b/

/** A hash of them: the browser keeps drawings under it, so one made by other code is never shown. */
export function drawingVersion(): string {
  const hash = createHash('sha256')
  for (const file of globSync(SOURCES).sort()) if (!NOT_DRAWN.test(file) && statSync(file).isFile()) hash.update(file).update(readFileSync(file))
  return hash.digest('hex').slice(0, 12)
}

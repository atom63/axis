/**
 * Draws the tools' small pictures ahead: each tool's tile, the thumbnail of each preset and what each option of a list
 * looks like, into `public/previews/`,
 * with the list of them in `src/render/*Stills.generated.json`. Run it after a tool draws differently or gets a
 * preset: `npm run render:previews`. A picture whose drawing did not change is left alone; one no longer shown goes.
 */
import { existsSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { chromium } from 'playwright'
import type { TileStill } from '../src/render/stills'
import { OPTIONS, PRESETS, stills, TILES } from './stills'

const known = JSON.parse(readFileSync(TILES, 'utf8')) as Record<string, TileStill>
const tiles: Record<string, TileStill> = {}
const presets: Record<string, Record<string, string>> = {}
const options: Record<string, Record<string, Record<string, string>>> = {}
const shown = new Set<string>()
let drawn = 0

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM })
const page = await browser.newPage()
try {
  for await (const { tool, preset, choice, hash, file, svg, width, height } of stills()) {
    const path = join('public', file)
    shown.add(path)
    let ground = known[tool]?.ground
    if (!existsSync(path) || (!preset && !choice && known[tool]?.hash !== hash)) {
      const picture = await page.evaluate(
        async ({ svg, width, height }) => {
          const image = new Image()
          image.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
          await image.decode()
          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          const context = canvas.getContext('2d')!
          context.drawImage(image, 0, 0, width, height)
          const [red, green, blue] = context.getImageData(0, 0, 1, 1).data
          return { webp: canvas.toDataURL('image/webp', 0.84).split(',')[1], ground: `rgb(${red} ${green} ${blue})` }
        },
        { svg, width, height },
      )
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, Buffer.from(picture.webp, 'base64'))
      ground = picture.ground
      drawn += 1
    }
    if (choice) ((options[tool] ??= {})[choice.parameter] ??= {})[choice.option] = hash
    else if (preset) (presets[tool] ??= {})[preset] = hash
    else tiles[tool] = { hash, ground: ground! }
  }
} finally {
  await browser.close()
}
for (const path of globSync('public/previews/**/*.webp')) if (!shown.has(path)) rmSync(path)
writeFileSync(TILES, `${JSON.stringify(tiles, null, 2)}\n`)
writeFileSync(PRESETS, `${JSON.stringify(presets, null, 2)}\n`)
writeFileSync(OPTIONS, `${JSON.stringify(options, null, 2)}\n`)
console.log(`${shown.size} pictures, ${drawn} drawn anew`)

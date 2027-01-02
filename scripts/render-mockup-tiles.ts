/**
 * The small pictures of the mockups, drawn by their own renderer: one of each kind, and one of every value of a choice
 * shown as pictures, in `public/mockups/`. Run it after adding a kind or changing a shape.
 *
 *   npm run render:mockup-tiles -- [--only <kind>]
 *   npm run render:mockup-tiles -- --only book --view lie --out renders/book --cover <set>/<poster>
 *
 * The second form draws every view (or the one named) of every such value large, to look at, with a poster of the library.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { MOCKUPS } from '../src/mockup/kinds'
import type { MockupKind } from '../src/mockup/kind'

const { values } = parseArgs({
  options: { only: { type: 'string' }, out: { type: 'string' }, view: { type: 'string' }, value: { type: 'string' }, light: { type: 'string' }, choices: { type: 'string', default: '{}' }, amount: { type: 'string' }, ground: { type: 'string' }, cover: { type: 'string', default: 'english/droop' }, name: { type: 'string', default: 'Droop' }, samples: { type: 'string', default: '120' }, width: { type: 'string' }, aspect: { type: 'string', default: '1' } },
})
const large = !!values.out
const folder = resolve(values.out ?? 'public/mockups')
mkdirSync(folder, { recursive: true })

const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'silent' })
await server.listen()
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || process.env.PW_CHROMIUM || undefined, args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  page.on('pageerror', (error) => console.error(error))
  await page.goto(server.resolvedUrls!.local[0], { waitUntil: 'domcontentloaded' })
  for (const kind of MOCKUPS as readonly MockupKind[]) {
    if (values.only && kind.id !== values.only) continue
    const tiled = kind.choices.find(({ tiles }) => tiles)
    // A kind with a plate draws its tiles from that, in the colours of the cover.
    const shown = (tiled && (large || !kind.plate) ? tiled.values : []).filter((value) => !values.value || value === values.value)
    const views = !large ? [kind.start.view] : values.view ? [values.view] : Object.keys(kind.views)
    const wanted = [
      ...(large ? [] : [{ file: kind.id, choices: kind.start.choices, view: kind.start.view }]),
      ...shown.flatMap((value) => views.map((view) => ({ file: `${kind.id}-${value}${large ? `-${view}` : ''}`, choices: { ...kind.start.choices, ...JSON.parse(values.choices), [tiled!.id]: value }, view }))),
    ]
    for (const { file, choices, view } of wanted) {
      const width = Number(values.width ?? (large ? 800 : 320))
      const data = await page.evaluate(
        // As text: a function would come with helpers of the bundler that the page does not have.
        `(async () => {
          const [{ mockupKind }, { MockupRenderer, linear }, { makeScene, STRAIGHT }, { drawSide, drawnAt }, { coverColors, groundColor, pressedFrom }] = await Promise.all(['kinds/index', 'renderer', 'scene', 'drawSide', 'colors'].map((name) => import('/src/mockup/' + name + '.ts')))
          const [{ fetchPosterPage }, { takePhotos }] = await Promise.all([import('/src/library/fetchPage.ts'), import('/src/layout-editor/photoFiles.ts')])
          const { id, key, name, choices, view, amount, light, ground, width, aspect, samples } = ${JSON.stringify({ id: kind.id, key: values.cover, name: values.name, choices, view, amount: values.amount, light: values.light, ground: values.ground, width, aspect: Number(values.aspect), samples: Number(values.samples) })}
          const { page: cover, missing } = await takePhotos(await fetchPosterPage({ key }))
          if (missing.length) throw new Error('not found: ' + missing.join(', '))
          const kind = mockupKind(id)
          const canvas = document.createElement('canvas')
          const renderer = new MockupRenderer(canvas, kind)
          let colors, shape
          for (const side of kind.sides) {
            const print = await drawSide(side.made ? side.made(cover, name, colors) : cover, side.size, true)
            renderer.print(side.id, print)
            shape ??= print.width / print.height
            colors ??= coverColors(drawnAt(print, 64, 64).getContext('2d').getImageData(0, 0, 64, 64).data)
          }
          if (kind.plate) renderer.plate({ kind: kind.choices.find((choice) => choice.id === kind.plate.choice).values.indexOf(choices[kind.plate.choice]), colors: pressedFrom(colors.strong[0], colors) })
          renderer.size(width, Math.round(width / aspect))
          const scene = makeScene(kind, { view, choices, amount: amount ? Number(amount) : kind.views[view].amount, spin: 0, shape }, { light: light ?? kind.start.light, ground: linear(groundColor(ground ?? kind.start.ground, colors)), aspect, turned: STRAIGHT })
          for (let sample = 0; sample < samples; sample += 1) { renderer.step(scene); renderer.finish(); if (sample % 4 === 0) await new Promise((done) => setTimeout(done)) }
          renderer.show()
          const url = canvas.toDataURL('image/jpeg', 0.82)
          renderer.dispose()
          return url
        })()`,
      )
      writeFileSync(`${folder}/${file}.jpg`, Buffer.from((data as string).split(',')[1], 'base64'))
      console.log(`${folder}/${file}.jpg`)
    }
  }
} finally {
  await browser.close()
  await server.close()
}

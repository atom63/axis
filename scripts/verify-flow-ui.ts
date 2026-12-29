/**
 * The flow of a page in Chromium: its steps, a choice that changes one, a wire that makes one version more, words
 * that go to every version, and the way between the steps and the canvas. What was asked for is read back from the
 * page the browser keeps.
 */
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import type { AxisPage, PageVersion } from '../src/page/types'
import { allVersions } from '../src/page/versions'
import { cornersShareCentre } from './concentric'
import { typeOnRoles } from './typeRoles'

const START: AxisPage = {
  format: 'axis/2',
  canvas: '4:5',
  palette: 'studio-white',
  elements: [
    { id: 'lamp', tool: 'photo-glyph', preset: 'lamp-tone', frame: { columns: [1, 12], rows: [6, 15] } },
    { id: 'title', text: '末班船', face: 'hanSans', size: 260, frame: { columns: [1, 12], rows: [1, 3] } },
    { id: 'name', text: 'Last Boat', size: 60, frame: { columns: [1, 6], rows: [4, 4] } },
  ],
}

const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'silent' })
await server.listen()
const url = server.resolvedUrls!.local[0]
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || process.env.PW_CHROMIUM || undefined })
const page = await (await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 900 } })).newPage()
// Four checks share a machine without a graphics card in CI: a wait is there to end a hang, not to time the page.
page.setDefaultTimeout(90_000)
const errors: string[] = []
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text())
})
page.on('pageerror', (error) => errors.push(error.message))

const ok = async (what: string) => {
  await typeOnRoles(page, what)
  await cornersShareCentre(page, what)
  console.log(`ok ${what}`)
}
const kept = async () => allVersions(((await page.evaluate(() => JSON.parse(localStorage.getItem('axis-studio:page:pflow')!))) as { page: AxisPage }).page)
const main = ({ elements }: PageVersion) => elements.find(({ id }) => id === 'lamp') as { tool: string; inputs?: Record<string, unknown> }
const nodes = (stage: string) => page.locator(`.flow-node[data-stage="${stage}"]`)
const node = (stage: string, at = 0) => nodes(stage).nth(at).locator('.flow-node__pick')
const panel = page.locator('.flow-panel')
const option = (name: string) => panel.getByRole('button', { name, exact: true })
const mode = (name: string) => panel.getByText(name, { exact: true })
const view = (name: string) => page.locator('.top-bar').getByText(name, { exact: true })
/** Until the browser keeps what a choice asked for. */
async function until(what: string, is: (versions: Awaited<ReturnType<typeof kept>>) => boolean) {
  for (let tries = 0; tries < 300; tries += 1) {
    if (is(await kept())) return
    await page.waitForTimeout(100)
  }
  throw new Error(`${what}: ${JSON.stringify(await kept()).slice(0, 2000)}`)
}

try {
  // The page is stored from an empty document: the app's own start moves `/` on to the library, and that move can
  // land after the address below and take it away.
  await page.route('**/empty', (route) => route.fulfill({ contentType: 'text/html', body: '<link rel="icon" href="data:,">' }))
  await page.goto(`${url}empty`)
  await page.evaluate((start) => localStorage.setItem('axis-studio:page:pflow', JSON.stringify({ made: 1, at: 1, page: start })), START)
  await page.goto(`${url}#/layout?page=pflow`)
  await page.locator('.layout-canvas__svg').waitFor()

  await view('Flow').click()
  await nodes('finished').first().waitFor()
  for (const [stage, count] of Object.entries({ picture: 1, text: 1, graphic: 1, layout: 1, finished: 1 })) assert.equal(await nodes(stage).count(), count, `one step for ${stage}`)
  assert.match((await node('picture').getAttribute('aria-label')) ?? '', /Table lamp/, 'the photo of the preset is named')
  assert.equal(await page.locator('.flow-view__wires path').count(), 4, 'every step is wired to the next')
  await page.waitForFunction(() => document.querySelectorAll('.flow-node img').length === 4, undefined, { timeout: 60_000 })
  assert.equal((await kept()).list.length, 1, 'looking at the flow changes nothing')
  await ok('a page shows as its steps')

  await node('graphic').click()
  await option('Subject Mask').click()
  await until('the tool is changed', ({ list }) => list.length === 1 && main(list[0]).tool === 'subject-mask')
  assert.deepEqual(main((await kept()).list[0]).inputs, { subject: { sample: 'table-lamp' } }, 'the photo stays with another tool')
  await page.keyboard.press('Control+z')
  await until('one step back', ({ list }) => main(list[0]).tool === 'photo-glyph')
  await page.keyboard.press('Control+Shift+z')
  await until('and forth', ({ list }) => main(list[0]).tool === 'subject-mask')
  await ok('a choice changes the step, one step back')

  // A wire pulled out of the photo ends in the open: the next step's choices, for one version more.
  const port = (await nodes('picture').locator('.flow-node__port').boundingBox())!
  await page.mouse.move(port.x + port.width / 2, port.y + port.height / 2)
  await page.mouse.down()
  await page.mouse.move(port.x + 60, port.y - 120, { steps: 4 })
  assert.equal(await page.locator('.flow-view__wires path').count(), 5, 'the wire follows the hand')
  await page.mouse.up()
  assert.equal(await page.locator('.flow-view__wires path').count(), 4, 'and is gone when it is let go')
  await panel.getByRole('heading', { name: 'Graphic', exact: true }).waitFor()
  await option('Image Stretch').click()
  await until('a version more', ({ list, at }) => list.length === 2 && at === 1 && main(list[0]).tool === 'subject-mask' && main(list[1]).tool === 'image-stretch')
  assert.deepEqual([await nodes('picture').count(), await nodes('text').count(), await nodes('graphic').count(), await nodes('layout').count(), await nodes('finished').count()], [1, 1, 2, 2, 2], 'the versions share what they agree on')
  await option('Image Stretch').click()
  await page.waitForTimeout(300)
  assert.equal((await kept()).list.length, 2, 'the same choice again is the version that is there')
  await ok('a wire pulled out of a step makes one version more')

  await node('layout', 1).click()
  await option('Layout 1').waitFor({ timeout: 60_000 })
  await page.waitForFunction(() => document.querySelector('.flow-panel button[aria-pressed]:not([disabled])'), undefined, { timeout: 60_000 })
  await option('Layout 2').click({ timeout: 60_000 })
  await until('it is arranged', ({ list }) => list[1].layout?.pick === 2 && !list[0].layout)
  assert.equal(await nodes('text').count(), 1, 'arranged words are still the same words')
  await ok('the engine arranges one version, and the words stay one step')

  await node('text').click()
  await panel.getByRole('textbox').first().fill('夜航船')
  await panel.getByRole('button', { name: 'Use these words' }).click()
  const said = (version: PageVersion) => version.elements.map((element) => ('text' in element ? element.text : '')).join('')
  await until('the words are in both', ({ list }) => list.every((version) => said(version).includes('夜') && !said(version).includes('末')))
  assert.equal((await kept()).list[1].layout?.title, '夜航船', 'the arranged version is arranged with them')
  await ok('new words go to every version')

  // The finished posters: paper for one of them, then the canvas with it, and back.
  await node('finished', 0).click()
  await mode('Adds a version').click()
  await option('Cotton').click({ timeout: 60_000 })
  await until('a third version', ({ list, at }) => list.length === 3 && at === 2 && list[2].paper?.kind === 'cotton' && !list[0].paper)
  assert.equal(await nodes('layout').count(), 2, 'paper alone leaves the layout one step')
  await node('finished', 1).dblclick({ timeout: 60_000 })
  await page.locator('.layout-canvas__svg').waitFor()
  await until('the version is open', ({ list, at }) => at === 1 && list.length === 3)
  await page.locator('.layout-layer__name').filter({ hasText: 'Image Stretch' }).click()
  await view('Flow').click()
  await panel.getByRole('heading', { name: 'Graphic', exact: true }).waitFor()
  assert.equal(await node('graphic', 1).getAttribute('aria-pressed'), 'true', 'a layer leads to its step')
  await ok('a version opens on the canvas, and a layer leads back to its step')

  await node('finished', 1).click()
  await panel.getByRole('button', { name: 'Delete version' }).click()
  await until('it is gone', ({ list }) => list.length === 2 && main(list[1]).tool === 'subject-mask')
  await page.keyboard.press('Control+z')
  await until('and back', ({ list }) => list.length === 3)
  await page.reload()
  await page.locator('.layout-canvas__svg').waitFor()
  await view('Flow').click()
  await nodes('finished').first().waitFor()
  assert.equal(await nodes('finished').count(), 3, 'the versions are kept')
  await ok('a version is deleted, brought back and kept')

  // A line turned by hand: the words change in it, and it stays turned.
  const [plain, , arranged] = (await kept()).list.toSorted((a, b) => Number(!!a.layout) - Number(!!b.layout))
  const lineOf = (version: PageVersion, part: string) => Object.entries(version.layout!.made!).find(([, made]) => made === part)![0]
  const second = arranged.layout!.subtitle ? 'subtitle' : 'meta'
  const turned = { ...arranged, overrides: { ...arranged.overrides, [lineOf(arranged, 'title')]: { rotate: -12 } } }
  await page.evaluate((start) => localStorage.setItem('axis-studio:page:phand', JSON.stringify({ made: 2, at: 2, page: start })), { ...plain, versions: { at: 0, others: [turned] } } as AxisPage)
  await page.goto(`${url}#/layout?page=phand`)
  await page.reload()
  await page.locator('.layout-canvas__svg').waitFor()
  await view('Flow').click()
  await node('text').click()
  const field = panel.getByRole('textbox').filter({ hasText: 'Last Boat' })
  await field.fill('Night Ferry')
  await panel.getByRole('button', { name: 'Use these words' }).click()
  const other = async () => allVersions(((await page.evaluate(() => JSON.parse(localStorage.getItem('axis-studio:page:phand')!))) as { page: AxisPage }).page)
  for (let tries = 0; tries < 300 && !(await other()).list.every((version) => said(version).includes('Night')); tries += 1) await page.waitForTimeout(100)
  const now = (await other()).list[1]
  assert.equal(now.layout![second], 'Night Ferry')
  assert.deepEqual(now.overrides, turned.overrides, 'the line is still turned')
  assert.deepEqual(now.elements.map((element) => ('frame' in element ? element.frame : undefined)), turned.elements.map((element) => ('frame' in element ? element.frame : undefined)), 'and nothing moved')
  await ok('words change in an arrangement a hand has touched, and it stays as it was')

  const dropped = await page.evaluateHandle(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 80 })
    const paint = canvas.getContext('2d')!
    paint.fillStyle = 'tomato'
    paint.fillRect(16, 16, 32, 48)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve))
    const data = new DataTransfer()
    data.items.add(new File([blob!], 'red.png', { type: 'image/png' }))
    return data
  })
  await node('picture').dispatchEvent('drop', { dataTransfer: dropped })
  for (let tries = 0; tries < 300 && JSON.stringify((await other()).list.map((version) => main(version).inputs?.subject)).includes('sample'); tries += 1) await page.waitForTimeout(100)
  assert.ok((await other()).list.every((version) => !JSON.stringify(main(version).inputs?.subject ?? 'sample').includes('sample')), 'the dropped photo is in every version')
  await ok('a photo dropped on its step takes its place')

  // Every texture of one picture: a version each, and all of them in one file.
  await page.evaluate((start) => localStorage.setItem('axis-studio:page:pset', JSON.stringify({ made: 3, at: 3, page: start })), {
    format: 'axis/2',
    canvas: '1:1',
    palette: 'studio-white',
    elements: [
      { id: 'main', tool: 'texture', preset: 'pepper', frame: { columns: [1, 12], rows: [4, 12] } },
      { id: 'name', text: 'Pepper', size: 80, frame: { columns: [1, 6], rows: [1, 2] } },
    ],
  } as AxisPage)
  await page.goto(`${url}#/layout?page=pset`)
  await page.reload()
  await page.locator('.layout-canvas__svg').waitFor()
  await page.getByRole('button', { name: 'Texture', exact: true }).first().click()
  await page.locator('.top-bar').getByRole('button', { name: 'All settings' }).click()
  await page.getByRole('button', { name: 'A version of each: Texture' }).click()
  const set = async () => allVersions(((await page.evaluate(() => JSON.parse(localStorage.getItem('axis-studio:page:pset')!))) as { page: AxisPage }).page)
  for (let tries = 0; tries < 100 && (await set()).list.length < 10; tries += 1) await page.waitForTimeout(100)
  const textures = await set()
  const saidKind = textures.list.map((version) => (version.elements[0] as { parameters?: Record<string, unknown> }).parameters?.['texture.kind'])
  assert.equal(textures.list.length, 10)
  assert.equal(saidKind[textures.at], 'line', 'the one that was open stays open, in the texture its preset gave it')
  assert.equal(new Set(saidKind).size, 10, 'and each of the others has a texture of its own')
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export all 10 versions (PNG)' }).click()])
  const files = unzipSync(new Uint8Array(readFileSync(await download.path())))
  assert.equal(Object.keys(files).length, 10)
  assert.equal(new Set(Object.values(files).map((file) => Buffer.from(file).toString('base64'))).size, 10, 'ten different pictures')
  if (process.env.SHOT) for (const [name, file] of Object.entries(files)) writeFileSync(`${process.env.SHOT}-${name}`, file)
  await ok('a picture in every texture is ten versions, and one export of ten pictures')

  assert.deepEqual(errors, [])
} catch (error) {
  await page.screenshot({ path: 'test-results/flow-ui.png' }).catch(() => undefined)
  throw error
} finally {
  await browser.close()
  await server.close()
}

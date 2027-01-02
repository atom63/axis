/**
 * A page as a vinyl record in Chromium: from the editor to the record in one press, what is on each side, the vinyl and
 * the light, a hand on it, the picture that is saved, a phone, and a browser without WebGL.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium, devices, type Page } from 'playwright'
import { createServer } from 'vite'
import { coverColors, groundColor, pressedFrom } from '../src/mockup/colors'
import { readLook, START } from '../src/mockup/look'
import { cornersShareCentre } from './concentric'
import { typeOnRoles } from './typeRoles'

// What is kept is read as it is meant, whatever is in it.
assert.deepEqual(readLook(null), START)
assert.deepEqual(readLook({ pressing: 'gold', color: 'red', view: 'flat', fill: 1, back: '../x' }), { ...START, view: 'flat' })
// Two thirds red, a third near black: red is the vinyl, and a cover of one colour still has three.
const pixels = (...colors: [number, number, number][]) => new Uint8ClampedArray(colors.flatMap((color) => [...color, 255]))
const two = coverColors(pixels([220, 60, 30], [220, 60, 30], [20, 20, 24]))
assert.equal(two.vinyl[0], '#dc3c1e')
assert.equal(two.main, '#dc3c1e')
const plain = coverColors(pixels([255, 255, 255]))
assert.equal(new Set(plain.vinyl).size, 3, 'a plain cover has too few colours')
assert.equal(new Set(pressedFrom(plain.vinyl[1], plain)).size, 3)
for (const ground of ['auto', 'color', 'deep', 'paper', 'night'] as const) assert.match(groundColor(ground, two), /^#[0-9a-f]{6}$/)
console.log('ok colours from the cover, and a kept look')

const poster = {
  format: 'axis/2',
  canvas: '4:5',
  palette: 'studio-white',
  elements: [{ id: 'title', text: 'Last Ferry', face: 'hanSans', size: 420, leading: 1, frame: { x: 80, y: 80, w: 1440, h: 1800 } }],
}
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'silent' })
await server.listen()
const home = server.resolvedUrls!.local[0]
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || process.env.PW_CHROMIUM || undefined, args: ['--enable-unsafe-swiftshader'] })
const errors: string[] = []

async function open(address: string, options: Parameters<typeof browser.newContext>[0] = {}) {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1200, height: 760 }, ...options })
  await context.addInitScript((kept) => {
    if (!localStorage.getItem('axis-studio:page:cover')) localStorage.setItem('axis-studio:page:cover', kept)
  }, JSON.stringify({ made: 1, at: 1, page: poster }))
  const page = await context.newPage()
  page.setDefaultTimeout(30_000)
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  page.on('pageerror', (error) => errors.push(error.message))
  // A processor draws here what a graphics card does: a few samples say as much as hundreds.
  await page.route(/RecordStage\.tsx/, async (route) => {
    const answer = await route.fetch()
    const body = await answer.text()
    const quick = body.replace(/most: 400,\s*least: 96/, 'most: 12, least: 3')
    assert.notEqual(quick, body, 'the samples of an export are not where they were')
    await route.fulfill({ response: answer, body: quick })
  })
  await page.goto(`${home}${address}`, { waitUntil: 'domcontentloaded' })
  return page
}
/** The record once it has been drawn anew after this. */
async function drawn(page: Page, act?: () => Promise<unknown>) {
  const stage = page.locator('.record-stage')
  if (act) {
    await page.waitForFunction(() => Number(document.querySelector<HTMLElement>('.record-stage')?.dataset.samples) >= 2)
    await stage.evaluate((element: HTMLElement) => (element.dataset.samples = '0'))
    await act()
  }
  await page.waitForFunction(() => Number(document.querySelector<HTMLElement>('.record-stage')?.dataset.samples) >= 2)
  const picture = (await stage.screenshot({ type: 'png' })).toString('base64')
  return page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const paint = Object.assign(document.createElement('canvas'), { width: 24, height: 30 }).getContext('2d')!
    paint.imageSmoothingQuality = 'high'
    paint.drawImage(image, 0, 0, 24, 30)
    return [...paint.getImageData(0, 0, 24, 30).data]
  }, picture)
}
const change = (a: number[], b: number[]) => a.reduce((sum, value, at) => sum + Math.abs(value - b[at]), 0) / a.length
const look = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('axis-studio:record:cover') ?? '{}'))

try {
  const page = await open('#/layout?page=cover')
  await page.getByRole('button', { name: /^Export/ }).first().click()
  await page.getByRole('button', { name: 'Show as a record' }).click()
  await page.waitForURL(/#\/record\?page=cover$/)
  let now = await drawn(page)
  assert.ok(Math.max(...now.filter((_, at) => at % 4 < 3)) - Math.min(...now.filter((_, at) => at % 4 < 3)) > 90, 'the record is not in the picture')
  await typeOnRoles(page, 'record')
  await cornersShareCentre(page, 'record')
  console.log('ok one press in the editor shows the page as a record')

  for (const [what, act] of [
    ['both sides', () => page.getByRole('radio', { name: 'Both' }).click()],
    ['the blinds', () => page.getByRole('button', { name: 'Blinds' }).click()],
    ['a dark table', () => page.getByRole('button', { name: 'Near black' }).click()],
    ['black vinyl', () => page.getByRole('button', { name: 'Black', exact: true }).click()],
    ['the record pushed in', () => page.getByRole('slider', { name: 'Pull out' }).press('Home')],
    ['an arrow key', async () => {
      await page.locator('.record-stage').focus()
      for (let times = 0; times < 3; times++) await page.keyboard.press('ArrowLeft')
    }],
  ] as const) {
    const next = await drawn(page, act)
    assert.ok(change(now, next) > 2, `${what} does not change the picture (${change(now, next).toFixed(2)})`)
    now = next
  }
  const straight = page.getByRole('button', { name: 'Back to the first angle' })
  await straight.click()
  await straight.waitFor({ state: 'detached' })
  assert.deepEqual(await look(page), { ...START, view: 'both', light: 'blinds', ground: 'night', pressing: 'black' })
  await page.reload()
  await drawn(page)
  assert.equal(await page.getByRole('button', { name: 'Blinds' }).getAttribute('aria-pressed'), 'true', 'the look is gone after a reload')
  console.log('ok view, light, table, vinyl and hand each change it, and it is kept')

  // A side made from the cover becomes a page of its own, and comes back changed.
  const side = (name: string) => page.locator('.record-side').filter({ hasText: name })
  const pictureOf = (name: string) => side(name).locator('img').getAttribute('src')
  await side('Side A').locator('img').waitFor()
  const made = await pictureOf('Side A')
  await side('Side A').click()
  await page.getByRole('menuitem', { name: 'Edit in the editor' }).click()
  await page.waitForURL(/#\/layout\?page=/)
  const label = new URLSearchParams(page.url().split('?')[1]).get('page')!
  assert.notEqual(label, 'cover')
  assert.equal((await look(page)).a, label)
  await page.evaluate((id) => {
    const key = `axis-studio:page:${id}`
    const kept = JSON.parse(localStorage.getItem(key)!)
    kept.page.elements.find((element: { id: string }) => element.id === 'name').text = 'Other Name'
    localStorage.setItem(key, JSON.stringify(kept))
  }, label)
  await page.reload()
  await page.getByRole('button', { name: /^Export/ }).first().click()
  await page.getByRole('button', { name: 'Show as a record' }).click()
  await page.waitForURL(/#\/record\?page=cover$/)
  await side('Side A').locator('img').waitFor()
  assert.notEqual(await pictureOf('Side A'), made, 'the record does not show the label that was changed')
  await side('Side A').click()
  await page.getByRole('menuitem', { name: 'Make it from the cover again' }).click()
  await page.waitForFunction((picture) => [...document.querySelectorAll('.record-side')].find((element) => element.textContent?.includes('Side A'))?.querySelector('img')?.src === picture, made)
  assert.equal((await look(page)).a, undefined)
  await side('Back').click()
  await page.getByRole('menuitem', { name: /side A$/ }).click()
  assert.equal((await look(page)).back, label)
  // A page of its own that lies on another's record still has its own, and one whose cover is gone as well.
  const ways = await page.evaluate(async ([id, module]) => {
    const { recordOf } = await import(/* @vite-ignore */ module)
    const kept = localStorage.getItem('axis-studio:record:cover')!
    const back = recordOf(id)
    localStorage.setItem(`axis-studio:record-side:${id}`, 'deleted')
    const own = [recordOf(id), recordOf('cover')]
    localStorage.setItem(`axis-studio:record-side:${id}`, 'cover')
    localStorage.setItem('axis-studio:record:cover', kept)
    return [back, ...own]
  }, [label, `${home}src/mockup/look.ts`])
  assert.deepEqual(ways, ['cover', label, 'cover'])
  console.log('ok a side opens in the editor as a page, comes back, and can be another page')

  await page.getByRole('button', { name: '1:1' }).click()
  const save = page.getByRole('button', { name: 'Export PNG' })
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 110_000 }), save.click()])
  assert.match(download.suggestedFilename(), /\.record\.png$/)
  const file = readFileSync(await download.path())
  assert.deepEqual([file.readUInt32BE(16), file.readUInt32BE(20)], [1600, 1600])
  await save.click()
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await save.waitFor()
  console.log('ok a picture is saved at its full size, and can be stopped')

  await page.evaluate(async () => {
    const lose = document.querySelector<HTMLCanvasElement>('.record-stage')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
    lose.loseContext()
    await new Promise((done) => setTimeout(done, 100))
    lose.restoreContext()
  })
  await page.waitForFunction(() => !document.querySelector('.record-stage[data-samples]'))
  await drawn(page)
  // Another width is another arrangement of the same record.
  await page.locator('.record-stage').evaluate((element: HTMLElement) => (element.dataset.same = 'yes'))
  for (const width of [800, 600, 1200]) {
    await page.setViewportSize({ width, height: 700 })
    await page.getByRole('button', { name: 'Blinds' }).waitFor()
  }
  assert.equal(await page.locator('.record-stage').getAttribute('data-same'), 'yes', 'the record is made again at another width, and a picture being saved is lost')
  await page.context().close()
  console.log('ok it comes back after a lost graphics card, and a small window has its settings too')

  // From the menu: a finished picture becomes the cover, a page file the back.
  const list = await open('#/library')
  await list.getByRole('link', { name: 'Mockups' }).click()
  await list.getByRole('heading', { name: 'Record mockup' }).waitFor()
  await typeOnRoles(list, 'mockups')
  assert.equal(await list.locator('.home-tile').count(), 1)
  const picture = await list.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 500, height: 480 })
    const paint = canvas.getContext('2d')!
    paint.fillStyle = '#0a845d'
    paint.fillRect(0, 0, 500, 480)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  const choose = async (act: () => Promise<unknown>, file: { name: string; mimeType: string; buffer: Buffer }) => {
    const [chooser] = await Promise.all([list.waitForEvent('filechooser'), act()])
    await chooser.setFiles(file)
  }
  await choose(() => list.getByRole('button', { name: 'Import a file' }).click(), { name: 'Green Hills.png', mimeType: 'image/png', buffer: Buffer.from(picture, 'base64') })
  await list.waitForURL(/#\/record\?page=[^&]+&from=list$/)
  await drawn(list)
  const imported = new URLSearchParams(list.url().split('?')[1]).get('page')!
  const keptPage = (id: string) => list.evaluate((key) => JSON.parse(localStorage.getItem(key)!), `axis-studio:page:${id}`)
  const { name: title, page: made2 } = await keptPage(imported)
  assert.equal(title, 'Green Hills')
  assert.equal(made2.canvas, '1:1')
  assert.equal(made2.palette, 'ref-green-yellow', 'the labels are not in the colours of the picture')
  // The cover is the picture to its edges: nothing of the page shows round it.
  const corners = await list.locator('.record-side').first().locator('img').evaluate((image: HTMLImageElement) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight })
    const paint = canvas.getContext('2d')!
    paint.drawImage(image, 0, 0)
    return [2, 80, image.naturalWidth - 3].flatMap((at) => [[at, 2], [at, image.naturalHeight - 3]]).map(([x, y]) => [...paint.getImageData(x, y, 1, 1).data.slice(0, 3)])
  })
  for (const corner of corners) assert.ok(Math.abs(corner[0] - 10) + Math.abs(corner[1] - 132) + Math.abs(corner[2] - 93) < 20, `the imported cover does not fill its sleeve: ${corner}`)
  await list.locator('.record-side').filter({ hasText: 'Back' }).click()
  await choose(() => list.getByRole('menuitem', { name: 'Import a file' }).click(), { name: 'Their Back.axis.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(poster)) })
  await list.waitForFunction((id) => JSON.parse(localStorage.getItem(`axis-studio:record:${id}`) ?? '{}').back, imported)
  assert.ok(list.url().includes(imported), 'a back from a file leaves the record')
  // A picture that takes its time still lands on the side it was chosen for, and nowhere once the record is left.
  const green = { name: 'Slow.png', mimeType: 'image/png', buffer: Buffer.from(picture, 'base64') }
  const keptLook = () => list.evaluate((id) => JSON.parse(localStorage.getItem(`axis-studio:record:${id}`) ?? '{}'), imported)
  const slowly = async (side: string, meanwhile: () => Promise<unknown>) => {
    await list.reload()
    let release = () => {}
    const held = new Promise<void>((done) => (release = done))
    const module = /mockup\/picturePage/
    await list.route(module, async (route) => {
      await held
      await route.continue()
    })
    const before = await list.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('axis-studio:page:')).length)
    await list.locator('.record-side').filter({ hasText: side }).click()
    await choose(() => list.getByRole('menuitem', { name: 'Import a file' }).click(), green)
    await meanwhile()
    release()
    await list.waitForFunction((count) => Object.keys(localStorage).filter((key) => key.startsWith('axis-studio:page:')).length > count, before)
    await list.unroute(module)
  }
  const back = (await keptLook()).back
  await slowly('Back', async () => {
    await list.locator('.record-side').filter({ hasText: 'Side A' }).click()
    await Promise.all([list.waitForEvent('filechooser'), list.getByRole('menuitem', { name: 'Import a file' }).click()])
  })
  await list.waitForFunction(([id, was]) => {
    const look = JSON.parse(localStorage.getItem(`axis-studio:record:${id}`) ?? '{}')
    return look.a || look.back !== was
  }, [imported, back])
  const late = await keptLook()
  assert.ok(late.back && late.back !== back, 'a slow picture does not reach its side')
  assert.equal(late.a, undefined, 'a slow picture lands on the side chosen after it')
  await slowly('Front', () => list.getByRole('link', { name: 'Back to mockups' }).or(list.getByRole('button', { name: 'Back to mockups' })).click())
  // Its photo is stored after the page; only then would the record open.
  await list.waitForTimeout(1500)
  assert.match(list.url(), /#\/record$/, 'a slow picture opens its record after the page was left')
  assert.deepEqual(await keptLook(), late)
  await list.goto(`${home}#/record?page=${imported}&from=list`)
  // A page made as a side is not offered as a cover.
  await list.evaluate((cover) => {
    localStorage.setItem('axis-studio:page:side', localStorage.getItem('axis-studio:page:cover')!.replace('Last Ferry', 'Made Side'))
    localStorage.setItem('axis-studio:record-side:side', cover)
    const look = `axis-studio:record:${cover}`
    localStorage.setItem(look, JSON.stringify({ ...JSON.parse(localStorage.getItem(look)!), back: 'side' }))
  }, imported)
  await list.reload()
  await list.locator('.record-side').filter({ hasText: 'Front' }).click()
  await list.getByRole('menuitem', { name: 'Last Ferry' }).waitFor()
  assert.equal(await list.getByRole('menuitem', { name: 'Made Side' }).count(), 0, 'a side is offered as a cover')
  await list.keyboard.press('Escape')
  // Another cover is another record.
  await list.locator('.record-side').filter({ hasText: 'Front' }).click()
  await list.getByRole('menuitem', { name: 'Last Ferry' }).click()
  await list.waitForURL(/page=cover&from=list$/)
  await list.getByRole('link', { name: 'Back to mockups' }).or(list.getByRole('button', { name: 'Back to mockups' })).click()
  await list.getByRole('heading', { name: 'Record mockup' }).waitFor()
  await choose(() => list.getByRole('button', { name: 'Import a file' }).click(), { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('nothing') })
  await list.getByText('this file does not open').waitFor()
  await list.context().close()
  console.log('ok the menu leads to the mockups, and a cover and a back come from files')

  const phone = await open('#/record?page=cover', { ...devices['iPhone 13'] })
  await drawn(phone)
  await typeOnRoles(phone, 'record on a phone')
  await cornersShareCentre(phone, 'record on a phone')
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page is wider than the phone')
  for (const part of ['.record-dock', '.record-sides']) assert.ok(await phone.locator(part).evaluate((element) => element.scrollWidth <= element.clientWidth), `${part} is cut off on a phone`)
  await phone.goto(`${home}#/record`)
  await phone.getByRole('button', { name: 'Import a file' }).waitFor()
  await typeOnRoles(phone, 'mockups on a phone')
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the mockups are wider than the phone')
  await phone.context().close()
  console.log('ok a phone')

  // A page that was only opened is not kept yet.
  const sample = await open('#/layout?sample=lamp')
  await sample.getByRole('button', { name: /^Export/ }).first().click()
  await sample.getByRole('button', { name: 'Show as a record' }).click()
  await sample.locator('.record-stage').waitFor()
  await sample.context().close()
  console.log('ok a page that was only opened is shown too')

  const gone = await open('#/record?page=nothing')
  await gone.getByRole('link', { name: 'See my pages' }).or(gone.getByRole('button', { name: 'See my pages' })).click()
  await gone.waitForURL(/#\/(?!record)/)
  // As text: a function would come with helpers of the bundler that the page does not have.
  await gone.addInitScript("const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, options) { return kind === 'webgl2' ? null : get.call(this, kind, options) }")
  await gone.goto(`${home}#/record?page=cover`)
  await gone.reload()
  await gone.getByText('This browser cannot draw the record').waitFor()
  console.log('ok a page that is not here and a browser without WebGL each say so')

  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}

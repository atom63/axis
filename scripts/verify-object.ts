/**
 * The page of 3D objects in Chromium: from the list to one of them, a hand on it, its material, colours and light, the
 * picture that is saved, a page it is put on, a phone, and a browser without WebGL.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium, devices, type Page } from 'playwright'
import { createServer } from 'vite'
import { coloursSeen, colourSetOf, finishOf, LIMITS, otherLook, readObjectLook, startLook } from '../src/object/look'
import { pageWithObject } from '../src/object/onPage'
import { SOLIDS, type SolidKind } from '../src/tools/object-3d/kinds'
import { cornersShareCentre } from './concentric'
import { mine } from './shard'
import { typeOnRoles } from './typeRoles'

// What is kept is read as it is meant, whatever is in it.
for (const kind of Object.keys(SOLIDS) as SolidKind[]) {
  const start = startLook(kind)
  assert.deepEqual(readObjectLook(kind, null), start)
  assert.deepEqual(readObjectLook(kind, { turn: 900, tilt: 'up', stuffs: ['gloss'], five: ['red'], light: 'sun', metal: 'toString', tint: 7 }), start)
  for (let times = 0; times < 20; times += 1) {
    const other = otherLook(kind, start)
    assert.deepEqual(readObjectLook(kind, JSON.parse(JSON.stringify(other))), other, `${kind}: a throw of the dice is not kept as it is`)
  }
}
const cherry = startLook('cherry')
assert.equal(finishOf(cherry), 'gloss')
assert.equal(finishOf({ ...cherry, stuffs: ['gloss', 'cord', 'oil', 'gloss'] }), undefined)
assert.equal(colourSetOf({ ...cherry, five: startLook('ring').five }), 'signal')
assert.deepEqual(coloursSeen({ ...cherry, stuffs: ['oil', 'gloss', 'terrazzo', 'gloss'] }, 3), [1, 2, 3])
assert.ok(LIMITS.tilt[1] === 90)
// On a page it stays itself: inside the sheet, at its own proportions, and beside what is there.
const dot = new Blob([new Uint8Array([1])], { type: 'image/png' })
const once = await pageWithObject(dot, 'pin', { width: 400, height: 1000 })
const twice = await pageWithObject(dot, 'pin', { width: 400, height: 1000 }, once.page)
assert.deepEqual([once.id, twice.id], ['object', 'object-2'])
assert.deepEqual(Object.keys(twice.page.photos!), ['pin.png', 'pin-2.png'])
const { frame } = once.page.elements[0]
assert.ok(Math.abs(frame.w / frame.h - 0.4) < 0.002 && frame.x > 0 && frame.y > 0)
console.log('ok a look is read, thrown and kept, and a picture is set on a page')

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
  // A busy machine without a graphics card can take a minute over the first picture.
  page.setDefaultTimeout(120_000)
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  page.on('pageerror', (error) => errors.push(error.message))
  // A processor draws here what a graphics card does: a few samples of a small picture say as much.
  const quicker = (module: RegExp, from: RegExp, to: string) =>
    page.route(module, async (route) => {
      const answer = await route.fetch()
      const body = await answer.text()
      const quick = body.replace(from, to)
      assert.notEqual(quick, body, `${module} is not as it was`)
      await route.fulfill({ response: answer, body: quick })
    })
  await quicker(/object\/renderer\.ts/, /most: \d+,\s*least: \d+/g, 'most: 4, least: 2')
  await quicker(/ObjectPage\.tsx/, /FOR_PAGE = 2048/, 'FOR_PAGE = 640')
  await quicker(/ObjectStage\.tsx/, /SHARP = 1\.?6?e6|SHARP = 16e5/, 'SHARP = 12e4')
  await page.goto(`${home}${address}`, { waitUntil: 'domcontentloaded' })
  return page
}
/** The object once it has been drawn anew after this. */
async function drawn(page: Page, act?: () => Promise<unknown>) {
  const stage = page.locator('.object-stage')
  const clean = () => page.waitForFunction(() => Number(document.querySelector<HTMLElement>('.object-stage')?.dataset.samples) >= 3)
  if (act) {
    await clean()
    await act()
    await page.waitForTimeout(250)
    await stage.evaluate((element: HTMLElement) => (element.dataset.samples = '0'))
  }
  await clean()
  const picture = (await stage.screenshot({ type: 'png' })).toString('base64')
  return page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const paint = Object.assign(document.createElement('canvas'), { width: 30, height: 24 }).getContext('2d')!
    paint.imageSmoothingQuality = 'high'
    paint.drawImage(image, 0, 0, 30, 24)
    return [...paint.getImageData(0, 0, 30, 24).data]
  }, picture)
}
const change = (a: number[], b: number[]) => a.reduce((sum, value, at) => sum + Math.abs(value - b[at]), 0) / a.length
const look = (page: Page, kind: string) => page.evaluate((id) => JSON.parse(localStorage.getItem(`axis-studio:object:${id}`) ?? '{}'), kind)
/** What of a saved picture is clear, and whether the object reaches each of its edges. */
const cut = (page: Page, file: Buffer) =>
  page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const { width, height } = image
    const paint = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!
    paint.drawImage(image, 0, 0)
    const { data: rgba } = paint.getImageData(0, 0, width, height)
    let [clear, full, left, top, right, low] = [0, 0, width, height, 0, 0]
    for (let y = 0, i = 3; y < height; y++) for (let x = 0; x < width; x++, i += 4) {
      if (rgba[i] === 0) clear++
      if (rgba[i] === 255) full++
      if (rgba[i] > 20) [left, top, right, low] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(low, y)]
    }
    return { width, height, clear: clear / (width * height), full: full / (width * height), room: Math.max(left, top, width - 1 - right, height - 1 - low) }
  }, file.toString('base64'))

/** One part of the check, with a page of its own; `seconds` is about how long it takes (`shard.ts`). */
async function part(name: string, seconds: number, body: () => Promise<void>) {
  if (!mine(seconds)) return
  const started = performance.now()
  await body()
  console.log(`ok ${name} (${((performance.now() - started) / 1000).toFixed(1)} s)`)
}

try {
  await part('material, colour, light and hand each change it, it is kept, and there is a step back', 30, async () => {
    const page = await open('#/library')
    await page.getByRole('link', { name: '3D objects' }).click()
    await page.getByRole('heading', { name: '3D objects' }).waitFor()
    await typeOnRoles(page, '3D objects')
    assert.equal(await page.locator('.home-tile').count(), Object.keys(SOLIDS).length)
    await page.getByRole('link', { name: 'Cherries' }).click()
    await page.waitForURL(/#\/object\?kind=cherry$/)
    let now = await drawn(page)
    assert.ok(Math.max(...now.filter((_, at) => at % 4 < 3)) - Math.min(...now.filter((_, at) => at % 4 < 3)) > 90, 'the object is not in the picture')
    await typeOnRoles(page, 'an object')
    await cornersShareCentre(page, 'an object')

    const well = (name: string) => page.getByLabel(name, { exact: true })
    for (const [what, act] of [
      ['corduroy', () => page.getByRole('button', { name: 'Corduroy', exact: true }).click()],
      ['a colour', () => well('Colour: Fruit').fill('#2040ff')],
      ['the light moved', () => page.getByRole('slider', { name: 'Direction' }).press('Home')],
      ['a tilt', () => page.getByRole('slider', { name: 'Tilt' }).press('Home')],
      ['the other ground', () => page.getByRole('button', { name: 'Near black' }).click()],
      ['a drag', async () => {
        const box = (await page.locator('.object-stage').boundingBox())!
        await page.mouse.move(box.x + 200, box.y + 200)
        await page.mouse.down()
        await page.mouse.move(box.x + 320, box.y + 260, { steps: 3 })
        await page.mouse.up()
      }],
    ] as const) {
      const next = await drawn(page, act)
      assert.ok(change(now, next) > 0.8, `${what} does not change the picture (${change(now, next).toFixed(2)})`)
      now = next
    }
    const set = await look(page, 'cherry')
    assert.deepEqual([set.five[0], set.stuffs[0], set.lamp], ['#2040ff', 'cord', -180])
    await page.getByRole('button', { name: 'Surprise me' }).click()
    assert.notDeepEqual(await look(page, 'cherry'), set)
    await page.getByRole('button', { name: 'Step back' }).click()
    assert.deepEqual(await look(page, 'cherry'), set, 'a step back is not what was there')
    // A tile takes away what the parts were given one by one: that comes back too, and a drag is one step.
    await page.getByRole('button', { name: 'Satin metal', exact: true }).click()
    assert.notEqual((await look(page, 'cherry')).stuffs[0], 'cord')
    // All at once: a slow machine could rest between presses for so long that they are steps of their own.
    await page.locator('.object-stage').evaluate((stage) => {
      for (let times = 0; times < 4; times++) stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }))
    })
    assert.notEqual((await look(page, 'cherry')).turn, set.turn, 'the arrow keys do not turn it')
    for (let times = 0; times < 2; times++) await page.getByRole('button', { name: 'Step back' }).click()
    assert.deepEqual(await look(page, 'cherry'), set, 'two steps back are not what was there')
    await page.reload()
    await drawn(page)
    assert.equal(await page.getByRole('button', { name: 'Corduroy', exact: true }).getAttribute('aria-pressed'), 'true', 'the look is gone after a reload')
    await page.context().close()
  })

  await part('a picture is saved on a clear ground, cut to the object, and can be stopped', 30, async () => {
    const page = await open('#/object?kind=cherry')
    await drawn(page)
    const save = page.getByRole('button', { name: 'Export PNG' })
    await page.getByRole('radio', { name: '1024' }).or(page.getByRole('button', { name: '1024' })).click()
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 110_000 }), save.click()])
    assert.equal(download.suggestedFilename(), 'cherry.png')
    const out = await cut(page, readFileSync(await download.path()))
    assert.equal(Math.max(out.width, out.height), 1024)
    assert.ok(out.clear > 0.2 && out.full > 0.2, `the ground is not clear: ${JSON.stringify(out)}`)
    assert.ok(out.room < 14, `there is ${out.room} px of room round the object`)
    await save.click()
    await page.getByRole('button', { name: 'Stop', exact: true }).click()
    await save.waitFor()
    await page.context().close()
  })

  await part('the metals, and a picture put on a page', 30, async () => {
    // Another shape is another address; the metals are in the same page, and grow.
    const page = await open('#/object?kind=ring')
    let now = await drawn(page)
    for (const [what, act] of [
      ['gold', () => page.getByRole('button', { name: 'Gold', exact: true }).click()],
      ['heavier strokes', () => page.getByRole('slider', { name: 'Weight' }).press('End')],
      ['another growth', () => page.getByRole('button', { name: 'Another one' }).click()],
    ] as const) {
      const next = await drawn(page, async () => {
        await act()
        if (what !== 'gold') await page.waitForTimeout(2500)
      })
      assert.ok(change(now, next) > 0.8, `${what} does not change the metal (${change(now, next).toFixed(2)})`)
      now = next
    }
    // While another shape is made, the one before stays as it was.
    let release = () => {}
    const held = new Promise<void>((done) => (release = done))
    await page.context().route(/volume\.worker/, async (route) => {
      await held
      await route.continue()
    })
    await page.goto(`${home}#/object?kind=star`)
    await page.waitForTimeout(700)
    const shot = async () => (await page.locator('.object-stage').screenshot()).toString('base64')
    const meanwhile = await shot()
    await page.waitForTimeout(700)
    assert.equal(await shot(), meanwhile, 'a shape that is not there yet is drawn from the one before')
    assert.equal(await page.locator('.object-stage').getAttribute('data-samples'), '0')
    release()
    assert.ok(change(now, await drawn(page)) > 2)
    await page.goto(`${home}#/object?kind=ring`)
    await drawn(page)
    // Put on a page that is kept, it lies over what is there; put on none, a new one opens.
    await page.getByRole('button', { name: 'Put on a poster' }).click()
    await page.getByRole('menuitem', { name: 'Last Ferry' }).click()
    await page.waitForURL(/#\/layout\?page=cover/, { timeout: 110_000 })
    const keptPage = () => page.evaluate(() => JSON.parse(localStorage.getItem('axis-studio:page:cover')!).page)
    const on = await keptPage()
    assert.deepEqual(on.elements.map(({ id }: { id: string }) => id), ['title', 'object'])
    await page.goto(`${home}#/object?kind=ring`)
    await drawn(page)
    await page.getByRole('button', { name: 'Put on a poster' }).click()
    await page.getByRole('menuitem', { name: 'New poster' }).click()
    await page.waitForURL(/#\/layout\?page=(?!cover)/, { timeout: 110_000 })
    await page.context().close()
  })

  await part('it comes back after a lost graphics card, and a small window has its settings too', 30, async () => {
    const page = await open('#/object?kind=pin')
    await drawn(page)
    await page.evaluate(async () => {
      const lose = document.querySelector<HTMLCanvasElement>('.object-stage')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
      lose.loseContext()
      await new Promise((done) => setTimeout(done, 100))
      lose.restoreContext()
    })
    await page.waitForFunction(() => !document.querySelector('.object-stage[data-samples]'))
    await drawn(page)
    await page.locator('.object-stage').evaluate((element: HTMLElement) => (element.dataset.same = 'yes'))
    for (const width of [800, 600, 1200]) {
      await page.setViewportSize({ width, height: 700 })
      await page.getByRole('button', { name: 'Corduroy', exact: true }).waitFor()
    }
    assert.equal(await page.locator('.object-stage').getAttribute('data-same'), 'yes', 'the object is made again at another width, and a picture being saved is lost')
    await page.context().close()
  })

  await part('a phone', 30, async () => {
    const phone = await open('#/object?kind=bell', { ...devices['iPhone 13'] })
    await drawn(phone)
    await typeOnRoles(phone, 'an object on a phone')
    await cornersShareCentre(phone, 'an object on a phone')
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page is wider than the phone')
    assert.ok(await phone.locator('.object-dock').evaluate((element) => element.scrollWidth <= element.clientWidth), 'the dock is cut off on a phone')
    await phone.goto(`${home}#/object`)
    await phone.getByRole('link', { name: 'Cherries' }).waitFor()
    await typeOnRoles(phone, '3D objects on a phone')
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the list is wider than the phone')
    await phone.context().close()
  })

  await part('an object that is not there and a browser without WebGL', 30, async () => {
    const none = await open('#/object?kind=nothing')
    await none.getByRole('heading', { name: '3D objects' }).waitFor()
    // As text: a function would come with helpers of the bundler that the page does not have.
    await none.addInitScript("const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, options) { return kind === 'webgl2' ? null : get.call(this, kind, options) }")
    await none.goto(`${home}#/object?kind=die`)
    await none.reload()
    await none.getByText('This browser cannot draw this page').waitFor()
    await none.context().close()
  })

  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}

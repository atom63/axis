/**
 * The library's canvas in Chromium: the posters come, a hand moves them, each shape draws something of its own, a
 * poster picked opens large and goes back, and a browser without WebGL says where the posters are.
 */
import assert from 'node:assert/strict'
import { chromium, devices, type Page } from 'playwright'
import { createServer } from 'vite'
import { cornersShareCentre } from './concentric'
import { typeOnRoles } from './typeRoles'

const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'silent' })
await server.listen()
const url = `${server.resolvedUrls!.local[0]}#/library/canvas`
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || process.env.PW_CHROMIUM || undefined, args: ['--enable-unsafe-swiftshader'] })
const errors: string[] = []

async function open(address: string, options: Parameters<typeof browser.newContext>[0]) {
  // Without its own movement the canvas only changes when something is done to it.
  const page = await (await browser.newContext({ locale: 'en-US', reducedMotion: 'reduce', ...options })).newPage()
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto(address, { waitUntil: 'domcontentloaded' })
  return page
}

/** How many colours the middle of the canvas has, and what they are, small. */
async function look(page: Page) {
  const picture = (await page.locator('.library-canvas__stage').screenshot({ type: 'png' })).toString('base64')
  return page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const paint = Object.assign(document.createElement('canvas'), { width: 48, height: 30 }).getContext('2d')!
    paint.drawImage(image, 0, 0, 48, 30)
    const pixels = [...paint.getImageData(0, 0, 48, 30).data]
    const colors = new Set<number>()
    for (let at = 0; at < pixels.length; at += 4) colors.add(((pixels[at] >> 5) << 6) | ((pixels[at + 1] >> 5) << 3) | (pixels[at + 2] >> 5))
    return { pixels, colors: colors.size }
  }, picture)
}
type Look = Awaited<ReturnType<typeof look>>
const change = (a: Look, b: Look) => a.pixels.reduce((sum, value, at) => sum + Math.abs(value - b.pixels[at]), 0) / a.pixels.length
/** The canvas once it is full of pictures and nothing more comes. */
async function settled(page: Page, what: string) {
  let before = await look(page)
  for (let tries = 0; tries < 60; tries++) {
    await page.waitForTimeout(400)
    const now = await look(page)
    if (now.colors > 40 && change(before, now) < 0.3) return now
    before = now
  }
  throw new Error(`${what}: the canvas does not come to rest with its posters (${before.colors} colours)`)
}

try {
  // A poster flies in from out of sight, so the first frames show none: that is no full canvas.
  for (const shape of ['wall', 'tunnel']) {
    const slow = await (await browser.newContext({ viewport: { width: 1200, height: 750 } })).newPage()
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await slow.route(/\/library\/.*\.(webp|jpe?g|png|avif)/, async (route) => {
      await held
      await route.continue()
    })
    await slow.goto(`${url}?shape=${shape}`, { waitUntil: 'domcontentloaded' })
    await slow.locator('.library-canvas__stage').waitFor()
    // Longer than the posters fly.
    await slow.waitForTimeout(2500)
    assert.ok(await slow.locator('.library-canvas__wait .studio-opening').isVisible(), `${shape}: blank posters without a word that they are on their way`)
    release()
    await slow.locator('.library-canvas__wait .studio-opening').waitFor({ state: 'detached', timeout: 60_000 })
    await slow.context().close()
  }
  console.log('ok the canvas says that its posters are on their way, until they are there')

  const page = await open(url, { viewport: { width: 1200, height: 750 } })
  const stage = page.locator('.library-canvas__stage')
  const poster = () => page.evaluate(() => new URLSearchParams(location.hash.split('?')[1]).get('poster'))
  let now = await settled(page, 'wall')
  await typeOnRoles(page, 'canvas')
  await cornersShareCentre(page, 'canvas')
  console.log('ok the wall fills with posters')

  for (const [what, act] of [
    ['a drag', async () => {
      await page.mouse.move(600, 400)
      await page.mouse.down()
      await page.mouse.move(420, 320, { steps: 5 })
      await page.mouse.up()
    }],
    ['a scroll', () => page.mouse.wheel(0, 240)],
    ['a pinch', async () => {
      await page.keyboard.down('Control')
      await page.mouse.wheel(0, -120)
      await page.keyboard.up('Control')
    }],
    ['the button for closer', () => page.getByRole('button', { name: 'Closer' }).click()],
  ] as const) {
    await act()
    const next = await settled(page, what)
    assert.ok(change(now, next) > 8, `${what} does not move the canvas`)
    assert.equal(await poster(), null, `${what} opens a poster`)
    now = next
  }
  console.log('ok a drag, a scroll and a pinch move the canvas and open nothing')

  for (const name of ['Globe', 'Tunnel', 'Drift', 'Wall']) {
    await page.getByRole('radio', { name }).click()
    const next = await settled(page, name)
    assert.ok(change(now, next) > 8, `${name} looks like the shape before it`)
    now = next
  }
  assert.ok(!page.url().includes('shape='), 'the wall is the address without a shape')
  console.log('ok four shapes, each in the address')

  // The middle of the wall may be a gap, so the label says when a poster is under the pointer.
  const label = page.locator('.library-canvas__label span')
  for (let x = 560; x < 760 && !(await label.count()); x += 30) {
    await page.mouse.move(x, 380)
    await page.waitForTimeout(150)
  }
  const name = await label.evaluate((element) => element.firstChild!.textContent!)
  await page.mouse.down()
  await page.mouse.up()
  const viewer = page.getByRole('dialog')
  await viewer.waitFor()
  assert.ok(await poster(), 'the open poster is not in the address')
  assert.ok(await viewer.getByRole('img', { name }).count(), `${name} was picked and another opened`)
  await page.keyboard.press('Escape')
  await viewer.waitFor({ state: 'detached' })
  assert.equal(await poster(), null)
  await settled(page, 'closed')
  console.log('ok a poster picked opens large and goes back')

  await page.mouse.move(5, 740)
  await stage.focus()
  await page.keyboard.press('Enter')
  await viewer.waitFor()
  await page.keyboard.press('Escape')
  await viewer.waitFor({ state: 'detached' })
  await stage.focus()
  await page.keyboard.press('ArrowRight')
  await label.waitFor()
  await page.keyboard.press('Enter')
  await viewer.waitFor()
  await page.goBack()
  await viewer.waitFor({ state: 'detached' })
  console.log('ok the keyboard walks and opens, the back button closes')

  for (const shape of ['globe', 'tunnel', 'drift']) {
    await page.goto(`${url}?shape=${shape}`)
    await page.reload()
    await stage.focus()
    await page.keyboard.press('ArrowUp')
    await label.waitFor()
  }
  console.log('ok the keyboard finds a poster in every shape')

  // With its movement on: a poster on its way to the front stays there as the shape changes under it.
  const lively = await open(url, { viewport: { width: 1000, height: 640 }, reducedMotion: 'no-preference' })
  await lively.locator('.library-canvas__stage').focus()
  await lively.waitForTimeout(3000)
  // Both in one step of the page: on a slow machine the poster would have opened by the time a second command came.
  await lively.evaluate(() => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    const globe = [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find(({ textContent }) => textContent === 'Globe')!
    if (document.querySelector('[role="dialog"]')) throw new Error('the poster opened without a flight')
    globe.click()
  })
  await lively.getByRole('dialog').waitFor()
  // The address follows the viewer; a poster opened over the shape before never gets there.
  await lively.waitForURL(/shape=globe&poster=/)
  // The poster in front is still there as the viewer goes, so nothing vanishes from one frame to the next.
  const stands = lively.evaluate(
    () =>
      new Promise<boolean>((done) => {
        const watch = new MutationObserver(() => {
          if (document.querySelector('[role="dialog"]')) return
          watch.disconnect()
          done(!document.querySelector<HTMLElement>('.library-canvas__front')!.hidden)
        })
        watch.observe(document.body, { childList: true })
      }),
  )
  await lively.keyboard.press('Escape')
  assert.ok(await stands, 'the poster in front goes back before the viewer has gone')
  await lively.waitForFunction(() => document.querySelector<HTMLElement>('.library-canvas__front')!.hidden)
  assert.match(lively.url(), /shape=globe$/)
  // The graphics card goes and comes back, as on a phone put away.
  for (let times = 0; times < 4; times++) {
    await lively.evaluate(async () => {
      const lose = document.querySelector<HTMLCanvasElement>('.library-canvas__stage')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
      lose.loseContext()
      await new Promise((done) => setTimeout(done, 100))
      lose.restoreContext()
      await new Promise((done) => setTimeout(done, 400))
    })
  }
  assert.equal(await lively.locator('.library-canvas__failed').count(), 0, 'the canvas gives up after losing the graphics card')
  await lively.close()
  console.log('ok a poster in flight, another shape, a lost graphics card')

  // From one version to another further along: it fades, where the viewer alone would cut.
  const versions = await open(`${server.resolvedUrls!.local[0]}#/library?poster=${encodeURIComponent('drawings/stood-up')}`, { viewport: { width: 1000, height: 700 }, reducedMotion: 'no-preference' })
  const thumbs = versions.getByRole('dialog').getByRole('tab')
  await thumbs.nth(3).waitFor()
  await versions.evaluate("const start = document.startViewTransition; window.fades = 0; document.startViewTransition = function (change) { window.fades++; return start.call(this, change) }")
  const fades = () => versions.evaluate<number>('window.fades')
  await thumbs.nth(3).click()
  await versions.waitForFunction(() => document.querySelectorAll('[role="dialog"] [role="tab"]')[3].getAttribute('aria-selected') === 'true')
  assert.equal(await fades(), 1, 'a version further along is cut to')
  // Two at once: the last one counts.
  await thumbs.nth(0).evaluate((first: HTMLElement) => {
    first.click()
    document.querySelectorAll<HTMLElement>('[role="dialog"] [role="tab"]')[4].click()
  })
  await versions.waitForFunction(() => document.querySelectorAll('[role="dialog"] [role="tab"]')[4].getAttribute('aria-selected') === 'true' && !('turning' in document.documentElement.dataset))
  await versions.close()
  console.log('ok a version further along fades in')

  const phone = await open(`${url}?shape=globe`, { ...devices['iPhone 13'] })
  await settled(phone, 'phone')
  const dock = (await phone.locator('.library-canvas__dock').boundingBox())!
  assert.ok(dock.x >= 0 && dock.x + dock.width <= 390, 'the dock is wider than the phone')
  assert.ok(await phone.locator('.library-canvas__dock').evaluate((element) => element.scrollWidth <= element.clientWidth), 'the dock cuts its buttons off')
  console.log('ok a phone shows the shapes whole')

  const plain = await browser.newContext({ locale: 'en-US' }).then((context) => context.newPage())
  // As text: a function would come with helpers of the bundler that the page does not have.
  await plain.addInitScript("const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, options) { return kind === 'webgl2' ? null : get.call(this, kind, options) }")
  await plain.goto(url)
  await plain.locator('.library-canvas__failed').waitFor()
  await plain.getByRole('link', { name: 'Library' }).click()
  await plain.locator('.poster-wall').waitFor()
  console.log('ok without WebGL the page leads back to the library')

  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}

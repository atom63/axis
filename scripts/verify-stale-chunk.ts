/**
 * Acts out a deploy while a tab is open: the built studio loads its index, then every file it has not
 * loaded yet answers 404, as the old names do once a new deploy is live. Opening a tool must reload once
 * and land on a page of the editor with that tool on it, with no error painted. A page still missing after the reload is really broken:
 * it shows the error and does not reload again.
 *
 * The same tab is offered the new version: one toast that a keyboard can close, that stays closed for that deploy and comes
 * back for the next one. On a phone it leaves the tab bar free.
 */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Browser } from 'playwright'
import { build, preview } from 'vite'

const ERROR_TEXT = 'Something went wrong'
/** A real reload takes a round trip, long enough to see an error behind it. */
const RELOAD_DELAY_MS = 500

async function openToolAfterDeploy(browser: Browser, url: string, goneAfterReload: boolean) {
  const context = await browser.newContext({ locale: 'en-US' })
  try {
    const page = await context.newPage()
    const missing = new Set<string>()
    let documents = 0
    let deployed = false
    let errorPainted = false
    await context.exposeFunction('reportError', () => { errorPainted = true })
    await context.addInitScript(`(() => {
      const watch = () => {
        if (document.body?.innerText.includes(${JSON.stringify(ERROR_TEXT)})) window.reportError()
        requestAnimationFrame(watch)
      }
      requestAnimationFrame(watch)
    })()`)
    await page.route('**/*', async (route) => {
      const request = route.request()
      if (request.isNavigationRequest()) {
        documents += 1
        if (documents > 1) await new Promise((resolve) => setTimeout(resolve, RELOAD_DELAY_MS))
      }
      const { pathname } = new URL(request.url())
      if (deployed && documents === 1 && pathname.startsWith('/assets/')) missing.add(pathname)
      if (missing.has(pathname) && (documents === 1 || goneAfterReload)) return route.fulfill({ status: 404, body: '' })
      return route.continue()
    })
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.locator('.poster-wall').waitFor()
    deployed = true
    await page.evaluate(() => { window.location.hash = '#/tools/sign-wall' })
    // Long enough to see a second reload or an error; the tool's first drawing may take longer on a slow machine.
    await page.waitForTimeout(5000)
    const drawn = page.locator('[data-element="sign-wall"]').first()
    if (!goneAfterReload) await drawn.waitFor({ timeout: 30_000 }).catch(() => undefined)
    return { arrived: await drawn.isVisible(), errorPainted, hash: new URL(page.url()).hash, missing: missing.size, reloads: documents - 1 }
  } finally {
    await context.close()
  }
}

const outDir = await mkdtemp(join(tmpdir(), 'axis-stale-chunk-'))
const problems: string[] = []
/** The editor is at work and has had time to fetch the rest when the deploy comes: another page, with pictures that need more renderers and tools not used so far, is still drawn. */
async function drawAfterDeploy(browser: Browser, url: string) {
  const context = await browser.newContext({ locale: 'en-US' })
  try {
    const element = (tool: string, at: number, sample?: string) => ({ id: `e${at}`, tool, ...(sample && { inputs: { subject: { sample } } }), frame: { columns: [1, 12], rows: [at * 3 + 1, at * 3 + 3] } })
    const pages = {
      pbefore0: [element('photo-slice', 0, 'runner')],
      pafter00: [element('tape', 0), element('type-rings', 1), element('data-chart', 2), element('photo-slice', 3, 'runner')],
    }
    for (const [id, elements] of Object.entries(pages)) await context.addInitScript(`localStorage.setItem('axis-studio:page:${id}', ${JSON.stringify(JSON.stringify({ made: 1, at: 1, page: { format: 'axis/2', canvas: '4:5', palette: 'studio-white', elements } }))})`)
    const page = await context.newPage()
    const pictures = page.locator('.layout-canvas__svg [data-element] image')
    await page.goto(`${url}#/layout?page=pbefore0`)
    await pictures.first().waitFor({ state: 'attached', timeout: 60_000 })
    // The editor's idle fetch, then the renderer's.
    await page.waitForTimeout(3_000)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(5_000)
    await page.waitForLoadState('networkidle')
    let gone = 0
    await context.route('**/assets/**/*.js', (route) => {
      gone += 1
      return route.fulfill({ status: 404, body: 'gone' })
    })
    await page.evaluate(() => { window.location.hash = '#/layout?page=pafter00' })
    const drawn = await page.waitForFunction(() => document.querySelectorAll('.layout-canvas__svg [data-element] image').length >= 4, undefined, { timeout: 40_000 }).then(() => true, () => false)
    return { drawn, gone }
  } finally {
    await context.close()
  }
}

/** Another deploy goes live under an open tab: what the tab says, at a window's width. */
async function offerUpdate(browser: Browser, url: string, width: number) {
  const found: string[] = []
  const context = await browser.newContext({ locale: 'en-US', viewport: { width, height: 844 } })
  try {
    const page = await context.newPage()
    let live: string | undefined
    await page.route('**/build-manifest.json*', (route) => (live ? route.fulfill({ json: { buildId: live } }) : route.continue()))
    const offer = page.getByText('A new version is available')
    // The studio checks when its tab is shown again.
    const showTab = async () => {
      const checked = page.waitForResponse('**/build-manifest.json*')
      await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) })
      await checked
      await page.waitForTimeout(600)
    }
    const first = page.waitForResponse('**/build-manifest.json*')
    await page.goto(url)
    await first
    await page.waitForTimeout(600)
    if (await offer.count()) found.push('the deploy a tab runs is offered to it')
    live = 'second'
    await showTab()
    if ((await offer.count()) !== 1) return [...found, 'a newer deploy is not offered']
    const box = await page.locator('[data-sonner-toast]').boundingBox()
    if (width < 768 && (!box || box.y > 200)) found.push('on a phone the offer lies over the controls at the bottom')
    await page.getByRole('button', { name: 'Close toast' }).press('Enter')
    await page.waitForTimeout(600)
    if (await offer.count()) found.push('the offer does not close')
    await showTab()
    if (await offer.count()) found.push('a deploy that was put off is offered again')
    live = 'third'
    await showTab()
    if ((await offer.count()) !== 1) found.push('the deploy after one that was put off is not offered')
    return found
  } finally {
    await context.close()
  }
}

try {
  await build({ build: { outDir, emptyOutDir: true }, logLevel: 'error' })
  const server = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'silent' })
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || process.env.PW_CHROMIUM || undefined })
  try {
    const url = server.resolvedUrls?.local[0]
    if (!url) throw new Error('Unable to start the preview server')
    const [stale, broken] = await Promise.all([openToolAfterDeploy(browser, url, false), openToolAfterDeploy(browser, url, true)])
    const working = await drawAfterDeploy(browser, url)
    for (const width of [1280, 390]) problems.push(...(await offerUpdate(browser, url, width)).map((problem) => `${problem} (${width}px)`))
    if (!working.gone) problems.push('the open editor asked for no renderer, so nothing was tested')
    if (!working.drawn) problems.push('an editor open since before the deploy no longer draws')
    if (stale.missing === 0) problems.push('the editor asked for no file, so nothing was tested')
    if (stale.reloads !== 1) problems.push(`a stale page reloaded ${stale.reloads} times, expected 1`)
    if (stale.errorPainted) problems.push('a stale page painted the error')
    if (!stale.arrived || !stale.hash.startsWith('#/layout?')) problems.push(`a stale page did not open the tool (ended on ${stale.hash})`)
    if (broken.reloads !== 1) problems.push(`a broken page reloaded ${broken.reloads} times, expected 1`)
    if (!broken.errorPainted) problems.push('a broken page never showed its error')
  } finally {
    await browser.close()
    await server.close()
  }
} finally {
  await rm(outDir, { recursive: true, force: true })
}
if (problems.length) throw new Error(`A tab opened before a deploy is mishandled:\n  ${problems.join('\n  ')}`)
console.log('A tab opened before a deploy reloads once and opens the page; an open editor goes on drawing, and is offered the new version.')

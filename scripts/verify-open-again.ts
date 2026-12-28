/**
 * A page opened a second time, on a production build: its pictures come from the drawings this browser keeps, look
 * exactly as they were drawn, and no renderer is asked before they stand. The first time, only the sample photos the
 * page names are fetched, and of a Chinese font only the characters it writes, which look as the whole font draws them.
 * A drawing kept by another build is not used.
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Page } from 'playwright'
import { build, preview } from 'vite'

const KEPT = 'pagain00'
const problems: string[] = []
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${said}`)
  if (!ok) problems.push(said)
}

const outDir = await mkdtemp(join(tmpdir(), 'axis-open-again-'))
try {
  await build({ build: { outDir, emptyOutDir: true }, logLevel: 'error' })
  const server = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'silent' })
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || process.env.PW_CHROMIUM || undefined })
  try {
    const url = `${server.resolvedUrls!.local[0]}#/layout?page=${KEPT}`
    const context = await browser.newContext({ locale: 'en-US' })
    const kept = {
      format: 'axis/2',
      canvas: '4:5',
      palette: 'studio-white',
      elements: [{ id: 'picture', tool: 'photo-slice', inputs: { subject: { sample: 'runner' } }, frame: { columns: [1, 12], rows: [1, 8] } }, { id: 'words', text: '末班船\n「露天」·放映 Å', face: 'hanText', size: 60, align: 'end', frame: { columns: [1, 12], rows: [9, 12] } }],
    }
    // The page is put in before the app looks for it; how often a renderer is asked is counted.
    const put = `(() => {
      if (!localStorage.getItem('axis-studio:page:${KEPT}')) localStorage.setItem('axis-studio:page:${KEPT}', ${JSON.stringify(JSON.stringify({ made: 1, at: 1, page: kept }))})
      window.asked = 0
      const post = Worker.prototype.postMessage
      Worker.prototype.postMessage = function (...message) { window.asked += 1; return post.apply(this, message) }
    })()`
    await context.addInitScript(put)
    const requests: string[] = []
    context.on('request', (request) => requests.push(new URL(request.url()).pathname))

    /** The page's text as it is drawn. */
    const written = async (page: Page) => {
      const words = page.locator('.layout-canvas__svg path[d], .layout-canvas__svg use')
      await words.first().waitFor({ state: 'attached', timeout: 60_000 })
      return page.locator('.layout-canvas__svg').first().evaluate((svg) => [...svg.querySelectorAll('path, use')].map((drawn) => ['d', 'href', 'x', 'y', 'transform'].map((name) => drawn.getAttribute(name)).join(' ')).join('\n'))
    }

    /** The text after words are typed that the page did not have, once it stands still. */
    const typed = async (page: Page) => {
      await page.goto(`${url}&select=words`)
      // The address changed its end alone, which opens nothing by itself.
      await page.reload()
      await page.locator('.element-bar__words').click()
      await page.locator('#layout-text').fill('海上末班船\n「露天」·放映 Å')
      let before = ''
      for (let same = 0; same < 4; ) {
        await page.waitForTimeout(400)
        const now = await written(page)
        same = now === before ? same + 1 : 0
        before = now
      }
      return before
    }

    /** Opens the page and gives the picture on it, as its drawing, with how often a renderer was asked for it. */
    const open = async (page: Page) => {
      await page.goto(url)
      const image = page.locator('[data-element="picture"] image').first()
      await image.waitFor({ state: 'attached', timeout: 60_000 })
      return image.evaluate(async (node) => {
        const asked = (window as unknown as { asked: number }).asked
        return { asked, svg: await (await fetch(node.getAttribute('href')!)).text() }
      })
    }

    const first = await context.newPage()
    const drawn = await open(first)
    check(drawn.asked > 0, 'the first time a renderer draws it')
    const samples = requests.filter((path) => /^\/samples\/(cutouts\/)?[^/]+\.jpg$/.test(path))
    check(samples.length > 0 && samples.every((path) => path.endsWith('/runner.jpg')), `only its own photo is fetched (${samples.join(', ')})`)
    const words = await written(first)
    check(words.length > 500 && requests.some((path) => path.endsWith('.bin')) && !requests.some((path) => path.endsWith('NotoSansSC-Regular-subset.woff')), 'of its Chinese font only the characters on it are fetched')
    // Longer than a drawing has to stand before it is kept.
    await first.waitForTimeout(3000)
    await first.close()

    const second = await context.newPage()
    const again = await open(second)
    check(again.asked === 0, 'the second time none is asked before it stands')
    check(again.svg === drawn.svg, 'it is the same drawing')
    await second.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const request = indexedDB.open('axis-studio-drawings')
          request.onerror = () => reject(request.error)
          request.onsuccess = () => {
            const transaction = request.result.transaction('uses', 'readwrite')
            const uses = transaction.objectStore('uses')
            const all = uses.getAll()
            all.onsuccess = () => all.result.forEach((use: object) => uses.put({ ...use, version: 'another' }))
            transaction.oncomplete = () => resolve()
          }
        }),
    )
    await second.close()
    const third = await context.newPage()
    check((await open(third)).asked > 0, 'one kept by another build is drawn anew')

    // Without the files of outlines the whole font stands in for them.
    const without = await browser.newContext({ locale: 'en-US' })
    await without.addInitScript(put)
    await without.route('**/assets/glyphs/**', (route) => route.abort())
    const whole = await without.newPage()
    await open(whole)
    check((await written(whole)) === words, 'they stand where the whole font puts them')
    const parts = await browser.newContext({ locale: 'en-US' })
    await parts.addInitScript(put)
    const taken = await parts.newPage()
    await open(taken)
    const after = await typed(taken)
    check(after !== words && after === (await typed(whole)), 'so do words typed later')
    await taken.screenshot({ path: process.env.SHOT || undefined })
  } finally {
    await browser.close()
    await server.close()
  }
  check((await readFile(join(outDir, 'index.html'), 'utf8')).includes('modulepreload'), "the document asks for its page's scripts")
} finally {
  await rm(outDir, { recursive: true, force: true })
}
if (problems.length) process.exit(1)

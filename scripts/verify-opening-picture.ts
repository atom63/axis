/**
 * A page opens with its finished picture, on a production build: it is there before any code of the app, lies where the
 * editor then draws the page, and from then on no frame is without the poster. The next visit has it as sharp as the
 * screen, but never as the page was before a change.
 */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type BrowserContextOptions, type Page } from 'playwright'
import { build, preview } from 'vite'

const KEPT = 'popens00'
const problems: string[] = []
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${said}`)
  if (!ok) problems.push(said)
}

interface Box {
  x: number
  y: number
  w: number
  h: number
}
type Seen = { by: 'document' | 'editor' | 'drawn' | 'nothing'; box?: Box }
declare global {
  interface Window {
    seen: Seen[]
  }
}

const PAGE = {
  format: 'axis/2',
  canvas: '4:5',
  palette: 'studio-white',
  elements: [{ id: 'picture', tool: 'photo-slice', inputs: { subject: { sample: 'runner' } }, frame: { columns: [1, 12], rows: [1, 8] } }, { id: 'words', text: 'Last boat', size: 90, frame: { columns: [1, 12], rows: [9, 12] } }],
}

/** Put in before the page looks: the kept page with a plain red picture, and a note of every change in what stands for the poster. */
const start = (closed: boolean) => `(() => {
  if (!localStorage.getItem('axis-studio:page:${KEPT}')) {
    localStorage.setItem('axis-studio:page:${KEPT}', ${JSON.stringify(JSON.stringify({ made: 1, at: 1, page: PAGE }))})
    const canvas = Object.assign(document.createElement('canvas'), { width: 384, height: 480 })
    const context = canvas.getContext('2d')
    context.fillStyle = '#f00'
    context.fillRect(0, 0, 384, 480)
    localStorage.setItem('axis-studio:page-picture:${KEPT}', canvas.toDataURL('image/png'))
    ${closed ? "localStorage.setItem('axis-studio:library-closed', '1')" : ''}
  }
  window.seen = []
  const box = (node) => { const { x, y, width: w, height: h } = node.getBoundingClientRect(); return { x, y, w, h } }
  // The picture lies in the middle of its frame, as large as fits.
  const pictureBox = (image) => {
    const { x, y, width, height } = image.getBoundingClientRect()
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight)
    const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale]
    return { x: x + (width - w) / 2, y: y + (height - h) / 2, w, h }
  }
  const look = () => {
    const early = document.querySelector('#opening-picture img')
    const standIn = document.querySelector('.layout-canvas__opening')
    const there = (image) => image && image.complete && image.naturalWidth > 0
    const drawn = document.querySelector('.layout-canvas__svg .layout-canvas__page')
    const now = there(early) ? { by: 'document', box: pictureBox(early) } : there(standIn) ? { by: 'editor', box: box(standIn) } : drawn && !standIn && !document.querySelector('.layout-canvas__waiting') ? { by: 'drawn', box: box(drawn) } : { by: 'nothing' }
    if (JSON.stringify(now) !== JSON.stringify(window.seen.at(-1))) window.seen.push(now)
    requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
})()`

const LAYOUTS: Record<string, { context: BrowserContextOptions; closed?: true }> = {
  'on a phone': { context: { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } },
  'beside the open library': { context: { viewport: { width: 1440, height: 900 } } },
  'with the library closed': { context: { viewport: { width: 1440, height: 900 } }, closed: true },
}

const apart = (a: Box, b: Box) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.w - b.w), Math.abs(a.h - b.h))
const drawn = (page: Page) => page.waitForFunction(() => window.seen.at(-1)?.by === 'drawn', undefined, { timeout: 60_000 })

const outDir = await mkdtemp(join(tmpdir(), 'axis-opening-'))
try {
  await build({ build: { outDir, emptyOutDir: true }, logLevel: 'error' })
  const server = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'silent' })
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || process.env.PW_CHROMIUM || undefined })
  try {
    const home = server.resolvedUrls!.local[0]
    const url = `${home}#/layout?page=${KEPT}`

    /** No frame without the poster once it is there, and none in another place. */
    async function steady(page: Page, where: string) {
      const seen = await page.evaluate(() => window.seen)
      const from = seen.findIndex(({ by }) => by !== 'nothing')
      const shown = seen.slice(from)
      check(shown.every(({ by }) => by !== 'nothing'), `${where}: the poster stays once it is there (${shown.map(({ by }) => by).join(', ')})`)
      const last = shown.at(-1)!.box!
      const off = Math.max(...shown.map(({ box }) => (box ? apart(box, last) : Infinity)))
      check(off <= 1, `${where}: it never moves (${off.toFixed(2)} px)`)
    }

    await Promise.all(
      Object.entries(LAYOUTS).map(async ([where, { context: options, closed }]) => {
        const context = await browser.newContext({ locale: 'en-US', ...options })
        await context.addInitScript(start(!!closed))
        const page = await context.newPage()
        // The app's code waits until the poster has been looked for.
        let release = () => {}
        const held = new Promise<void>((resolve) => (release = resolve))
        await page.route('**/assets/**/*.js', async (route) => {
          await held
          await route.continue()
        })
        await page.goto(url, { waitUntil: 'commit' })
        const early = await page.waitForFunction(() => window.seen.at(-1)?.by === 'document', undefined, { timeout: 15_000 }).then(() => true, () => false)
        check(early, `${where}: the poster is there before the app`)
        release()
        await drawn(page)
        await steady(page, where)
        check((await page.locator('#opening-picture').count()) === 0, `${where}: the editor has taken over`)
        await context.close()
      }),
    )

    const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 900 } })
    await context.addInitScript(start(false))
    const page = await context.newPage()
    /** What the page opens with: how wide its picture is, and whether it is the red one or has anything of the change. */
    const opensWith = async () => {
      await page.waitForFunction(() => window.seen.some(({ by }) => by === 'document'), undefined, { timeout: 15_000 })
      return page.evaluate(() => (document.querySelector<HTMLImageElement>('#opening-picture img, .layout-canvas__opening'))?.naturalHeight)
    }
    const sharp = () => page.evaluate(async (id) => (await (await caches.open('axis-studio-page-pictures')).match(`/page-pictures/${id}`))?.headers.get('x-page-at') ?? undefined, KEPT)
    const until = async (what: string, is: () => Promise<boolean>) => {
      for (let tries = 0; tries < 150; tries += 1) {
        if (await is()) return
        await page.waitForTimeout(100)
      }
      throw new Error(what)
    }
    const reopen = async (withPicture = true) => {
      // Held back, so that what the document shows by itself can be looked at.
      await page.route('**/assets/LayoutPage-*.js', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1500))
        await route.continue()
      })
      await page.reload({ waitUntil: 'commit' })
      return withPicture ? opensWith() : undefined
    }
    await page.goto(url)
    await drawn(page)
    await until('no sharp picture is kept', async () => (await sharp()) === '1')
    const height = await reopen()
    check(height === 1440, `the next visit has it as sharp as the screen (${height} px high)`)
    await drawn(page)
    await steady(page, 'the next visit')

    await page.evaluate(() => caches.delete('axis-studio-page-pictures'))
    const small = await reopen()
    check(small === 480, `without the sharp one it opens with the small one (${small} px high)`)
    await drawn(page)

    // Changed, and left before a new picture was drawn.
    await page.evaluate((id) => {
      const key = `axis-studio:page:${id}`
      localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), at: 2 }))
    }, KEPT)
    await reopen(false)
    await drawn(page)
    const shown = await page.evaluate(() => window.seen.map(({ by }) => by))
    check(!shown.includes('document') && !shown.includes('editor'), `a page changed since does not open with an old picture (${shown.join(', ')})`)

    // It has its picture again once it has rested, or the next steps would have none to look at.
    await until('no sharp picture is kept of the changed page', async () => (await sharp()) === '2')

    // The editor cannot start: what went wrong is not hidden.
    const broken = await context.newPage()
    await broken.route('**/assets/LayoutPage-*.js', (route) => route.fulfill({ status: 404, body: 'gone' }))
    await broken.goto(url)
    await broken.waitForFunction(() => window.seen.some(({ by }) => by === 'document') && !document.querySelector('#opening-picture') && !!document.querySelector('#root')?.textContent, undefined, { timeout: 20_000 }).then(
      () => check(true, 'an editor that cannot start says so, with no picture over it'),
      () => check(false, 'an editor that cannot start says so, with no picture over it'),
    )
    await broken.close()

    // Another way to it: from the list of pages, and away again before it has opened.
    await page.goto(`${home}#/mine`)
    await page.reload()
    await page.locator(`a[href*="${KEPT}"]`).first().click()
    await drawn(page)
    check((await page.locator('#opening-picture').count()) === 0, 'opened from the list, nothing is left over')
    await page.goto('about:blank')
    await page.goto(url, { waitUntil: 'commit' })
    await opensWith()
    await page.evaluate(() => {
      window.location.hash = '#/mine'
    })
    await page.waitForFunction(() => !document.querySelector('#opening-picture'), undefined, { timeout: 5000 }).then(
      () => check(true, 'left before it opened, the picture goes too'),
      () => check(false, 'left before it opened, the picture goes too'),
    )
  } finally {
    await browser.close()
    await server.close()
  }
} finally {
  await rm(outDir, { recursive: true, force: true })
}
if (problems.length) process.exit(1)

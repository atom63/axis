/**
 * How long the site's pages take to open: a production build served as the site serves it (Brotli, the caching headers
 * of `vercel.json`), on a desktop and on a phone with a slow network and a slow processor. Run after `npm run build`.
 *   npx tsx scripts/bench-load.ts [--dist <folder>] [--json <file>] [--profile desktop|phone] [page ...]
 * `seen` is when the poster a page opens with is on screen, as its picture or on the editor's canvas.
 * `first` is a first visit, `again` a visit with the browser's cache filled.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash, X509Certificate } from 'node:crypto'
import { createSecureServer, type Http2ServerRequest, type Http2ServerResponse } from 'node:http2'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { brotliCompressSync, constants } from 'node:zlib'
import { chromium, devices, type Page } from 'playwright'

const args = process.argv.slice(2)
const option = (name: string) => {
  const at = args.indexOf(name)
  return at < 0 ? undefined : args.splice(at, 2)[1]
}
const dist = option('--dist') ?? 'dist'
const json = option('--json')
const only = option('--profile')

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff': 'font/woff', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }
const TEXT = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest'])
interface HeaderRule {
  source: string
  headers: { key: string; value: string }[]
}
const rules = (existsSync('vercel.json') && !process.env.BENCH_NO_HEADERS ? (JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers?: HeaderRule[] }).headers : undefined) ?? []
/** What the host sends without a rule: a hashed asset is kept, everything else is asked for again on every visit. */
const cacheControl = (path: string) =>
  rules.filter(({ source }) => new RegExp(`^${source}$`).test(path)).flatMap(({ headers }) => headers).find(({ key }) => key.toLowerCase() === 'cache-control')?.value ??
  (path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate')

/** The line to the visitor: every answer waits its round trip and shares one rate, a worker's requests too, which the browser's own throttling leaves out. */
const line = { latency: 0, bytesPerMs: Infinity, freeAt: 0 }
const seen = { bytes: 0, requests: 0, kinds: {} as Record<string, number> }
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const CHUNK = 16 * 1024
async function send(response: Http2ServerResponse, status: number, headers: Record<string, string>, body: Buffer, kind: string) {
  seen.requests++
  seen.bytes += body.length + 300
  seen.kinds[kind] = (seen.kinds[kind] ?? 0) + body.length / 1024
  await wait(line.latency)
  response.writeHead(status, headers)
  for (let at = 0; at < body.length; at += CHUNK) {
    const part = body.subarray(at, at + CHUNK)
    line.freeAt = Math.max(line.freeAt, performance.now()) + part.length / line.bytesPerMs
    const ahead = line.freeAt - performance.now()
    if (ahead > 1) await wait(ahead)
    if (response.destroyed) return
    response.write(part)
  }
  response.end()
}

// Over HTTP/2, as the site is: a page's many small files share one connection.
const keys = mkdtempSync(join(tmpdir(), 'bench-load-'))
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=127.0.0.1', '-keyout', join(keys, 'key.pem'), '-out', join(keys, 'cert.pem')], { stdio: 'ignore' })
const [key, cert] = ['key.pem', 'cert.pem'].map((name) => readFileSync(join(keys, name)))
rmSync(keys, { recursive: true })
// Trusted by its key: a certificate that is merely ignored keeps the browser from caching anything.
const trusted = createHash('sha256').update(new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' })).digest('base64')

const packed = new Map<string, Buffer>()
const server = createSecureServer({ key, cert }, (request: Http2ServerRequest, response: Http2ServerResponse) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname)
  const file = join(dist, normalize(path === '/' ? '/index.html' : path))
  if (!existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404)
    return void response.end()
  }
  const type = extname(file)
  if (process.env.BENCH_REQUESTS) console.log(`  ${String(Math.round(performance.now())).padStart(7)} ${path} ${Math.round(statSync(file).size / 1024)}`)
  const kind = /webp|jpg|png|svg/.test(type) ? 'pictures' : type.startsWith('.woff') ? 'fonts' : type.slice(1)
  const etag = `"${statSync(file).size}-${statSync(file).mtimeMs}"`
  const headers = { 'content-type': TYPES[type] ?? 'application/octet-stream', 'cache-control': cacheControl(path), etag }
  if (request.headers['if-none-match'] === etag) return void send(response, 304, headers, Buffer.alloc(0), kind)
  let body = packed.get(file)
  if (!body) {
    body = readFileSync(file)
    if (TEXT.has(type)) body = brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } })
    packed.set(file, body)
  }
  const range = /^bytes=(\d+)-(\d+)$/.exec(String(request.headers.range ?? ''))
  if (range && !TEXT.has(type)) {
    const part = body.subarray(Number(range[1]), Number(range[2]) + 1)
    return void send(response, 206, { ...headers, 'content-range': `bytes ${range[1]}-${range[2]}/${body.length}` }, part, 'fonts')
  }
  void send(response, 200, { ...headers, ...(TEXT.has(type) ? { 'content-encoding': 'br' } : {}) }, body, kind)
})
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
const base = `https://127.0.0.1:${(server.address() as AddressInfo).port}/`

const PROFILES = {
  desktop: { context: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, latency: 40, mbps: 30, cpu: 1 },
  phone: { context: devices['iPhone 13'], latency: 150, mbps: 1.6, cpu: 4 },
}
type Profile = keyof typeof PROFILES

/** Pages kept in the browser, made from the library's: what someone who has used the site for a while has. */
const KEPT = ['dense/last-boat', 'dense/five-hills', 'dense/keep-left', 'dense/no-answer', 'fx-deco/carton', 'looks/', 'shadow/', 'type-over-type/', 'christmas/', 'surface-modes/', 'print-modes/', 'acrylic/']
const sets = new Map<string, string>()
const pageFiles = KEPT.map((key) => {
  if (!key.endsWith('/')) return key
  const id = key.slice(0, -1)
  const set = JSON.parse(readFileSync(`src/library/sets/${id}.json`, 'utf8')) as { posters: { id: string; page?: boolean }[] }
  return `${id}/${set.posters.find(({ page }) => page)!.id}`
})
pageFiles.forEach((key, at) => sets.set(`p${String(at).padStart(7, '0')}`, key))

const ROUTES: Record<string, string> = {
  library: '#/library',
  sets: '#/library?view=sets',
  tools: '#/graphics',
  mine: '#/mine',
  editor: '#/layout?page=pblank00',
  page: '#/layout?page=p0000000',
  explore: '#/library/canvas',
}

/** Everything in view is there: the app has drawn, no picture in view is missing, and no preview is still being made. */
const ready = (page: Page, route: string) =>
  page.waitForFunction(
    (route) => {
      const root = document.querySelector('#root')
      if (!root?.firstElementChild || document.querySelector('.app-shell--opening')) return false
      const seen = (node: Element) => {
        const { top, bottom, left, right, width } = node.getBoundingClientRect()
        return width > 0 && bottom > 0 && right > 0 && top < innerHeight && left < innerWidth
      }
      if ([...document.images].some((image) => seen(image) && !(image.complete && image.naturalWidth))) return false
      if ([...document.querySelectorAll('.tool-preview[data-loading]')].some(seen)) return false
      if (route === 'library' || route === 'sets') return document.querySelectorAll('img').length > 3
      if (route === 'tools') return !!document.querySelector('.tool-preview, .home__tools img')
      if (route === 'mine') return document.querySelectorAll('.home-tile').length > 3
      if (route === 'page' || route === 'editor') return !!document.querySelector('.layout-canvas__svg') && !document.querySelector('.studio-opening, .layout-canvas__opening, .layout-canvas__waiting')
      return !!document.querySelector('canvas')
    },
    route,
    { timeout: 90_000, polling: 50 },
  )

/** The poster is on screen: its picture stands in for it, or it is drawn. */
const posterSeen = (page: Page) =>
  page.waitForFunction(() => {
    const image = document.querySelector<HTMLImageElement>('#opening-picture img, .layout-canvas__opening')
    return image ? image.complete && image.naturalWidth > 0 : !!document.querySelector('.layout-canvas__svg [data-element]')
  }, undefined, { timeout: 90_000, polling: 'raf' })

interface Result {
  profile: Profile
  page: string
  visit: string
  paint: number
  seen?: number
  ready: number
  busy: number
  kB: number
  requests: number
  kinds: Record<string, number>
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || process.env.PW_CHROMIUM || undefined, args: ['--enable-unsafe-swiftshader', `--ignore-certificate-errors-spki-list=${trusted}`] })
const results: Result[] = []
const names = args.length ? args : Object.keys(ROUTES)
for (const profile of (Object.keys(PROFILES) as Profile[]).filter((name) => !only || name === only)) {
  const { context: options, latency, mbps, cpu } = PROFILES[profile]
  for (const name of names) {
    const context = await browser.newContext({ ...options, locale: 'en-US' })
    // Another origin's page first would share nothing: the kept pages are put in by a script before the first load.
    const seed = [...sets].map(([id, key], at) => [id, JSON.parse(readFileSync(join(dist, `library/${key}.axis.json`), 'utf8')) as unknown, `data:image/webp;base64,${readFileSync(join(dist, `library/${key}-tile.webp`)).toString('base64')}`, at] as const)
    // tsx names the functions it compiles with a helper the browser does not have.
    await context.addInitScript('window.__name = (made) => made')
    await context.addInitScript((pages) => {
      if (!localStorage.getItem('bench')) {
        localStorage.setItem('bench', '1')
        for (const [id, page, picture, at] of pages) {
          localStorage.setItem(`axis-studio:page:${id}`, JSON.stringify({ made: 1e12 + at, at: 1e12 + at, page }))
          localStorage.setItem(`axis-studio:page-picture:${id}`, picture)
        }
      }
      const w = window as unknown as { __busy: number }
      w.__busy = 0
      new PerformanceObserver((list) => list.getEntries().forEach(({ duration }) => (w.__busy += duration - 50))).observe({ type: 'longtask', buffered: true })
    }, seed)
    for (const visit of ['first', 'again']) {
      const page = await context.newPage()
      const session = await context.newCDPSession(page)
      await session.send('Emulation.setCPUThrottlingRate', { rate: cpu })
      Object.assign(line, { latency, bytesPerMs: (mbps * 1e6) / 8 / 1000, freeAt: 0 })
      Object.assign(seen, { bytes: 0, requests: 0, kinds: {} })
      const start = Date.now()
      try {
        await page.goto(base + ROUTES[name], { waitUntil: 'commit' })
        const poster = name === 'page' ? posterSeen(page).then(() => Date.now() - start) : undefined
        await ready(page, name)
        const readyAt = Date.now() - start
        const { paint, busy } = await page.evaluate(() => ({
          paint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0,
          busy: (window as unknown as { __busy: number }).__busy,
        }))
        const result = { profile, page: name, visit, paint: Math.round(paint), seen: await poster, ready: readyAt, busy: Math.round(busy), kB: Math.round(seen.bytes / 1024), requests: seen.requests, kinds: Object.fromEntries(Object.entries(seen.kinds).map(([kind, size]) => [kind, Math.round(size)])) }
        results.push(result)
        console.log(`${profile.padEnd(8)}${name.padEnd(9)}${visit.padEnd(6)} paint ${String(result.paint).padStart(6)}${result.seen === undefined ? '' : `  seen ${String(result.seen).padStart(6)}`}  ready ${String(result.ready).padStart(6)}  busy ${String(result.busy).padStart(6)}  ${String(result.kB).padStart(6)} kB  ${String(result.requests).padStart(3)} requests  ${JSON.stringify(result.kinds)}`)
      } catch (error) {
        console.log(`${profile.padEnd(8)}${name.padEnd(9)}${visit.padEnd(6)} ${String(error).split('\n')[0]}`)
      }
      if (process.env.BENCH_SHOTS) await page.screenshot({ path: join(process.env.BENCH_SHOTS, `${profile}-${name}-${visit}.png`) })
      await page.close()
    }
    await context.close()
  }
}
await browser.close()
server.close()
if (json) writeFileSync(json, JSON.stringify(results, undefined, 1))

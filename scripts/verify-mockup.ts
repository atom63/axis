/**
 * A page as a mockup in Chromium. Every kind of mockup there is: its words, its pictures, and each view and choice of it
 * drawn. Then, with a record, from the editor to the mockup in one press, what is on each side, the light, a hand on it,
 * the picture that is saved, a phone, and a browser without WebGL.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { chromium, devices, type Page } from 'playwright'
import { createServer } from 'vite'
import { coverColors, groundColor, pressedFrom } from '../src/mockup/colors'
import { MESSAGES } from '../src/i18n/messages'
import type { MockupKind } from '../src/mockup/kind'
import { mockupKind, MOCKUPS } from '../src/mockup/kinds'
import { readLook, startLook } from '../src/mockup/look'
import { tonesOn } from '../src/mockup/sidePages'
import { contrastRatio } from '../src/tools/layout/layer'
import { photoPalettes } from '../src/tools/image/palettes'
import { into, makeScene, STRAIGHT, turnedBy } from '../src/mockup/scene'
import { cornersShareCentre } from './concentric'
import { mine } from './shard'
import { typeOnRoles } from './typeRoles'

// What is kept is read as it is meant, whatever is in it.
const record = mockupKind('record')!
const START = startLook(record)
for (const kind of MOCKUPS) assert.deepEqual(readLook(kind, null), startLook(kind))
assert.deepEqual(readLook(record, { choices: { pressing: 'gold' }, color: 'red', view: 'flat', fill: 1, sides: { back: '../x' } }), { ...START, view: 'flat' })
// As records were kept when they were the only kind.
assert.deepEqual(readLook(record, { pressing: 'smoke', light: 'soft', view: 'both', back: 'p1', a: 'p2' }), { ...START, choices: { pressing: 'smoke' }, light: 'soft', view: 'both', sides: { back: 'p1', a: 'p2' } })

// A kind is whole: its words in both languages, its pictures, a start that it has, and scenes that stand in their frame.
for (const kind of MOCKUPS as readonly MockupKind[]) {
  const { id, sides, choices, views, start, plate } = kind
  const words = ['', '.slider', ...(kind.spins ? ['.spin'] : []), ...(kind.cut ? ['.fill'] : []), ...sides.flatMap((side, at) => [`.side.${side.id}`, ...(at ? [`.side.${side.id}.of`] : [])]), ...choices.flatMap((choice) => ['', ...choice.values.map((value) => `.${value}`)].map((value) => `.${choice.id}${value}`)), ...Object.keys(views).map((view) => `.view.${view}`)]
  for (const [locale, messages] of Object.entries(MESSAGES)) for (const word of words) assert.ok((messages as Record<string, string>)[`mockup.${id}${word}`], `${locale} has no word for mockup.${id}${word}`)
  const pictures = [id, ...choices.filter((choice) => choice.tiles && choice.id !== plate?.choice).flatMap((choice) => choice.values.map((value) => `${id}-${value}`))]
  for (const picture of pictures) assert.ok(existsSync(`public/mockups/${picture}.jpg`), `no public/mockups/${picture}.jpg: npm run render:mockup-tiles -- --only ${id}`)
  assert.ok(views[start.view] && choices.length && choices.every((choice) => choice.values.includes(start.choices[choice.id])), `${id} starts with something it does not have`)
  assert.ok(sides.slice(1).every((side) => side.made), `${id} has a side nobody makes`)
  const first = choices[0]
  for (const value of first.values)
    for (const view of Object.keys(views))
      for (const shape of [0.5625, 0.8, 1, 1.7775])
        for (const aspect of [0.5625, 1, 1.7775]) {
          const { things, camera } = makeScene(kind, { view, choices: { ...start.choices, [first.id]: value }, amount: views[view].amount, spin: 0, shape }, { light: 'sun', ground: [1, 1, 1], aspect, turned: STRAIGHT })
          if (views[view].frame) continue
          const { at, toEye, up, dist, fov } = camera
          const unit = (a: number[]) => a.map((part) => part / Math.hypot(...a))
          const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
          const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
          const right = unit(cross(up, toEye))
          const top = cross(toEye, right)
          for (const thing of things) {
            assert.ok(thing.half, `${id} ${view} has a thing without its half box`)
            const m = into(thing)
            for (let corner = 0; corner < 8; corner += 1) {
              const q = thing.half.map((part, axis) => (corner & (1 << axis) ? part : -part))
              const from = [0, 1, 2].map((axis) => thing.pos[axis] + m[axis] * q[0] + m[axis + 3] * q[1] + m[axis + 6] * q[2] - at[axis])
              const far = dist - dot(from, toEye)
              assert.ok(Math.abs(dot(from, top) / far) <= fov / 2 && Math.abs(dot(from, right) / far) <= (fov * aspect) / 2, `${id} ${value} ${view} is cut off in a frame of ${aspect} with a cover of ${shape}`)
            }
          }
        }
}
const wall = mockupKind('poster')!.views.side
assert.ok(wall.camera.az + turnedBy(wall, STRAIGHT, { az: -900 }).az > -80, 'a hand can turn a poster until it is seen from behind the wall')
assert.ok(mockupKind('poster')!.views.room.camera.el + turnedBy(mockupKind('poster')!.views.room, STRAIGHT, { el: -900 }).el >= 0, 'a hand can turn a poster until it is seen from under the floor')
assert.equal(readLook(mockupKind('book')!, { amount: 0.2 }).amount, 0.2)
assert.equal(readLook(mockupKind('book')!, { amount: 2 }).amount, undefined)
console.log('ok every kind has its words, its pictures, and room for what stands in each view')

// Two thirds red, a third near black: red is the vinyl, and a cover of one colour still has three.
const pixels = (...colors: [number, number, number][]) => new Uint8ClampedArray(colors.flatMap((color) => [...color, 255]))
const two = coverColors(pixels([220, 60, 30], [220, 60, 30], [20, 20, 24]))
assert.equal(two.strong[0], '#dc3c1e')
assert.equal(two.main, '#dc3c1e')
const plain = coverColors(pixels([255, 255, 255]))
assert.equal(new Set(plain.strong).size, 3, 'a plain cover has too few colours')
assert.equal(new Set(pressedFrom(plain.strong[1], plain)).size, 3)
for (const ground of ['auto', 'color', 'deep', 'paper', 'night'] as const) assert.match(groundColor(ground, two), /^#[0-9a-f]{6}$/)
// A spine and a back can be read whatever the cover's palette and main colour are, and keep that palette where it reads.
for (const own of photoPalettes)
  for (const ground of ['#5e0f20', '#808080', '#f4b8c0', '#1a1a1a', '#fafafa', '#2030d0', '#00a060']) {
    const { palette, tones } = tonesOn([ground, '#ffffff'], { palette: own.id })
    const { roles } = photoPalettes.find(({ id }) => id === palette)!
    tones.forEach((tone, at) => assert.ok((contrastRatio(roles[tone], [ground, '#ffffff'][at]) ?? 0) >= 4.5, `a book in ${own.id} on ${ground} cannot be read`))
  }
assert.equal(tonesOn([photoPalettes[1].roles.background], { palette: photoPalettes[1].id }).palette, photoPalettes[1].id)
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
  await page.route(/MockupStage\.tsx/, async (route) => {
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
  const stage = page.locator('.mockup-stage')
  if (act) {
    await page.waitForFunction(() => Number(document.querySelector<HTMLElement>('.mockup-stage')?.dataset.samples) >= 2)
    await stage.evaluate((element: HTMLElement) => (element.dataset.samples = '0'))
    await act()
  }
  await page.waitForFunction(() => Number(document.querySelector<HTMLElement>('.mockup-stage')?.dataset.samples) >= 2)
  const picture = (await stage.screenshot({ type: 'png', timeout: 120_000 })).toString('base64')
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
  // Parts that share nothing, for two processes (`shard.ts`).
  if (mine(100)) {
    const page = await open('#/layout?page=cover')
    await page.getByRole('button', { name: /^Export/ }).first().click()
    await page.getByRole('button', { name: 'Show as a mockup' }).click()
    await page.waitForURL(/#\/mockup\?page=cover$/)
    // A page that is no square is a poster first; another kind is one press away, and then the one it opens as.
    await page.getByRole('button', { name: 'Tape', exact: true }).waitFor()
    const hung = await drawn(page)
    await page.getByRole('button', { name: 'Record', exact: true }).click()
    await page.waitForURL(/#\/mockup\?page=cover&as=record$/)
    await page.getByRole('button', { name: 'Smoke', exact: true }).waitFor()
    let now = await drawn(page)
    assert.ok(change(hung, now) > 2, 'another kind is the same picture')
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
        await page.locator('.mockup-stage').focus()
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
    assert.deepEqual(await look(page), { ...START, view: 'both', light: 'blinds', ground: 'night', choices: { pressing: 'black' } })
    await page.reload()
    await drawn(page)
    assert.equal(await page.getByRole('button', { name: 'Blinds' }).getAttribute('aria-pressed'), 'true', 'the look is gone after a reload')
    console.log('ok view, light, table, vinyl and hand each change it, and it is kept')

    // A side made from the cover becomes a page of its own, and comes back changed.
    const side = (name: string) => page.locator('.mockup-side').filter({ hasText: name })
    const pictureOf = (name: string) => side(name).locator('img').getAttribute('src')
    await side('Side A').locator('img').waitFor()
    const made = await pictureOf('Side A')
    await side('Side A').click()
    await page.getByRole('menuitem', { name: 'Edit in the editor' }).click()
    await page.waitForURL(/#\/layout\?page=/)
    const label = new URLSearchParams(page.url().split('?')[1]).get('page')!
    assert.notEqual(label, 'cover')
    assert.equal((await look(page)).sides.a, label)
    await page.evaluate((id) => {
      const key = `axis-studio:page:${id}`
      const kept = JSON.parse(localStorage.getItem(key)!)
      kept.page.elements.find((element: { id: string }) => element.id === 'name').text = 'Other Name'
      localStorage.setItem(key, JSON.stringify(kept))
    }, label)
    await page.reload()
    await page.getByRole('button', { name: /^Export/ }).first().click()
    await page.getByRole('button', { name: 'Show as a mockup' }).click()
    await page.waitForURL(/#\/mockup\?page=cover$/)
    await side('Side A').locator('img').waitFor()
    assert.notEqual(await pictureOf('Side A'), made, 'the record does not show the label that was changed')
    await side('Side A').click()
    await page.getByRole('menuitem', { name: 'Make it from the cover again' }).click()
    await page.waitForFunction((picture) => [...document.querySelectorAll('.mockup-side')].find((element) => element.textContent?.includes('Side A'))?.querySelector('img')?.src === picture, made)
    assert.equal((await look(page)).sides.a, undefined)
    await side('Back').click()
    await page.getByRole('menuitem', { name: /side A$/ }).click()
    assert.equal((await look(page)).sides.back, label)
    // A page of its own that lies on another's record still has its own, and one whose cover is gone as well.
    const ways = await page.evaluate(async ([id, module]) => {
      const { coverOf } = await import(/* @vite-ignore */ module)
      const kept = localStorage.getItem('axis-studio:record:cover')!
      const back = coverOf(id)
      localStorage.setItem(`axis-studio:record-side:${id}`, 'deleted')
      const own = [coverOf(id), coverOf('cover')]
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
    // The focus goes to the button that stops it. A processor is slow at every frame, and a click of the mouse waits for several.
    await page.waitForFunction(() => document.activeElement?.textContent === 'Stop', undefined, { timeout: 110_000 })
    await page.keyboard.press('Enter')
    await save.waitFor()
    console.log('ok a picture is saved at its full size, and can be stopped')

    await page.evaluate(async () => {
      const lose = document.querySelector<HTMLCanvasElement>('.mockup-stage')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
      lose.loseContext()
      await new Promise((done) => setTimeout(done, 100))
      lose.restoreContext()
    })
    await page.waitForFunction(() => !document.querySelector('.mockup-stage[data-samples]'))
    await drawn(page)
    // Another width is another arrangement of the same record.
    await page.locator('.mockup-stage').evaluate((element: HTMLElement) => (element.dataset.same = 'yes'))
    for (const width of [800, 600, 1200]) {
      await page.setViewportSize({ width, height: 700 })
      await page.getByRole('button', { name: 'Blinds' }).waitFor()
    }
    assert.equal(await page.locator('.mockup-stage').getAttribute('data-same'), 'yes', 'the record is made again at another width, and a picture being saved is lost')
    await page.context().close()
    console.log('ok it comes back after a lost graphics card, and a small window has its settings too')

  }
  if (mine(60)) {
    // From the menu: a finished picture becomes the cover, a page file the back.
    const list = await open('#/library')
    await list.getByRole('link', { name: 'Mockups' }).click()
    await list.getByRole('heading', { name: 'Mockups' }).waitFor()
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
    await list.waitForURL(/#\/mockup\?page=[^&]+&as=record&from=list$/)
    await drawn(list)
    const imported = new URLSearchParams(list.url().split('?')[1]).get('page')!
    const keptPage = (id: string) => list.evaluate((key) => JSON.parse(localStorage.getItem(key)!), `axis-studio:page:${id}`)
    const { name: title, page: made2 } = await keptPage(imported)
    assert.equal(title, 'Green Hills')
    assert.equal(made2.canvas, '1:1')
    assert.equal(made2.palette, 'ref-green-yellow', 'the labels are not in the colours of the picture')
    // The cover is the picture to its edges: nothing of the page shows round it.
    const corners = await list.locator('.mockup-side').first().locator('img').evaluate((image: HTMLImageElement) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight })
      const paint = canvas.getContext('2d')!
      paint.drawImage(image, 0, 0)
      return [2, 80, image.naturalWidth - 3].flatMap((at) => [[at, 2], [at, image.naturalHeight - 3]]).map(([x, y]) => [...paint.getImageData(x, y, 1, 1).data.slice(0, 3)])
    })
    for (const corner of corners) assert.ok(Math.abs(corner[0] - 10) + Math.abs(corner[1] - 132) + Math.abs(corner[2] - 93) < 20, `the imported cover does not fill its sleeve: ${corner}`)
    await list.locator('.mockup-side').filter({ hasText: 'Back' }).click()
    await choose(() => list.getByRole('menuitem', { name: 'Import a file' }).click(), { name: 'Their Back.axis.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(poster)) })
    await list.waitForFunction((id) => JSON.parse(localStorage.getItem(`axis-studio:record:${id}`) ?? '{}').sides?.back, imported)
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
      await list.locator('.mockup-side').filter({ hasText: side }).click()
      await choose(() => list.getByRole('menuitem', { name: 'Import a file' }).click(), green)
      await meanwhile()
      release()
      await list.waitForFunction((count) => Object.keys(localStorage).filter((key) => key.startsWith('axis-studio:page:')).length > count, before)
      await list.unroute(module)
    }
    const back = (await keptLook()).sides.back
    await slowly('Back', async () => {
      await list.locator('.mockup-side').filter({ hasText: 'Side A' }).click()
      await Promise.all([list.waitForEvent('filechooser'), list.getByRole('menuitem', { name: 'Import a file' }).click()])
    })
    await list.waitForFunction(([id, was]) => {
      const look = JSON.parse(localStorage.getItem(`axis-studio:record:${id}`) ?? '{}')
      return look.sides.a || look.sides.back !== was
    }, [imported, back])
    const late = await keptLook()
    assert.ok(late.sides.back && late.sides.back !== back, 'a slow picture does not reach its side')
    assert.equal(late.sides.a, undefined, 'a slow picture lands on the side chosen after it')
    await slowly('Front', () => list.getByRole('link', { name: 'Back to mockups' }).or(list.getByRole('button', { name: 'Back to mockups' })).click())
    // Its photo is stored after the page; only then would the record open.
    await list.waitForTimeout(1500)
    assert.match(list.url(), /#\/mockup\?as=record$/, 'a slow picture opens its record after the page was left')
    assert.deepEqual(await keptLook(), late)
    await list.goto(`${home}#/mockup?page=${imported}&as=record&from=list`)
    // A page made as a side is not offered as a cover.
    await list.evaluate((cover) => {
      localStorage.setItem('axis-studio:page:side', localStorage.getItem('axis-studio:page:cover')!.replace('Last Ferry', 'Made Side'))
      localStorage.setItem('axis-studio:record-side:side', cover)
      const look = `axis-studio:record:${cover}`
      localStorage.setItem(look, JSON.stringify({ ...JSON.parse(localStorage.getItem(look)!), sides: { back: 'side' } }))
    }, imported)
    await list.reload()
    await list.locator('.mockup-side').filter({ hasText: 'Front' }).click()
    await list.getByRole('menuitem', { name: 'Last Ferry' }).waitFor()
    assert.equal(await list.getByRole('menuitem', { name: 'Made Side' }).count(), 0, 'a side is offered as a cover')
    await list.keyboard.press('Escape')
    // Another cover is another record.
    await list.locator('.mockup-side').filter({ hasText: 'Front' }).click()
    await list.getByRole('menuitem', { name: 'Last Ferry' }).click()
    await list.waitForURL(/page=cover&as=record&from=list$/)
    await list.getByRole('link', { name: 'Back to mockups' }).or(list.getByRole('button', { name: 'Back to mockups' })).click()
    await list.getByRole('heading', { name: 'Mockups' }).waitFor()
    await choose(() => list.getByRole('button', { name: 'Import a file' }).click(), { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('nothing') })
    await list.getByText('this file does not open').waitFor()
    await list.context().close()
    console.log('ok the menu leads to the mockups, and a cover and a back come from files')

  }
  // Every view and every choice of the other kinds is a picture of its own.
  for (const kind of MOCKUPS.filter(({ id }) => id !== 'record') as readonly MockupKind[]) {
    if (!mine(45)) continue
    const other = await open(`#/mockup?page=cover&as=${kind.id}`)
    const words = MESSAGES.en as Record<string, string>
    let was = await drawn(other)
    await typeOnRoles(other, kind.id)
    await cornersShareCentre(other, kind.id)
    const press = async (role: 'radio' | 'button', key: string) => {
      const next = await drawn(other, () => other.getByRole(role, { name: words[`mockup.${kind.id}.${key}`], exact: true }).click())
      assert.ok(change(was, next) > 0.8, `${kind.id} ${key} does not change the picture (${change(was, next).toFixed(2)})`)
      if (process.env.SHOW_CHANGE) console.log(kind.id, key, change(was, next).toFixed(2))
      was = next
    }
    for (const view of Object.keys(kind.views)) if (view !== kind.start.view) await press('radio', `view.${view}`)
    await press('radio', `view.${kind.start.view}`)
    // Closer, as a binding is told by its edges.
    was = await drawn(other, async () => {
      await other.locator('.mockup-stage').focus()
      for (let step = 0; step < 3; step += 1) await other.keyboard.press('+')
    })
    for (const { id, values, tiles } of kind.choices) if (tiles) for (const value of values) if (value !== kind.start.choices[id]) await press('button', `${id}.${value}`)
    await other.context().close()
    console.log(`ok each view and choice of a ${kind.id} shows`)
  }
  if (mine(25)) {
    // A back of another shape stands whole on one of the cover's, and one that cannot be drawn is forgotten with it.
    const book = await open('#/mockup?page=cover&as=book')
    await drawn(book)
    await book.evaluate(() => {
      const kept = JSON.parse(localStorage.getItem('axis-studio:page:cover')!)
      localStorage.setItem('axis-studio:page:wide', JSON.stringify({ ...kept, name: 'Wide', page: { ...kept.page, canvas: '16:9' } }))
      localStorage.setItem('axis-studio:page:broken', JSON.stringify({ ...kept, name: 'Broken', page: { ...kept.page, wear: { dirt: 0.6, wear: 0.6 } } }))
      localStorage.setItem('axis-studio:mockup:book:cover', JSON.stringify({ sides: { back: 'wide' }, amount: 0.2 }))
    })
    await book.reload()
    await drawn(book)
    const shapes = await book.locator('.mockup-side img').evaluateAll((images: HTMLImageElement[]) => images.map((image) => image.naturalWidth / image.naturalHeight))
    assert.ok(Math.abs(shapes[0] - shapes[2]) < 0.02, `a wide back is squeezed onto the book: ${shapes}`)
    assert.equal(Number(await book.getByRole('slider', { name: 'Thickness' }).inputValue()), 0.2, 'the thickness of a book is forgotten')
    const backMenu = (name: string) => book.locator('.mockup-side').filter({ hasText: 'Back' }).click().then(() => book.getByRole('menuitem', { name }).click())
    // Its dirt never arrives.
    await book.route('**/materials/**', (route) => route.fulfill({ contentType: 'image/webp', body: 'no picture' }))
    await backMenu('Broken')
    const save2 = book.getByRole('button', { name: 'Export PNG' })
    await book.waitForFunction(() => /cannot be drawn|could not be drawn/i.test(document.body.innerText))
    assert.ok(await save2.isDisabled())
    await backMenu('Wide')
    await book.waitForFunction(() => !/cannot be drawn|could not be drawn/i.test(document.body.innerText))
    assert.ok(await save2.isEnabled(), 'a side that could not be drawn keeps the picture from being saved')
    // A page that was a record before there were other kinds opens as one.
    await book.evaluate(() => localStorage.setItem('axis-studio:record:wide', '{"pressing":"smoke"}'))
    await book.goto(`${home}#/mockup?page=wide`)
    await book.getByRole('radio', { name: 'Record', exact: true }).or(book.getByRole('button', { name: 'Record', exact: true })).first().waitFor()
    assert.equal(await book.evaluate(() => localStorage.getItem('axis-studio:mockup-kind:wide')), 'record', 'a page with a record of its own opens as something else')
    await book.context().close()
    // The address records had before there were other kinds.
    const before = await open('#/record?page=cover')
    await before.waitForURL(/#\/mockup\?page=cover&as=record$/)
    await before.context().close()
    console.log('ok a side of another shape, one that cannot be drawn, and the old address of the record')

  }
  if (mine(25)) {
    const phone = await open('#/mockup?page=cover&as=record', { ...devices['iPhone 13'] })
    await drawn(phone)
    await typeOnRoles(phone, 'record on a phone')
    await cornersShareCentre(phone, 'record on a phone')
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page is wider than the phone')
    for (const part of ['.mockup-dock', '.mockup-sides']) assert.ok(await phone.locator(part).evaluate((element) => element.scrollWidth <= element.clientWidth), `${part} is cut off on a phone`)
    await phone.goto(`${home}#/mockup`)
    await phone.getByRole('button', { name: 'Import a file' }).waitFor()
    await typeOnRoles(phone, 'mockups on a phone')
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the mockups are wider than the phone')
    await phone.context().close()
    console.log('ok a phone')

    // A page that was only opened is not kept yet.
    const sample = await open('#/layout?sample=lamp')
    await sample.getByRole('button', { name: /^Export/ }).first().click()
    await sample.getByRole('button', { name: 'Show as a mockup' }).click()
    await sample.locator('.mockup-stage').waitFor()
    await sample.context().close()
    console.log('ok a page that was only opened is shown too')

    const gone = await open('#/mockup?page=nothing')
    await gone.getByRole('link', { name: 'See my pages' }).or(gone.getByRole('button', { name: 'See my pages' })).click()
    await gone.waitForURL(/#\/(?!mockup)/)
    // As text: a function would come with helpers of the bundler that the page does not have.
    await gone.addInitScript("const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, options) { return kind === 'webgl2' ? null : get.call(this, kind, options) }")
    await gone.goto(`${home}#/mockup?page=cover&as=record`)
    await gone.reload()
    await gone.getByText('This browser cannot draw mockups').waitFor()
    console.log('ok a page that is not here and a browser without WebGL each say so')
  }

  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}

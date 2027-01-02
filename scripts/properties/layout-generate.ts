import { kindsOf, titleLines } from '../../src/layout-editor/denseWords'
import { ownName } from '../../src/layout-editor/pageStore'
import { areaAt, clearAreas } from '../../src/layout-editor/clear'
import { DENSE_FACES } from '../../src/layout-editor/dense'
import { regrid } from '../../src/layout-editor/regrid'
import { splitCopy } from '../../src/tools/layout/splitCopy'
import { typeText } from '../../src/tools/layout/type/text'
import { patchElement, removeElement } from '../../src/layout-editor/document'
import { BODY_GAP, GENERATE_FACES, generateFaces, generateLayout, pixelOccupancy, readLayoutFrom, type Pixels } from '../../src/layout-editor/generate'
import { generateSeries } from '../../src/layout-editor/series'
import { composePage, inkBounds, type Layer, type Picture } from '../../src/page/render'
import { resolvePage } from '../../src/page/resolve'
import type { AxisPage, ResolvedPage } from '../../src/page/types'
import { tools } from '../../src/tools'
import { loadFaces } from '../../src/tools/layout/face'
import { BEHIND_CHARS, HIDDEN_MAX, OCCLUSION } from '../../src/tools/layout/type/cut'
import { abs } from '../../src/tools/layout/type/common'
import { charInk, maskOf } from '../../src/tools/layout/type/setter'
import { HIDDEN_MOST, readsBehind } from '../../src/tools/layout/type/woven'
import { AROUND } from '../../src/tools/layout/type/picture'
import { loadPhrases } from '../../src/tools/layout/phrases'
import { RATIO_SIZES } from '../../src/tools/ratios'
import { readToolAsset } from '../toolAssets'
import { assert, fc, holds, reached, type Property } from './harness'

/*
 * "Generate" in the layout editor, over generated words, pictures and locks. The picture is a synthetic one: a
 * box of ink with a stem, so its place on the page is known to the pixel.
 */

const GROUND = '#ffffff'
const TITLES = ['一盏灯\n的重量', '夜读', '睡不着的城市', '城市里的无名灯火', 'The Weight\nof a Lamp', 'Echo']
const BODY = '灯不只照亮房间，也决定房间从哪里开始变暗。这次展出十二盏灯，每一盏都由字组成。'

/** Short lines, which the arrangements with the type round the picture set in their own blocks. */
const LINES = ['十二盏灯', '每晚六点亮', '不收门票']

const share = fc.double({ min: 0, max: 1, noNaN: true })
const input = fc.record({
  title: fc.constantFrom(...TITLES),
  subtitle: fc.constantFrom('', 'Lights of the City', '十二盏灯'),
  meta: fc.constantFrom('', '上海 · 2026.12.24', '灯具展 · 2026.12.24 · 南岸旧仓库', '灯具展 · 南岸旧仓库 · 周一闭馆 · 免费 · 需预约 · 2026.12.24 · 三号厅 · 二层'),
  body: fc.constantFrom('', BODY, LINES.join('\n')),
  canvas: fc.constantFrom('4:5' as const, '3:4' as const, '1:1' as const, '9:16' as const),
  margin: fc.constantFrom(64, 96, 128),
  /** The picture's ink: left, top, width and height as shares. */
  ink: fc.tuple(share, share, share, share),
  picture: fc.boolean(),
  lock: fc.constantFrom('none', 'picture', 'note'),
  pick: fc.integer({ min: 1, max: 30 }),
})

/** Found by this property: a sentence of running text stood as one long line in a block of short ones, 16 px under the small text. */
const SENTENCE = { title: TITLES[0], subtitle: 'Lights of the City', meta: '灯具展 · 2026.12.24 · 南岸旧仓库', body: BODY, canvas: '4:5' as const, margin: 64, ink: [0, 0, 0, 0] as [number, number, number, number], picture: true, lock: 'none', pick: 7 }

const SERIES_TEXTS = [
  ['末班船', 'Last Boat Out', '露天放映 · 5.14 · 七号码头'],
  ['落地之前', 'Before Landing', '现代舞 · 9.10 · 南站旧候车厅'],
  ['活水', 'Running Water', '水墨动画展 · 4.3 · 河下街'],
  ['五座山一个人', 'Five Hills, One Walker', '徒步摄影展 · 10.01 · 半山邮局'],
  ['今天没有人来', 'Nobody Came Today', '短篇小说朗读 · 12.22 · 书报亭'],
]
const seriesInput = fc.record({
  texts: fc.shuffledSubarray(SERIES_TEXTS, { minLength: 2, maxLength: 4 }),
  canvas: fc.constantFrom('4:5' as const, '3:4' as const, '1:1' as const, '9:16' as const),
  margin: fc.constantFrom(64, 96, 128),
  ink: fc.array(fc.tuple(share, share, share, share), { minLength: 4, maxLength: 4 }),
  picture: fc.boolean(),
})

/** One series of type and one with pictures in every run: a dozen random ones can miss either, and with it its arrangements. */
const SERIES = [false, true].map((picture) => ({ texts: SERIES_TEXTS.slice(0, 2), canvas: '4:5' as const, margin: 96, ink: Array(4).fill([0.5, 0.5, 0, 1]) as [number, number, number, number][], picture }))

/** Rows of each kind the chart tells apart: amounts, times, and words alone. */
const ROWS = {
  amounts: 'Ines  12 min\nTobias  19 min\n* Heron  97 min\nLeo  8 min\nJudge  3 min',
  times: '揉面  22:00-22:40  手要凉\n第一次发  22:40-0:10  可以聊天\n* 包黄油  0:10-2:00  最难的一步\n进炉  5:20-6:30  天亮就能吃',
  words: 'Bench  Patient  Trouble\n1  Tin walker  Lost its key\n2  Drum bear  Only drums left\n* 3  Old No. 7  Says it is fine\n4  Blue train  Afraid of tunnels',
}
const NOTES = ['The rules\nOne foot down, the other wherever you like. Wobbling is allowed.', '要带什么\n一条围裙，和一个可以明天再回的消息。', 'Bring\nDry socks, a flask, and somebody patient to hold the watch.']
const denseInput = fc.record({
  title: fc.constantFrom('Stand\nStill', '慢慢\n发开', 'Tired\nRobots', 'Slow Lane', '150 SUMMERS', 'ChatGPT时代', '2026 新年', 'MOON 夜读'),
  subtitle: fc.constantFrom('A repair night for toys', '一只可颂要花一整夜', 'Everything made from one fallen oak'),
  meta: fc.constantFrom('7 March · Sunday, from 06:30 · Mill weir', '1 月 17 日 · 周日 22:00 到天亮 · 旧锅炉房 · 每人 38 元'),
  notes: fc.shuffledSubarray(NOTES, { minLength: 1 }),
  rows: fc.constantFrom(...(Object.keys(ROWS) as (keyof typeof ROWS)[])),
  canvas: fc.constantFrom('4:5' as const, '3:4' as const, '9:16' as const),
  margin: fc.constantFrom(64, 96),
  ink: fc.tuple(share, share, share, share),
  picture: fc.boolean(),
  pieces: fc.integer({ min: 0, max: 2 }),
  /** Where the rows come from: a Data Chart on the page, the layout's own words, or nowhere. */
  from: fc.constantFrom('chart' as const, 'typed' as const, 'none' as const),
  pick: fc.integer({ min: 1, max: 24 }),
})

function picture([x, y, w, h]: [number, number, number, number]): { picture: Picture; pixels: Pixels } {
  const [width, height] = [400, 500]
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  const [iw, ih] = [60 + Math.round(w * 300), 80 + Math.round(h * 380)]
  const [left, top] = [Math.round(x * (width - iw)), Math.round(y * (height - ih))]
  for (let r = top; r < top + ih; r += 1) {
    // The lower half is a stem, a third as wide.
    const inset = r > top + ih / 2 ? Math.round(iw / 3) : 0
    for (let c = left + inset; c < left + iw - inset; c += 1) data.set([20, 20, 20, 255], (r * width + c) * 4)
  }
  return { picture: { svg: '', width, height, background: GROUND, ink: inkBounds(data, width, height, GROUND)! }, pixels: { data, width, height, background: GROUND } }
}

/** A picture with ink over the whole page: columns of a light and a dark tone, or where they are 0 wide the light tone down to a share of its height. */
function scene(columns: number, light: number, dark: number, down = 1): { picture: Picture; pixels: Pixels } {
  const [width, height] = [400, 500]
  const data = new Uint8ClampedArray(width * height * 4).fill(255)
  for (let at = 0; at < width * height; at += 1) data.fill((columns ? Math.floor((at % width) / columns) % 2 : at >= down * width * height) ? dark : light, at * 4, at * 4 + 3)
  return { picture: { svg: '', width, height, background: '#ff0000', ink: inkBounds(data, width, height, '#ff0000')! }, pixels: { data, width, height, background: '#ff0000' } }
}

const read = (page: AxisPage): ResolvedPage => {
  const result = resolvePage(page, tools)
  assert('elements' in result && !result.issues.length, `the page has issues: ${JSON.stringify(result.issues)}`)
  return result as ResolvedPage
}
const apart = (a: Layer['box'], b: Layer['box'], gap: number) => a.x >= b.x + b.w + gap || b.x >= a.x + a.w + gap || a.y >= b.y + b.h + gap || b.y >= a.y + a.h + gap

/** The share of a title's ink that a box over it hides, and that of the character it hides most of. A title's frame is the box of its ink. */
function hiddenBy(cover: Layer['box'], titles: ResolvedPage['elements']): { all: number; most: number } {
  const cell = 8
  let [ink, hidden, most] = [0, 0, 0]
  for (const element of titles) {
    assert(element.kind === 'text' && element.frame && 'x' in element.frame && !element.text.text.includes('\n'), 'a title behind the picture is not one line in a frame')
    const run = { role: 'title' as const, text: element.text.text, face: element.text.face, size: element.text.size, x: 0, y: 0 }
    const { l, t, r, b } = abs(run)
    const { cols, data } = maskOf([{ ...run, x: -l, y: -t }], r - l, b - t, cell)
    const chars = [...run.text].map((_, k) => charInk(run, k))
    const counts = chars.map(() => [0, 0])
    for (const [i, on] of data.entries()) {
      if (!on) continue
      const [x, y] = [((i % cols) + 0.5) * cell, (Math.floor(i / cols) + 0.5) * cell]
      const count = counts[Math.max(0, chars.findIndex((char) => x + l < char.r))]
      count[0] += 1
      const [px, py] = [element.frame.x + x, element.frame.y + y]
      if (px > cover.x && px < cover.x + cover.w && py > cover.y && py < cover.y + cover.h) count[1] += 1
    }
    for (const [n, hit] of counts) {
      ink += n
      hidden += hit
      most = Math.max(most, hit / Math.max(1, n))
    }
  }
  return { all: hidden / Math.max(1, ink), most }
}

export const properties: Property[] = [
  {
    name: 'dense words: rows are bars only when they count one thing, and a short Chinese title never leaves one character to a line',
    fix: 'three days, one week and one month were drawn as bars of 3, 1 and 1, the hours a show starts at as amounts, and a title broke after its first character',
    async check() {
      await loadPhrases(readToolAsset)
      const unit = fc.constantFrom('km', 'days', 'week', 'months', 'kg', '小时', '岁')
      holds(fc.record({ units: fc.array(unit, { minLength: 2, maxLength: 6 }), numbers: fc.array(fc.integer({ min: 2, max: 60 }), { minLength: 6, maxLength: 6 }) }), 60, ({ units, numbers }) => {
        const bars = kindsOf(units.map((one, i) => `Row ${'abcdef'[i]}  ${numbers[i]} ${one}`).join('\n')).includes('bars')
        assert(bars === (new Set(units).size === 1), `${units}: ${bars ? 'bars' : 'no bars'}`)
      })
      assert(kindsOf('Chair  1 week\nRadio  2 weeks').includes('bars'), 'one week and two weeks are one unit')
      assert(!kindsOf('Fri 4  19:00\nSat 12  20:00').includes('bars'), 'hours of the day are no amounts')
      const word = fc.constantFrom('夜跑', '到', '海', '没', '寄出', '的', '信', '水面', '以下', '花期', '记得', '最后', '一跳')
      holds(fc.record({ words: fc.array(word, { minLength: 1, maxLength: 4 }), most: fc.integer({ min: 1, max: 3 }) }), 100, ({ words, most }) => {
        const title = words.join('')
        const lines = titleLines(title, most)
        assert(lines.join('') === title && lines.length <= most, `${title} is set as ${lines}`)
        if (title.length > 1 && title.length <= 6) assert(lines.every((line) => line.length > 1), `${title} leaves one character alone: ${lines}`)
      })
    },
  },
  {
    name: 'layout generate: every arrangement is a page that opens clean, with its type whole and inside the margins, clear of what stays, the locked elements untouched, and the same again when asked again',
    fix: 'no past bug: written with "generate" in the layout editor',
    async check() {
      await Promise.all([loadFaces(GENERATE_FACES, readToolAsset, TITLES.join('')), loadPhrases(readToolAsset)])
      let made = 0
      holds(input, 24, ({ title, subtitle, meta, body, canvas, margin, ink, picture: with_, lock, pick }) => {
        const drawn = picture(ink)
        const pictures = with_ ? { art: drawn.picture } : {}
        const start: AxisPage = {
          format: 'axis/2',
          canvas,
          grid: { margin },
          elements: [
            ...(with_ ? [{ id: 'art', tool: 'contour', frame: { columns: [2, 8], rows: [3, 9] } } as const] : []),
            { id: 'words', text: title, size: 300 },
            ...(lock === 'note' ? [{ id: 'note', text: 'Axis', size: 60, frame: { columns: [1, 3], rows: [1, 1] } } as const] : []),
          ],
          ...(lock === 'none' || (lock === 'picture' && !with_) ? {} : { overrides: { [lock === 'note' ? 'note' : 'art']: { locked: true } } }),
        }
        const own = readLayoutFrom(read(start), composePage(read(start), pictures).layers)
        assert(own.title === title && own.picture === (with_ ? 'art' : undefined), `the page was read as ${JSON.stringify(own)}`)
        const source: AxisPage = { ...start, layout: { ...own, subtitle, meta, body } }
        const run = (from: AxisPage, at: number) => generateLayout(from, read(from), composePage(read(from), pictures).layers, at, with_ ? drawn.pixels : undefined)
        const got = run(source, pick)
        if ('refused' in got) {
          assert(got.refused === 'room', `refused: ${got.refused}`)
          return
        }
        made += 1
        assert(got.pick >= 1 && got.pick <= got.count, `pick ${got.pick} of ${got.count}`)
        const page = read(got.page)
        const { layers, notices } = composePage(page, pictures)
        assert(!notices.length, `the type does not fit its frames: ${JSON.stringify(notices)}`)
        const words = layers.filter(({ id }) => page.layout?.made?.[id])
        // Every word is on the page, spaces of a Latin title and all.
        const said = page.elements.flatMap((element) => (element.kind === 'text' ? [element.text.text] : []))
        for (const line of [...meta.split(' · '), ...body.split('\n')].filter(Boolean)) assert(said.some((text) => text.includes(line)), `${line} is lost`)
        if (/^[A-Z]/.test(title)) for (const word of title.split(/\s/)) assert(said.some((text) => text.toLowerCase().split(/\s/).includes(word.toLowerCase())), `${word} is not a word of its own`)
        const area = page.grid.area
        for (const { id, box } of words) {
          // A descender may hang under the last line.
          assert(box.x >= area.x - 6 && box.x + box.w <= area.x + area.w + 6 && box.y >= area.y - 6 && box.y + box.h <= area.y + area.h + 40, `${id} leaves the margins: ${JSON.stringify({ box, area })}`)
        }
        const set = (part: string) => words.filter(({ id }) => page.layout!.made![id] === part)
        assert(set('title').length > 0 && (!subtitle || set(subtitle === '十二盏灯' ? 'meta' : 'subtitle').length > 0) && (!meta || set('meta').length > 0) && (set('body').length === (body ? 1 : 0) || (body === LINES.join('\n') && set('body').length === LINES.length)), `words are missing: ${JSON.stringify(page.layout)}`)
        // In the blocks round a picture its lines stand as close as small text does.
        const keeps = set('body').length > 1 ? 6 : BODY_GAP - 16
        for (const copy of set('body')) for (const other of words) assert(other === copy || apart(copy.box, other.box, keeps), `the running text stands on ${other.id}`)
        for (const id of Object.keys(start.overrides ?? {})) {
          assert(JSON.stringify(got.page.elements.find((element) => element.id === id)) === JSON.stringify(start.elements.find((element) => element.id === id)), `${id} is locked and changed`)
        }
        const note = layers.find(({ id }) => id === 'note')
        if (note) for (const other of layers) assert(other === note || (other.id === 'art' && other.kind === 'graphic') || apart(note.box, other.box, 60), `${other.id} stands on the locked note`)
        const still = layers.find(({ id }) => id === 'art')
        if (lock === 'picture' && still?.kind === 'graphic') {
          const { fine } = pixelOccupancy(drawn.pixels)
          for (const { id, box } of words) {
            const at = [box.x - still.x, box.y - still.y, box.x + box.w - still.x, box.y + box.h - still.y].map((value) => value / still.scale) as [number, number, number, number]
            assert(!fine!(...at), `${id} stands on the locked picture`)
          }
        }
        // One line of a part locked, the others are still there.
        const [line, ...others] = Object.entries(got.page.layout!.made!).filter(([, part]) => part === 'body').map(([id]) => id)
        if (others.length) {
          const next = run({ ...got.page, overrides: { ...got.page.overrides, [line]: { locked: true } } }, got.pick)
          if ('page' in next) for (const id of others) assert(next.page.elements.some((element) => element.id === id), `${id} went when ${line} was locked`)
        }
        const again = run(got.page, got.pick)
        assert('page' in again && JSON.stringify(again.page) === JSON.stringify(got.page), 'asked again, the same arrangement differs')
        // How the title is printed stays with it from one arrangement to the next.
        const isTitle = (from: AxisPage, id: string) => from.layout!.made![id] === 'title'
        const inked = run({ ...got.page, elements: got.page.elements.map((element) => (isTitle(got.page, element.id) ? { ...element, finish: { kind: 'foil' as const }, overprint: true } : element)) }, (got.pick % got.count) + 1)
        assert('page' in inked && inked.page.elements.filter(({ id }) => isTitle(inked.page, id)).every((element) => element.finish?.kind === 'foil' && element.overprint), 'the title lost its finish or its overprint')
      }, { examples: [SENTENCE] })
      assert(made > 0, 'no page was arranged')
    },
  },
  {
    name: 'layout generate: over a picture that covers the page the words read where they stand, or the picture is framed and they stand clear of it, but for a short title it hides a small part of',
    fix: 'a page made from a tool has its picture over the whole page, and the words were laid across the middle of it whatever was there',
    async check() {
      await Promise.all([loadFaces(GENERATE_FACES, readToolAsset, TITLES.join('')), loadPhrases(readToolAsset)])
      const seen = { over: 0, beside: 0, behind: 0 }
      const covered = fc.record({
        title: fc.constantFrom(...TITLES),
        body: fc.constantFrom('', BODY.slice(0, 40)),
        canvas: fc.constantFrom('4:5' as const, '3:4' as const, '1:1' as const, '16:9' as const),
        columns: fc.constantFrom(0, 12, 40),
        light: fc.integer({ min: 215, max: 250 }),
        dark: fc.integer({ min: 0, max: 60 }),
        down: fc.constantFrom(1, 0.5),
        locked: fc.boolean(),
        pick: fc.integer({ min: 1, max: 12 }),
      })
      const plain = { title: TITLES[4], body: BODY.slice(0, 40), canvas: '4:5' as const, columns: 0, light: 240, dark: 0, down: 1, locked: false, pick: 1 }
      holds(covered, 14, ({ title, body, canvas, columns, light, dark, down, locked, pick }) => {
        const drawn = scene(columns, light, dark, down)
        const pictures = { art: drawn.picture }
        const start: AxisPage = { format: 'axis/2', canvas, elements: [{ id: 'art', tool: 'contour' }, { id: 'words', text: title, size: 300 }], ...(locked ? { overrides: { art: { locked: true } } } : {}) }
        const layout = { ...readLayoutFrom(read(start), composePage(read(start), pictures).layers), subtitle: 'Lights of the City', meta: '上海 · 2026.12.24', body }
        assert(layout.picture === 'art', 'the picture over the page is not the one of the layout')
        const source = { ...start, layout }
        const got = generateLayout(source, read(source), composePage(read(source), pictures).layers, pick, drawn.pixels)
        if ('refused' in got) {
          assert(got.refused === 'unread' && (locked || canvas === '16:9'), `refused: ${got.refused}`)
          assert(columns > 0 || down < 1, 'refused over a picture of one light tone')
          return
        }
        const page = read(got.page)
        const { layers } = composePage(page, pictures)
        const art = layers.find(({ id }) => id === 'art')
        const words = layers.filter(({ id }) => page.layout?.made?.[id])
        assert(art?.kind === 'graphic' && words.length > 0, 'the picture or the words are gone')
        const framed = !!got.page.elements.find(({ id }) => id === 'art')?.frame
        seen[framed ? 'beside' : 'over'] += 1
        assert(!(framed && locked), 'a locked picture was moved')
        // Columns of light and dark leave no line of type a ground to read on.
        assert(framed || !columns, 'words stand on light and dark at once')
        assert(!framed || columns > 0 || down < 1, 'words that read over the picture were taken off it')
        // 字在图后: the one arrangement where type and picture meet, a short title under the picture that still reads.
        const under = framed ? words.filter(({ id, box }) => page.layout!.made![id] === 'title' && !apart(box, art.box, 0)) : []
        if (under.length) {
          seen.behind += 1
          const titles = page.elements.filter(({ id }) => page.layout!.made![id] === 'title')
          assert(under.every((layer) => layers.indexOf(layer) < layers.indexOf(art)), 'the title stands on the picture')
          assert([...title.replace(/\s/g, '')].length <= BEHIND_CHARS, `${title} is too long to stand behind the picture`)
          const { all, most } = hiddenBy(art.box, titles)
          assert(all >= OCCLUSION[0] - 0.04 && all <= OCCLUSION[1] + 0.04 && most <= HIDDEN_MAX + 0.04, `the picture hides ${all.toFixed(2)} of the title and ${most.toFixed(2)} of a character`)
        }
        for (const { id, box } of words) {
          if (under.some((layer) => layer.id === id)) continue
          if (framed) assert(apart(box, art.box, 0), `${id} stands on the picture`)
          // The picture covers the page from its middle: this is where its light part ends, with room for a descender.
          else assert(down === 1 || box.y + box.h <= art.box.y + art.box.h * down + 40, `${id} stands on the dark half`)
        }
      }, { examples: [plain, { ...plain, columns: 12 }, { ...plain, down: 0.5 }, { ...plain, columns: 12, locked: true }, { ...plain, title: '夜读', body: '', columns: 12, light: 215, pick: 3 }] })
      assert(seen.over > 0 && seen.beside > 0 && seen.behind > 0, `not every kind was met: ${JSON.stringify(seen)}`)
    },
  },
  {
    name: 'layout generate: a page with rows keeps every word, its type whole, inside the page and clear of the rows and of other type, every picture on it, and is the same again when asked again',
    fix: 'while it was written: the third note was left out without a word where the room was short, and a title set down the side broke in two',
    async check() {
      const chartPage = { format: 'axis/2', elements: [{ id: 'rows', tool: 'data-chart' }] } as AxisPage
      await Promise.all([loadFaces(generateFaces(chartPage), readToolAsset, '慢慢发开'), loadPhrases(readToolAsset)])
      let dense = 0
      const flat = (text: string) => text.replace(/\s/g, '').toLowerCase()
      holds(denseInput, 10, ({ title, subtitle, meta, notes, rows, canvas, margin, ink, picture: with_, pieces, from, pick }) => {
        const drawn = picture(ink)
        const small = Array.from({ length: pieces }, (_, i) => `piece-${i}`)
        const ids = [...(with_ ? ['art'] : []), ...small]
        const pictures = Object.fromEntries([...ids, 'rows'].map((id) => [id, drawn.picture]))
        const source: AxisPage = {
          format: 'axis/2',
          canvas,
          grid: { margin },
          elements: [
            ...ids.map((id) => ({ id, tool: 'contour', frame: { columns: [2, 8], rows: [3, 9] } }) as const),
            ...(from === 'chart' ? [{ id: 'rows', tool: 'data-chart', inputs: { rows: ROWS[rows] }, frame: { columns: [1, 12], rows: [8, 12] } } as const] : []),
          ],
          layout: { title, subtitle, meta, body: notes.join('\n\n'), ...(with_ ? { picture: 'art' } : {}), ...(from === 'chart' ? {} : { style: 'dense' as const }), ...(from === 'typed' ? { rows: ROWS[rows] } : {}) },
        }
        const run = (at: AxisPage) => generateLayout(at, read(at), composePage(read(at), pictures).layers, pick, with_ ? drawn.pixels : undefined)
        const got = run(source)
        if ('refused' in got) {
          assert(got.refused === (from === 'chart' ? 'room' : 'dense'), `refused: ${got.refused}`)
          return
        }
        const page = read(got.page)
        const { layers, notices } = composePage(page, pictures)
        assert(!notices.length, `the type does not fit its frames: ${JSON.stringify(notices)}`)
        for (const id of [...ids, ...(from === 'none' ? [] : ['rows'])]) assert(layers.some((layer) => layer.id === id), `${id} is gone`)
        const said = flat(page.elements.flatMap((element) => (element.kind === 'text' ? [element.text.text] : [])).join(''))
        for (const words of [...(title.match(/[A-Za-z0-9]+|[^\sA-Za-z0-9]/g) ?? []), subtitle, ...meta.split(' · '), ...notes.flatMap((note) => note.split('\n'))]) assert(said.includes(flat(words)), `${words} is lost`)
        for (const word of title.match(/[A-Za-z0-9]+/g) ?? []) assert(page.elements.some((element) => element.kind === 'text' && element.text.text.toLowerCase().includes(word.toLowerCase())), `${word} is broken in two`)
        // Without room for a dense poster the page is arranged as one without rows is.
        const chart = got.page.elements.find(({ id }) => id === 'rows')
        if (from !== 'none' && (!chart || !('parameters' in chart) || !chart.parameters?.['chart.kind'])) return
        dense += 1
        const type = layers.filter(({ id }) => !['shape', 'rows'].includes(page.layout?.made?.[id] ?? 'shape'))
        const { width, height } = RATIO_SIZES[canvas]
        for (const one of type) {
          assert(one.box.x >= 0 && one.box.y >= 0 && one.box.x + one.box.w <= width && one.box.y + one.box.h <= height, `${one.id} leaves the page: ${JSON.stringify(one.box)}`)
          for (const other of type) assert(one === other || apart(one.box, other.box, 0), `${one.id} stands on ${other.id}`)
          const frame = page.elements.find(({ id }) => id === 'rows')?.frame
          if (frame && 'x' in frame) assert(apart(one.box, frame, 0), `${one.id} stands on the rows`)
        }
        const again = run(got.page)
        assert('page' in again && JSON.stringify(again.page) === JSON.stringify(got.page), 'asked again, the same arrangement differs')
        // Made plain again, the chart leaves the panel or the photo it was coloured for.
        const plain = run({ ...got.page, layout: { ...got.page.layout, style: 'plain' } })
        const after = 'page' in plain ? plain.page.elements.find(({ id }) => id === 'rows') : undefined
        assert(!after || !('parameters' in after) || !['mono', 'reversed'].includes(String(after.parameters?.['chart.fill'])), 'the chart keeps the colour of a panel that is gone')
        // Its rows taken away, the page is one without rows.
        const bare = run({ ...got.page, elements: got.page.elements.map((element) => (element.id === 'rows' && 'tool' in element ? { ...element, inputs: { rows: '' } } : element)) })
        assert('page' in bare || bare.refused !== 'dense' || from === 'none', 'without its rows the page is refused')
      })
      assert(dense > 0, 'no dense page was arranged')
    },
  },
  {
    name: 'layout generate: woven, the picture hides a small part of the title and nothing that makes it another character, the characters in front come after it, and all else is as in any arrangement',
    fix: 'while it was written: a white subject on a white page was read as holes, so the title was hidden behind it; 关 without its top read as 天; a letter lost its whole top; glass took the characters behind the picture to the front; AI时代 ran off the page, GO ON stood as four letters, a page was called by the order its pieces are drawn in, and a changed piece changed the first one like it; found by the nightly run: a mark stood behind the picture alone and went to the front with its character, so the whole title was in front, and a picture that only grazed a letter counted as standing before it',
    async check() {
      const woven = { format: 'axis/2', elements: [], layout: { style: 'woven' } } as unknown as AxisPage
      await Promise.all([loadFaces(generateFaces(woven), readToolAsset, `${TITLES.join('')}关天大太`), loadPhrases(readToolAsset)])
      const one = (text: string) => ({ role: 'title' as const, text, face: 'hanSans' as const, size: 400, x: 0, y: 0 })
      const across = (text: string, from: number, to: number) => readsBehind(one(text), (_, y) => y > from * 400 && y < to * 400).reads
      assert(!across('关', -1, -0.62), '关 reads without its top')
      assert(!across('太', -0.2, 0.2), '太 reads without its dot')
      assert(across('关', -0.02, 0) && across('H', -0.3, -0.2), 'a sliver, or a band across two stems, stops a character')
      assert(!readsBehind(one('O'), (x, y) => x > 180 && y > -230 && y < -60).reads, 'an O open at its side reads')
      let [made, lifted] = [0, 0]
      const wovenInput = fc.record({
        title: fc.constantFrom('夜读', '门没关', 'Echo', 'HOLD ON', 'GO ON', 'AI时代', '天天向上', '「夜」·读', '睡不着的城市'),
        subtitle: fc.constantFrom('', 'Lights of the City'),
        meta: fc.constantFrom('', '灯具展 · 周六 6:30 · 南岸旧仓库'),
        canvas: fc.constantFrom('4:5' as const, '3:4' as const, '1:1' as const, '9:16' as const, '16:9' as const),
        margin: fc.constantFrom(64, 96),
        ink: fc.tuple(share, share, share, share),
        /** The subject's own grey: the last is as pale as the ground. */
        grey: fc.constantFrom(20, 150, 250),
        pick: fc.integer({ min: 1, max: 24 }),
      })
      holds(wovenInput, 18, ({ title, subtitle, meta, canvas, margin, ink, grey, pick }) => {
        const drawn = picture(ink)
        const { width, height } = drawn.pixels
        const cover = new Uint8ClampedArray(width * height * 4)
        const data = Uint8ClampedArray.from(drawn.pixels.data)
        for (let at = 0; at < data.length; at += 4) if (data[at] < 200) {
          data.fill(grey, at, at + 3)
          cover[at + 3] = 255
        }
        const pixels: Pixels = { ...drawn.pixels, data, cover }
        const pictures = { art: drawn.picture }
        const source: AxisPage = { format: 'axis/2', canvas, palette: 'atom63-light', grid: { margin }, elements: [{ id: 'art', tool: 'contour', frame: { columns: [2, 8], rows: [2, 6] } }, { id: 'words', text: title, size: 300 }], layout: { title, subtitle, meta, picture: 'art', style: 'woven', made: { words: 'title' } } }
        const run = (from: AxisPage, at: number) => generateLayout(from, read(from), composePage(read(from), pictures).layers, at, pixels)
        const got = run(source, pick)
        if ('refused' in got) {
          assert(got.refused === 'woven', `refused: ${got.refused}`)
          return
        }
        made += 1
        const page = read(got.page)
        const { layers, notices } = composePage(page, pictures)
        assert(!notices.length, `the type does not fit its frames: ${JSON.stringify(notices)}`)
        const art = layers.findIndex(({ id }) => id === 'art')
        const still = layers[art]
        assert(still.kind === 'graphic', 'the picture is gone')
        const { area } = page.grid
        const { fine } = pixelOccupancy(pixels)
        const said = page.elements.flatMap((element) => (element.kind === 'text' ? [element.text.text] : []))
        for (const part of [subtitle, ...meta.split(' · ')].filter(Boolean)) assert(said.some((text) => text.includes(part)), `${part} is lost`)
        const titles = layers.filter(({ id }) => page.layout!.made![id] === 'title')
        const letters = (text: string) => [...text.replace(/\s/g, '')].sort().join('')
        assert(letters(titles.map(({ id }) => page.elements.flatMap((element) => (element.id === id && element.kind === 'text' ? [element.text.text] : [])).join('')).join('')) === letters(title), 'the title lost a character')
        assert(titles.some(({ id }) => layers.findIndex((layer) => layer.id === id) < art), 'the whole title stands in front of the picture')
        // What a page is called and what it says read in the title's own order, whatever stands in front.
        assert(letters(ownName(got.page, () => undefined) ?? '') === letters(title) && (ownName(got.page, () => undefined) ?? '').replace(/\s/g, '') === title.replace(/\s/g, ''), `the page is called ${ownName(got.page, () => undefined)}`)
        // Its letters may stand by turns in front and behind, but in the lines of its two words.
        const tops = titles.map(({ box }) => box.y).sort((a, b) => a - b)
        if (title === 'GO ON') assert(tops.filter((y, i) => !i || y > tops[i - 1] + 0.5 * titles[0].box.h).length <= 2, 'two words stand as four letters')
        // A piece changed by hand changes its own words, also where the title says them twice.
        const pieces = Object.entries(got.page.layout!.made!).flatMap(([id, part]) => (part === 'title' ? [got.page.elements.find((element) => element.id === id)!] : []))
        const last = pieces.at(-1)!
        assert('text' in last, 'a piece of the title is no text')
        const changed = patchElement(got.page, last.id, { text: 'Q' }).layout!.title!
        assert(changed.replace(/\s/g, '') === `${title.replace(/\s/g, '').slice(0, -last.text.replace(/\s/g, '').length)}Q`, `the last piece ${last.text} of ${title} changed it to ${changed}`)
        const glazed = run({ ...got.page, layout: { ...got.page.layout, look: 'glass' } }, pick)
        if ('page' in glazed) {
          const [picture, pane] = [glazed.page.elements.findIndex(({ id }) => id === 'art'), glazed.page.elements.findIndex(({ id }) => glazed.page.layout!.made![id] === 'look')]
          assert(pane > picture && glazed.page.elements.findIndex(({ id }) => glazed.page.layout!.made![id] === 'title') < picture, 'the glass took the title from behind the picture')
        }
        let met = 0
        for (const [at, { id, box }] of layers.entries()) {
          if (at === art) continue
          assert(box.x >= area.x - 6 && box.x + box.w <= area.x + area.w + 6 && box.y >= area.y - 6 && box.y + box.h <= area.y + area.h + 40, `${id} leaves the margins: ${JSON.stringify([said, box, area])}`)
          const edges = [box.x - still.x, box.y - still.y, box.x + box.w - still.x, box.y + box.h - still.y].map((value) => value / still.scale) as [number, number, number, number]
          const under = fine!(...edges)
          if (page.layout!.made![id] !== 'title') assert(!under, `${id} stands on the picture`)
          else {
            met += under
            if (at > art) lifted += 1
          }
        }
        assert(met > 0, 'the title and the picture do not meet')
        const again = run(got.page, got.pick)
        assert('page' in again && JSON.stringify(again.page) === JSON.stringify(got.page), 'asked again, the same arrangement differs')
        // Back to a plain page, no character is left in front of the picture for nothing.
        const plain = run({ ...got.page, layout: { ...got.page.layout, style: 'plain', pick: undefined } }, 1)
        assert(!('page' in plain) || plain.page.elements.filter(({ id }) => plain.page.layout!.made![id] === 'title').length > 0, 'the title is gone')
      }, { examples: [20, 150, 250].map((grey) => ({ title: '门没关', subtitle: 'Lights of the City', meta: '', canvas: '4:5' as const, margin: 96, ink: [0.5, 0.5, 0, 1] as [number, number, number, number], grey, pick: 1 })).concat([['AI时代', 6], ['GO ON', 8], ['天天向上', 1], ['天天向上', 3], ['「夜」·读', 1]].map(([title, pick]) => ({ title: String(title), subtitle: '', meta: '', canvas: '4:5' as const, margin: 96, ink: [0.5, 0.5, 0.2, 0.6] as [number, number, number, number], grey: 150, pick: Number(pick) })), { title: '「夜」·读', subtitle: '', meta: '', canvas: '9:16' as const, margin: 64, ink: [0, 0, 0, 0] as [number, number, number, number], grey: 20, pick: 3 }, ...([['GO ON', '4:5', 64, 1], ['Echo', '3:4', 96, 5], ['Echo', '9:16', 64, 22]] as const).map(([title, canvas, margin, pick]) => ({ title, subtitle: '', meta: '', canvas, margin, ink: [0, 0, 0, 0] as [number, number, number, number], grey: 20, pick }))) })
      assert(made > 2 && HIDDEN_MOST < 0.25, `only ${made} woven pages`)
      assert(lifted > 0, 'no character ever stood in front')
    },
  },
  {
    name: 'layout looks: a look is laid over every arrangement once, small type stays above the glass and clear of the tiles, it is the same again when asked again, and taken off it leaves the page as it was',
    fix: 'while it was written: the ground of the tiles was open, so the picture showed through; tiles lay over a title that stood behind the picture; small type that changes colour over the title was lost under glass; text of the user\'s own lay under it; a hidden picture came back as tiles; a track of the tiles stayed on the glass',
    async check() {
      await Promise.all([loadFaces(GENERATE_FACES, readToolAsset, `${TITLES.join('')}${BODY}`), loadPhrases(readToolAsset)])
      const seen = new Set<string>()
      holds(fc.tuple(input, fc.constantFrom('glass' as const, 'tiles' as const, 'lines' as const)), 24, ([{ title, subtitle, meta, body, canvas, margin, ink, picture: with_, lock, pick }, look]) => {
        const drawn = picture(ink)
        const source: AxisPage = {
          format: 'axis/2',
          canvas,
          grid: { margin },
          elements: [...(lock === 'note' ? [{ id: 'mine', text: '借阅处', size: 28, frame: { x: margin, y: margin, w: 300, h: 60 } }] : []), ...(with_ ? [{ id: 'art', tool: 'contour', frame: { columns: [2, 8] as [number, number], rows: [3, 9] as [number, number] } }] : [])],
          layout: { title, subtitle, meta, body, look, ...(with_ ? { picture: 'art' } : {}) },
        }
        const run = (from: AxisPage) => generateLayout(from, read(from), composePage(read(from), { art: drawn.picture, look: drawn.picture, 'look-2': drawn.picture }).layers, pick, with_ ? drawn.pixels : undefined)
        const got = run(source)
        if ('refused' in got) {
          assert(got.refused === 'room' || (got.refused === 'look' && look !== 'lines' && !(look === 'tiles' && with_)), `${look} is refused: ${got.refused}`)
          return
        }
        seen.add(look)
        const page = read(got.page)
        assert(!page.issues.length, JSON.stringify(page.issues))
        const { elements, layout } = got.page
        const at = elements.findIndex((element) => 'tool' in element && ['ribbed-glass', 'photo-tiles', 'construction'].includes(element.tool))
        const looks = Object.values(layout?.made ?? {}).filter((part) => part === 'look').length
        assert(at >= 0 && looks === (look === 'tiles' ? 2 : 1), `${looks} elements of the look`)
        elements.forEach((element, i) => {
          if ('text' in element && look === 'glass' && layout?.made?.[element.id] !== 'title') assert(i > at, `${element.id} lies under the glass`)
        })
        if (look === 'tiles') {
          const frame = elements[at].frame
          for (const layer of composePage(page, { art: drawn.picture, look: drawn.picture }).layers) {
            const part = layout?.made?.[layer.id]
            if (part && part !== 'look' && part !== 'title' && frame && 'w' in frame && !layer.rotate) assert(elements.findIndex(({ id }) => id === layer.id) > at, `${layer.id} lies under the tiles`)
          }
        }
        const again = run(got.page)
        assert('page' in again && JSON.stringify(again.page) === JSON.stringify(got.page), 'asked again, the same look differs')
        if (with_ && look === 'tiles') {
          const hidden = run({ ...got.page, overrides: { ...got.page.overrides, art: { hidden: true } } })
          assert('refused' in hidden, 'a hidden picture is laid out as tiles')
          const moving = { ...got.page, timeline: { seconds: 4, fps: 24, tracks: [{ target: 'look.parameters.tiles.columns', keys: [{ t: 0, value: 3 }, { t: 0.5, value: 5 }] }] } } as AxisPage
          for (const next of ['tiles', 'lines'] as const) {
            const moved = run({ ...moving, layout: { ...moving.layout, look: next } })
            assert('page' in moved && !read(moved.page).issues.length && (moved.page.timeline?.tracks.length ?? 0) === (next === 'tiles' ? 1 : 0), `tracks of the tiles, made ${next}`)
          }
          const bared = removeElement(got.page, 'look')
          assert(!bared.elements.some(({ id }) => id.startsWith('look')), 'the ground of the tiles stays without them')
        }
        const bare = run({ ...got.page, layout: { ...got.page.layout, look: undefined } })
        assert('page' in bare && !bare.page.elements.some(({ id }) => id.startsWith('look')) && !Object.values(bare.page.layout?.made ?? {}).includes('look'), 'the look stays after it is taken off')
      })
      reached(seen.size === 3, `only ${[...seen]} were laid`)
    },
  },
  {
    name: 'layout series: the pages of a series share one arrangement, its faces and one title size, each opens clean with its own words, picture and palette, and the same again when asked again',
    fix: 'no past bug: written with `axis generate --series`',
    async check() {
      await Promise.all([loadFaces(GENERATE_FACES, readToolAsset, SERIES_TEXTS.flat().join('')), loadPhrases(readToolAsset)])
      const seen = new Set<string>()
      const palettes = ['ref-black-white', 'ref-cream-blue', 'ref-orange-black', 'ref-grey-red']
      holds(seriesInput, 12, ({ texts, canvas, margin, ink, picture: with_ }) => {
        const drawn = ink.map(picture)
        const sources = texts.map(([title, subtitle, meta], i): AxisPage => ({
          format: 'axis/2',
          canvas,
          palette: palettes[i],
          grid: { margin },
          elements: with_ ? [{ id: 'art', tool: 'contour', frame: { columns: [2, 8], rows: [3, 9] } }] : [],
          layout: { title, subtitle, meta, ...(with_ ? { picture: 'art' } : {}) },
        }))
        const pictures = (i: number) => (with_ ? { art: drawn[i].picture } : {})
        const run = () => generateSeries(sources.map((source, i) => ({ source, page: read(source), layers: composePage(read(source), pictures(i)).layers, pixels: with_ ? drawn[i].pixels : undefined })))
        const all = run()
        for (const { kind, pages } of all) {
          seen.add(kind)
          assert(pages.length === texts.length, `${kind}: ${pages.length} pages of ${texts.length}`)
          assert(with_ === kind in AROUND, `${kind}: a series ${with_ ? 'with' : 'without'} pictures`)
          const type = pages.map((made, i) => {
            const page = read(made)
            const { layers, notices } = composePage(page, pictures(i))
            assert(!notices.length, `${kind} ${i}: ${JSON.stringify(notices)}`)
            assert(made.palette === palettes[i], `${kind} ${i} lost its palette`)
            const { area } = page.grid
            for (const { id, box } of layers) if (page.layout?.made?.[id]) assert(box.x >= area.x - 6 && box.x + box.w <= area.x + area.w + 6 && box.y >= area.y - 6 && box.y + box.h <= area.y + area.h + 40, `${kind} ${i}: ${id} leaves the margins`)
            const set = page.elements.flatMap((element) => (element.kind === 'text' ? [{ part: page.layout!.made![element.id], ...element.text }] : []))
            const said = set.map(({ text }) => text).join('')
            for (const word of [...texts[i][0], ...texts[i][2].split(' · ')]) assert(said.includes(word), `${kind} ${i}: ${word} is lost`)
            return set
          })
          for (const part of with_ ? ['title', 'subtitle'] : ['title']) {
            const own = type.flat().filter((text) => text.part === part)
            const sizes = own.map(({ size }) => size)
            assert(Math.max(...sizes) - Math.min(...sizes) < 1, `${kind}: the ${part} is set at ${sizes.join(', ')}`)
            assert(new Set(own.map(({ face }) => face)).size === 1, `${kind}: the ${part} has more than one face`)
          }
        }
        assert(JSON.stringify(run()) === JSON.stringify(all), 'the same pages gave another series')
      }, { examples: SERIES })
      const kinds = (shape: [number, number, number, number], subtitle: string) => {
        const pages = ['落地之前', '山城有光'].map((title) => {
          const drawn = picture(shape)
          const source: AxisPage = { format: 'axis/2', canvas: '4:5', palette: palettes[0], elements: [{ id: 'art', tool: 'contour', frame: { columns: [2, 8], rows: [3, 9] } }], layout: { title, subtitle, meta: '个展 · 3.08 · 南岸旧仓库', picture: 'art' } }
          return { source, page: read(source), layers: composePage(read(source), { art: drawn.picture }).layers, pixels: drawn.pixels }
        })
        return generateSeries(pages).map(({ kind }) => kind)
      }
      // Four corners do without a subtitle; a tall slim subject leads a page of small type as a broad one does.
      assert(kinds([0.5, 0.5, 0.4, 0.5], '').includes('corners'), 'two pages without a subtitle have no four corners')
      const slim = kinds([0.5, 0.5, 0, 1], 'City Lights')
      for (const kind of ['edge', 'diagonal', 'curve'] as const) assert(slim.includes(kind), `a slim subject has no ${kind}: ${slim.join(', ')}`)
      reached(seen.size >= 5, `only ${[...seen].join(', ')} came out`)
    },
  },
  {
    name: 'layout generate: no more than two arrangements are all of one size, and none is where the copy has many facts',
    fix: 'with a title and six facts, 8 of 14 arrangements were the same stepped rows, their title as small as the phone number',
    async check() {
      await Promise.all([loadFaces(GENERATE_FACES, readToolAsset, TITLES.join('')), loadPhrases(readToolAsset)])
      const facts = ['每日 11:00–19:00', '上海 北岸剧场三号厅', '主办 北岸剧场', '协办 南岸书店', '免费入场，请提前预约', '咨询 021-0000-0000']
      // So few that the night tries each; a pull request takes the many facts of each title.
      const cases = ['夜航船', '夜读', '一盏灯的重量'].flatMap((title) => ['NIGHT FERRY', 'Echo'].flatMap((subtitle) => [1, 2, 6].flatMap((some) => (['3:4', '4:5'] as const).map((canvas) => ({ title, subtitle, some, canvas })))))
      for (const { title, subtitle, some, canvas } of process.env.CHECKS === 'core' ? cases.filter((_, i) => i % 12 === 4) : cases) {
        const source: AxisPage = { format: 'axis/2', canvas, elements: [], layout: { title, subtitle, meta: ['2027.03.06 — 04.18', ...facts.slice(0, some)].join(' · ') } }
        const run = (pick: number) => {
          const got = generateLayout(source, read(source), [], pick)
          assert('page' in got, `refused: ${JSON.stringify(got)}`)
          return got as Extract<typeof got, { page: AxisPage }>
        }
        const all = Array.from({ length: run(1).count }, (_, i) => run(i + 1).page)
        const flat = all.filter(({ elements }) => new Set(elements.flatMap((element) => ('text' in element ? [element.size] : []))).size === 1)
        // With six facts beside a short title and subtitle there are two that are not.
        assert(all.length > 1 && flat.length <= (some > 1 ? 0 : 2), `${title}, ${subtitle}, ${some} facts, ${canvas}: ${flat.length} of ${all.length} are of one size`)
      }
    },
  },
  {
    name: 'layout generate: no word stands in an area kept clear, one framed on a picture goes where the picture goes and is not cropped away, and an area without room for the words is what is said',
    fix: 'no past bug: written with the areas; the first dense posters with one had cropped the framed subject off the page',
    async check() {
      await Promise.all([loadFaces([...new Set([...GENERATE_FACES, ...DENSE_FACES])], readToolAsset, TITLES.join('')), loadPhrases(readToolAsset)])
      const seen = { page: 0, picture: 0, dense: 0 }
      const scenic = scene(0, 240, 240)
      const areas = fc.record({ x: fc.double({ min: 0, max: 0.75, noNaN: true }), y: fc.double({ min: 0, max: 0.75, noNaN: true }), w: fc.double({ min: 0.08, max: 0.25, noNaN: true }), h: fc.double({ min: 0.08, max: 0.25, noNaN: true }) })
      const cases = fc.record({ area: areas, on: fc.constantFrom('page' as const, 'framed' as const, 'ground' as const), dense: fc.boolean(), body: fc.constantFrom('', NOTES[1]), pick: fc.integer({ min: 1, max: 24 }) })
      const corner = { x: 0.7, y: 0.7, w: 0.2, h: 0.2 }
      holds(cases, 24, ({ area, on, dense, body, pick }) => {
        const drawn = on === 'framed' ? picture([0.5, 0.5, 0.5, 0.5]) : scenic
        const pictures = on === 'page' ? {} : { art: drawn.picture }
        const at = on === 'page' ? { x: area.x * 1600, y: area.y * 2000, w: area.w * 1600, h: area.h * 2000 } : { ...area, of: 'art' }
        const source: AxisPage = {
          format: 'axis/2',
          canvas: '4:5',
          elements: on === 'page' ? [] : [{ id: 'art', tool: 'contour', ...(on === 'framed' ? { frame: { columns: [2, 8], rows: [3, 9] } } : {}) }],
          layout: { title: '夜读', subtitle: 'Lights of the City', meta: '灯具展 · 2026.12.24 · 南岸旧仓库', body, style: dense ? 'dense' : 'plain', clear: [at], ...(on === 'page' ? {} : { picture: 'art' }) },
        }
        const got = generateLayout(source, read(source), composePage(read(source), pictures).layers, pick, on === 'page' ? undefined : drawn.pixels)
        if ('refused' in got) return
        const page = read(got.page)
        const { layers } = composePage(page, pictures)
        const [{ x, y, w, h }] = clearAreas(page, layers)
        for (const { id, box, kind } of layers) if (kind === 'text') assert(apart(box, { x, y, w, h }, 0), `${id} stands in the area: ${JSON.stringify({ box, area: { x, y, w, h } })}`)
        // A picture that is left where it was may have hung over the edge before.
        const [before] = clearAreas(read(source), composePage(read(source), pictures).layers)
        if (on !== 'page' && (before.x !== x || before.y !== y || before.w !== w)) assert(x >= -0.06 * w && y >= -0.06 * h && x + w <= 1600 + 0.06 * w && y + h <= 2000 + 0.06 * h, `what is framed is off the page: ${JSON.stringify({ x, y, w, h })}`)
        if (dense && on === 'ground') {
          const { frame } = layers.find(({ id }) => id === 'art')!
          assert(x >= frame.x - 0.06 * w && y >= frame.y - 0.06 * h && x + w <= frame.x + frame.w + 0.06 * w && y + h <= frame.y + frame.h + 0.06 * h, 'the framed part is cropped away')
          seen.dense += 1
        }
        seen[on === 'page' ? 'page' : 'picture'] += 1
      }, { examples: [{ area: corner, on: 'ground', dense: true, body: NOTES[1], pick: 3 }, { area: corner, on: 'ground', dense: false, body: '', pick: 4 }, { area: corner, on: 'page', dense: false, body: '', pick: 2 }] })
      reached(seen.page > 0 && seen.picture > 0 && seen.dense > 0, JSON.stringify(seen))
      const full: AxisPage = { format: 'axis/2', canvas: '4:5', elements: [], layout: { title: '夜读', clear: [{ x: 0, y: 0, w: 1600, h: 1950 }] } }
      const none = generateLayout(full, read(full), [], 1)
      assert('refused' in none && none.refused === 'clear', `a page that is all kept clear gives ${JSON.stringify(none)}`)
      // A page area keeps its place on another canvas, and one of a picture goes when the picture does.
      const both: AxisPage = { format: 'axis/2', canvas: '4:5', elements: [{ id: 'art', tool: 'contour' }], layout: { title: '夜读', clear: [{ x: 800, y: 1700, w: 400, h: 200 }, { x: 0, y: 0, w: 0.5, h: 0.5, of: 'art' }] } }
      const [low, own] = regrid('1:1', undefined)(both).layout!.clear!
      assert(low.y === 1360 && low.h === 160 && own.w === 0.5, `on a square page the areas are ${JSON.stringify([low, own])}`)
      assert(removeElement(both, 'art').layout?.clear?.length === 1, 'an area outlives its picture')
      // What is drawn on a turned picture is read back where it was drawn.
      const turned = read({ format: 'axis/2', canvas: '4:5', elements: [{ id: 'art', tool: 'contour', frame: { x: 200, y: 300, w: 900, h: 1100 } }], overrides: { art: { rotate: 90 } } })
      const { layers } = composePage(turned, { art: scenic.picture })
      const rect = { x: 500, y: 700, w: 200, h: 120 }
      const [back] = clearAreas({ ...turned, layout: { clear: [areaAt(rect, layers)] } }, layers)
      assert(back?.of === 'art' && (['x', 'y', 'w', 'h'] as const).every((side) => Math.abs(back[side] - rect[side]) < 1), `drawn at ${JSON.stringify(rect)}, kept at ${JSON.stringify(back)}`)
    },
  },
  {
    name: 'split copy: every word pasted is in one of the fields, whatever the order of its lines, and dates, places, prices and numbers are never the title',
    fix: 'no past bug: written with "paste all the copy"; 周末 was read as a weekday, which made the second line the title',
    check() {
      const facts = ['2027.03.06—04.18', '3月6日 周六 14:00', '南岸旧码头 12 号', '门票 60 元', '预约 021-5555-0148', 'www.example.com']
      const sentence = '一艘只在夜里开的船，载着十二位艺术家的作品，从南岸出发。'
      const bare = (text: string) => [...text.replace(/[\s·]/gu, '')].sort().join('')
      const cases = fc.record({ title: fc.constantFrom('夜航船', '周末市集', 'ChatGPT时代', 'The Weight of a Lamp'), rest: fc.shuffledSubarray([...facts, sentence, '策展 林一'], { minLength: 1 }), gap: fc.constantFrom('\n', '\n\n', '\r\n') })
      holds(cases, 200, ({ title, rest, gap }) => {
        const copy = [title, ...rest].join(gap)
        const split = splitCopy(copy)
        assert(split.title === title, `the title of ${JSON.stringify(copy)} is ${split.title}`)
        assert(bare(Object.values(split).join('')) === bare(copy), `words of ${JSON.stringify(copy)} are lost: ${JSON.stringify(split)}`)
        for (const fact of facts) if (rest.includes(fact)) assert(split.meta.includes(fact), `${fact} is not with the small text: ${JSON.stringify(split)}`)
        assert(!rest.includes(sentence) || split.body.includes(sentence), `the sentence is not the running text: ${JSON.stringify(split)}`)
      })
      const both = splitCopy('末班船 Last Boat Out，5月14日，七号码头')
      assert(both.title === '末班船' && both.subtitle === 'Last Boat Out' && both.meta === '5月14日 · 七号码头' && !both.body, JSON.stringify(both))
      const marked = splitCopy('# 慢慢发开\n\n一只可颂要花一整夜\n\n时间：1月17日\n\n要带什么\n一条围裙，和一个可以明天再回的消息。')
      assert(marked.subtitle === '一只可颂要花一整夜' && marked.meta === '1月17日' && marked.body.startsWith('要带什么\n'), JSON.stringify(marked))
      const under = splitCopy('夜航船\n\n正文：\n我们在夜里出发。\n天亮前回来。')
      assert(!under.subtitle && !under.meta && under.body === '我们在夜里出发。\n天亮前回来。', JSON.stringify(under))
      for (const phone of ['021-5555-0148', '138-1234-5678', '13812345678', '400-820-8820', '+1 212-555-0148']) assert(typeText({ title: '夜读', subtitle: '', body: '', meta: `预约 ${phone} · 12.24` }).date === '12.24', `${phone} is set as the date`)
      for (const date of ['2027.03.06—04.18', '2026-2027', '2027-03-06', '10.05 19:30']) assert(typeText({ title: '夜读', subtitle: '', body: '', meta: date }).date === date, `${date} is no date`)
      assert(Object.values(splitCopy(' \n ')).every((part) => part === ''), 'nothing pasted gives words')
    },
  },
  {
    name: 'a date written in Chinese is set, not refused',
    fix: 'the date line went to a Latin face, so 1月16日 18:00 was refused: the faces have no 月 日',
    check: async () => {
      const day = fc.tuple(fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 })).map(([m, d]) => `${m}月${d}日`)
      const hour = fc.tuple(fc.integer({ min: 0, max: 23 }), fc.constantFrom(':', '：')).map(([h, colon]) => `${h}${colon}30`)
      const date = fc.oneof(
        fc.tuple(day, hour).map(([d, h]) => `${d} ${h}`),
        fc.tuple(day, hour, hour).map(([d, from, to]) => `${d} ${from} 到 ${to}`),
        fc.tuple(fc.constantFrom('2026', '2027'), day).map(([y, d]) => `${y}年${d}`),
        hour.map((h) => `周六 ${h} 开门`),
      )
      await Promise.all([loadFaces(GENERATE_FACES, readToolAsset), loadPhrases(readToolAsset)])
      const drawn = picture([0.5, 0.5, 0.5, 0.5])
      holds(fc.record({ date, title: fc.constantFrom('夜读', '睡不着的城市'), subtitle: fc.constantFrom('', 'Night Reading'), pick: fc.integer({ min: 1, max: 30 }) }), 8, ({ date, title, subtitle, pick }) => {
        const start: AxisPage = { format: 'axis/2', canvas: '4:5', elements: [{ id: 'art', tool: 'contour', frame: { columns: [2, 8], rows: [3, 9] } }, { id: 'words', text: title, size: 300 }], layout: { title, subtitle, meta: `${date} · 南岸旧仓库`, picture: 'art', made: { words: 'title' } } }
        const page = read(start)
        const got = generateLayout(start, page, composePage(page, { art: drawn.picture }).layers, pick, drawn.pixels)
        assert(!('refused' in got), `${date} is refused: ${JSON.stringify(got)}`)
        const said = got.page.elements.flatMap((element) => ('text' in element ? [JSON.stringify(element)] : []))
        assert(said.some((text) => text.includes(date)), `${date} is lost`)
      })
    },
  },
]

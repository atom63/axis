import { gapsMet } from '../../outlines'
import { titlePieces } from '../titlePieces'
import { byScript, isCjk, tokenize } from '../typeset'
import { abs, STEP, union, type Box } from './common'
import { pairMeasures, smallText, nearestInk, type ArtMask, type Placed } from './cut'
import { INTERLOCK_FACES, type InterlockFaces } from './interlock'
import type { ArtInk } from './picture'
import { advance, inkOf, maskOf, symbolContext, type InkMask, type TypeRun } from './setter'
import { isSymbol } from './symbols'
import type { TypeText } from './text'
import type { FaceName } from '../face'

/*
 * 图文穿插: a large title and a picture that pass through one another.
 *
 * - `touch`: the picture stands in front of the title and hides one small part of it.
 * - `weave`: some characters stand in front of the picture and some behind it.
 *
 * Every size and place of the picture is tried against every setting of the title. A character stays behind the
 * picture only while it still reads there: little of its ink is hidden, no side or separate part of it is gone, and what
 * is left looks like no other character. One that would not read is lifted to the front, where it has to stand off
 * from the picture. All of it is counted on ink, in cells about the size of a pixel of a phone's thumbnail.
 */

/** The faces its titles are set in, the first of each script the plainest. */
export const WOVEN_FACES: { han: FaceName[]; latin: FaceName[] } = { han: ['hanSans', 'hanSong'], latin: ['hanSans', 'bebas'] }

export interface WovenPoster {
  /** Runs with `over` stand in front of the picture, the others behind it. */
  runs: TypeRun[]
  art: Placed
  way: 'touch' | 'weave'
  score: number
}

/** Page px per cell: the page's short side is then 100 cells, a thumbnail on a phone. */
const CELL = 8
/** A picture's cell counts as ink from this coverage, of 255. */
const INKED = 76
/** The most of a character's ink the picture may hide, and of the whole title's. */
export const HIDDEN_MOST = 0.2
export const TITLE_HIDDEN_MOST = 0.16
/** Hidden ink under this share of a character is a graze: the two only touch, which looks like a mistake. */
const GRAZE = 0.035
/** The most of the picture that letters in front may cover. */
const COVERED_MOST = 0.3
/** The least height of a title's characters, so they read on a thumbnail. */
const LEAST = 88
/** How far from every other character the visible part has to be, as a share of the character's ink. */
const APART = 0.14
/** The contrast a letter in front needs to the picture under it, of which it is as a rule only partly in front, and the picture's edge to the letter behind it. */
const READS = 2.2
const TELLS = 1.6
const LINES_MOST = 3
/** The most of the ink along a side of a character that may be hidden, and how deep a side is: one whose top or foot is gone looks cut. */
const CUT_MOST = 0.3
const SIDE = 0.16
/** Less of a character than this over the picture does not show that it stands in front. */
const LIFTED_LEAST = 0.12

/** Characters that turn into one another when a stroke goes; the ones of the same group are compared. */
const HAN_ALIKE = ['大太犬天夫人入木本末未术不', '日曰目白自田由甲申旧旦电', '土士王玉主工干千于', '门们闪问间闭闲', '口回日曰四囚', '一二三', '力刀刃万方', '己已巳', '鸟乌岛', '风凤', '广厂庆', '牛午生', '小少水永冰', '止正上下卡', '月用甩朋', '贝见页', '古舌右石', '心必', '火灭炎', '住往佳', '晴睛', '清青', '今令', '夜液', '光先', '山出', '十千干', '云去会', '九丸', '又叉', '兔免', '沙少', '来米', '关天夫无元', '开井', '尖小', '早旱', '休体', '特持', '代伐', '句勺', '良艮', '手毛', '爪瓜', '困因']
const LATIN = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', ...'abcdefghijklmnopqrstuvwxyz', ...'0123456789']

/** One character of a title: its ink in cells of the page while the title's line stands at the top left. */
interface Character {
  /** The centres of its inked cells, from the title's origin. */
  xs: Float32Array
  ys: Float32Array
}

interface Title {
  /** The title's lines with its ink box at 0, 0: a run a line, or one for each script in it, as a text on the page sets them. */
  runs: TypeRun[]
  lines: number
  chars: Character[]
  w: number
  h: number
  cells: number
}

const local = (run: TypeRun, cell: number): { mask: InkMask; x: number; y: number } | undefined => {
  const box = abs(run)
  if (!(box.r > box.l)) return undefined
  const [x, y] = [box.l - cell, box.t - cell]
  return { mask: maskOf([{ ...run, x: run.x - x, y: run.y - y }], box.r - x + cell, box.b - y + cell, cell), x, y }
}

/** The share of a character's ink that is hidden, in cells fine enough to tell a graze from a part. */
function hiddenShare(run: TypeRun, hidden: (x: number, y: number) => boolean): number {
  const cell = CELL / 8
  const own = local(run, cell)
  if (!own) return 0
  const { mask: { cols, data }, x, y } = own
  let [all, hit] = [0, 0]
  for (let i = 0; i < data.length; i += 1) {
    if (!data[i]) continue
    all += 1
    if (hidden(x + ((i % cols) + 0.5) * cell, y + (Math.floor(i / cols) + 0.5) * cell)) hit += 1
  }
  return hit / Math.max(1, all)
}

/** The run of some of a line's characters, where they stand in it. */
function part(run: TypeRun, from: number, to: number): TypeRun {
  const chars = Array.from(run.text)
  const symbols = symbolContext(run)
  return { ...run, symbols, text: chars.slice(from, to).join(''), x: run.x + advance({ ...run, symbols, text: chars.slice(0, from).join('') }) }
}

function charactersOf(runs: TypeRun[]): Character[] {
  return runs.flatMap((run) =>
    Array.from(run.text).flatMap((_, k) => {
      const inked = local(part(run, k, k + 1), CELL)
      if (!inked) return []
      const [xs, ys]: [number[], number[]] = [[], []]
      const { mask, x, y } = inked
      for (let i = 0; i < mask.data.length; i += 1) {
        if (!mask.data[i]) continue
        xs.push(x + ((i % mask.cols) + 0.5) * CELL)
        ys.push(y + (Math.floor(i / mask.cols) + 0.5) * CELL)
      }
      return xs.length ? [{ xs: Float32Array.from(xs), ys: Float32Array.from(ys) }] : []
    }),
  )
}

/** A line of a title, a run for each script in it, one after the other from 0. */
function lineOf(text: string, face: FaceName, size: number): TypeRun[] {
  let x = 0
  return byScript(tokenize(text)).map((piece) => {
    const run: TypeRun = { role: 'title', text: piece, face, size, x, y: 0 }
    x += advance(run)
    return run
  })
}

/** The title in one to three lines as wide as the type area, and one character to a line, in one size each. */
function titlesOf(text: string, faces: FaceName[], room: { width: number; height: number }): Title[] {
  const count = [...text.replace(/\s/g, '')].length
  const out: Title[] = []
  const seen = new Set<string>()
  for (const face of faces) {
    // One character to a line, but not where it would run two words together.
    for (const n of /\s/.test(text.trim()) ? [1, 2, LINES_MOST] : [1, 2, LINES_MOST, count]) {
      if (n > 4) continue
      const pieces = n === count && !/\s/.test(text.trim()) ? [...text.replace(/\s/g, '')] : titlePieces(text, n)
      const key = `${face}|${pieces.join('|')}`
      if (pieces.length !== n || seen.has(key)) continue
      seen.add(key)
      const probe = pieces.map((piece) => union(lineOf(piece, face, 100).map(abs)))
      const heights = probe.map((ink) => ink.b - ink.t)
      // A flat character on a line of its own (一) looks like a rule.
      if (Math.min(...heights) < 0.5 * Math.max(...heights)) continue
      const widest = Math.max(...probe.map((ink) => ink.r - ink.l))
      const high = heights.reduce((sum, height) => sum + height, 0)
      const size = Math.floor(Math.min((100 * room.width) / widest, (100 * (0.72 * room.height - (n - 1) * STEP.item)) / high))
      if ((Math.max(...heights) * size) / 100 < LEAST) continue
      let top = 0
      const runs = pieces.flatMap((piece) => {
        const line = lineOf(piece, face, size)
        const ink = union(line.map(abs))
        // One character to a line stands on one axis, whole lines on one edge.
        const x = n === count && n > 1 && !/\s/.test(text.trim()) ? (widest * size) / 200 - (ink.l + ink.r) / 2 : -ink.l
        const y = top - ink.t
        top += ink.b - ink.t + STEP.item
        return line.map((run) => ({ ...run, x: run.x + x, y }))
      })
      const chars = charactersOf(runs)
      out.push({ runs, lines: n, chars, w: (widest * size) / 100, h: top - STEP.item, cells: chars.reduce((sum, { xs }) => sum + xs.length, 0) })
    }
  }
  return out
}

/** Whether the picture inks a point of the page, read at the nearest of its cells. */
function reader(ink: ArtInk, mask: ArtMask, art: Placed) {
  const by = 1 / (art.q * mask.cell)
  const [left, top] = [ink.l / mask.cell - art.x * by, ink.t / mask.cell - art.y * by]
  return (x: number, y: number) => {
    const col = Math.floor(left + x * by)
    const row = Math.floor(top + y * by)
    return col >= 0 && row >= 0 && col < mask.cols && row < mask.rows && mask.data[row * mask.cols + col] >= INKED ? row * mask.cols + col : -1
  }
}

const alike = (char: string) => (isCjk(char) ? [...new Set(HAN_ALIKE.filter((group) => group.includes(char)).join(''))] : LATIN).filter((other) => other !== char)

/**
 * Whether a character still reads with some of its ink hidden: no side or separate part of it is gone, and what
 * shows differs from every other character it could be taken for. Where the picture stands says nothing.
 */
export function readsBehind(run: TypeRun, hidden: (x: number, y: number) => boolean): { reads: boolean; crossed: boolean } {
  const cell = CELL / 2
  const own = local(run, cell)
  if (!own) return { reads: true, crossed: false }
  const { mask, x: left, y: top } = own
  const { cols, rows, data } = mask
  const covered = Uint8Array.from(data, (_, i) => (hidden(left + ((i % cols) + 0.5) * cell, top + (Math.floor(i / cols) + 0.5) * cell) ? 1 : 0))
  const around = (i: number) => [i % cols ? i - 1 : -1, i % cols < cols - 1 ? i + 1 : -1, i - cols, i + cols].filter((at) => at >= 0 && at < cols * rows)
  /** The connected groups of the cells that pass. */
  const groups = (pass: (i: number) => boolean) => {
    const met = new Uint8Array(cols * rows)
    const out: number[][] = []
    for (let i = 0; i < data.length; i += 1) {
      if (met[i] || !pass(i)) continue
      met[i] = 1
      const group = [i]
      for (let at = 0; at < group.length; at += 1) {
        for (const next of around(group[at])) {
          if (met[next] || !pass(next)) continue
          met[next] = 1
          group.push(next)
        }
      }
      out.push(group)
    }
    return out
  }
  const total = data.reduce((sum, value) => sum + value, 0)
  const whole = groups((i) => !!data[i]).every((group) => group.filter((i) => covered[i]).length <= 0.5 * group.length)
  // The stroke goes on at the other side of the picture: hidden ink that meets what shows in two places or more.
  const edge = new Set<number>()
  for (let i = 0; i < data.length; i += 1) if (data[i] && covered[i]) for (const next of around(i)) if (data[next] && !covered[next]) edge.add(next)
  const crossed = groups((i) => edge.has(i)).filter((group) => group.length > 1).length > 1
  const box = [cols, 0, rows, 0]
  for (let i = 0; i < data.length; i += 1) {
    if (!data[i]) continue
    const [col, row] = [i % cols, Math.floor(i / cols)]
    box[0] = Math.min(box[0], col)
    box[1] = Math.max(box[1], col)
    box[2] = Math.min(box[2], row)
    box[3] = Math.max(box[3], row)
  }
  /** Along each side, most of the ink shows. */
  const uncut = [0, 1, 2, 3].every((side) => {
    const deep = SIDE * (side < 2 ? box[1] - box[0] + 1 : box[3] - box[2] + 1)
    let [n, gone] = [0, 0]
    for (let i = 0; i < data.length; i += 1) {
      if (!data[i] || Math.abs((side < 2 ? i % cols : Math.floor(i / cols)) - box[side]) >= deep) continue
      n += 1
      gone += covered[i]
    }
    return gone <= CUT_MOST * n
  })
  if (!whole || !uncut) return { reads: false, crossed }
  const reads = alike(run.text).every((char) => {
    const other = { ...run, text: char }
    if (!inkOf(other).n) return true
    const box = abs(other)
    const theirs = maskOf([{ ...other, x: other.x - left, y: other.y - top }], cols * cell, rows * cell, cell)
    let [shows, all] = [0, 0]
    for (let i = 0; i < data.length; i += 1) {
      if (data[i] === theirs.data[i]) continue
      all += 1
      if (!covered[i]) shows += 1
    }
    // What the other character has outside this one's box shows as well.
    const beyond = Math.max(0, box.r - left - cols * cell, left - box.l) + Math.max(0, box.b - top - rows * cell, top - box.t)
    return beyond > 2 * cell || shows >= APART * total || shows >= 0.8 * all
  })
  return { reads, crossed }
}

interface Option {
  title: Title
  at: { x: number; y: number }
  art: Placed
  front: boolean[]
  way: WovenPoster['way']
  score: number
}

/** The picture's sizes, as shares of the largest that fits, and how many places across and down are tried. */
const SIZES = [1, 0.88, 0.76, 0.66, 0.56, 0.46]
const PLACES = 9
/** The best of so many are looked at closely. */
const CLOSE = 600
const memo = new Map<string, WovenPoster[]>()

/**
 * The posters of a picture and a title that pass through one another, best first and no two alike. `contrast` is
 * that of the title's colour to the picture in each cell of `mask`.
 */
export function wovenPosters(text: TypeText, page: { width: number; height: number }, margin: number, ink: ArtInk, mask: ArtMask, contrast: Float32Array, faces: InterlockFaces = INTERLOCK_FACES, keep = 8): WovenPoster[] {
  let sum = 2166136261
  for (let i = 0; i < mask.data.length; i += 1) sum = Math.imul(sum ^ mask.data[i] ^ (Math.round(contrast[i] * 8) << 8), 16777619)
  const key = JSON.stringify([text, page, margin, ink.l, ink.r, ink.t, ink.b, sum, faces, keep])
  let posters = memo.get(key)
  if (!posters) {
    const gaps = gapsMet()
    posters = weave(text, page, margin, ink, mask, contrast, faces, keep)
    // With an outline still to come it is looked for again.
    if (gapsMet() === gaps) {
      if (memo.size > 16) memo.clear()
      memo.set(key, posters)
    }
  }
  return posters.map((poster) => ({ ...poster, runs: poster.runs.map((run) => ({ ...run })) }))
}

function weave(text: TypeText, page: { width: number; height: number }, margin: number, ink: ArtInk, mask: ArtMask, contrast: Float32Array, faces: InterlockFaces, keep: number): WovenPoster[] {
  const { width: W, height: H } = page
  const room = { width: W - 2 * margin, height: H - 2 * margin }
  // The date's face has no Han: with a day of the week in it, it is set as the small text is.
  const smallFaces = [...text.date].some(isCjk) ? { ...faces, date: faces.info } : faces
  const [aw, ah] = [ink.r - ink.l, ink.b - ink.t]
  const titles = titlesOf(text.title, [...text.title].some(isCjk) ? WOVEN_FACES.han : WOVEN_FACES.latin, room)
  const options: Option[] = []
  for (const title of titles) {
    const xs = title.w > room.width - STEP.section ? [margin] : [margin, W - margin - title.w]
    const ys = title.h > room.height - STEP.section ? [margin] : [margin, H - margin - title.h, margin + 0.4 * (room.height - title.h)]
    for (const share of SIZES) {
      const q = share * Math.min((0.84 * H) / ah, room.width / aw)
      const area = ink.n * q * q
      const [dx, dy] = [(room.width - aw * q) / (PLACES - 1), (room.height - ah * q) / (PLACES - 1)]
      if (dy < 0) continue
      for (let i = 0; i < PLACES * PLACES; i += 1) {
        if ((dx < 1 && i % PLACES) || (dy < 1 && i >= PLACES)) continue
        const art = { x: margin + (i % PLACES) * dx, y: margin + Math.floor(i / PLACES) * dy, q }
        const inks = reader(ink, mask, art)
        for (const x of xs) {
          for (const y of ys) {
            options.push(...weigh(title, { x, y }, art))
          }
        }

        function weigh(title: Title, at: { x: number; y: number }, art: Placed): Option[] {
          if (art.x > at.x + title.w || art.x + aw * art.q < at.x || art.y > at.y + title.h || art.y + ah * art.q < at.y) return []
          let met = 0
          const chars = title.chars.map(({ xs, ys }) => {
            let [hit, told, reads, head] = [0, 0, 0, 0]
            for (let k = 0; k < xs.length; k += 1) {
              const cell = inks(at.x + xs[k], at.y + ys[k])
              if (cell < 0) continue
              hit += 1
              if (contrast[cell] >= TELLS) told += 1
              if (contrast[cell] >= READS) reads += 1
              if (at.y + ys[k] < art.y + 0.3 * ah * art.q) head += 1
            }
            const share = hit / xs.length
            return { hit, head, share, turn: share >= GRAZE ? met++ : -1, behind: share <= HIDDEN_MOST && told >= 0.7 * hit, front: share >= LIFTED_LEAST && reads >= 0.92 * hit }
          })
          if (!met) return []
          // Only the characters that cannot stand behind in front, or every other one of those the picture meets.
          const seen = new Set<string>()
          return [undefined, 0, 1].flatMap((turn) => {
            const front = chars.map((one) => one.turn >= 0 && (!one.behind || (turn !== undefined && one.front && one.turn % 2 === turn)))
            const key = front.join()
            if (seen.has(key)) return []
            seen.add(key)
            let [hiddenAll, covered, behind, lifted, grazes, high] = [0, 0, 0, 0, 0, 0]
            for (const [k, one] of chars.entries()) {
              if (front[k]) {
                if (!one.front) return []
                lifted += 1
                covered += one.hit
                high += one.head
              } else if (one.hit) {
                if (one.turn < 0) grazes += 1
                else behind += 1
                hiddenAll += one.hit
              }
            }
            if (!behind) return []
            const hidden = hiddenAll / title.cells
            const page = CELL * CELL
            if (hidden > TITLE_HIDDEN_MOST || (covered * page) / area > COVERED_MOST) return []
            const way = lifted ? 'weave' : 'touch'
            const turns = front.filter((one, k) => k && one !== front[k - 1]).length
            const score = 2.2 * Math.min(0.3, area / (W * H)) + 0.5 * Math.min(0.5, (title.w * title.h) / (W * H)) - 0.25 * grazes - 0.6 * (((hiddenAll + covered) * page) / area) - 1.2 * ((high * page) / area) - Math.abs(hidden - 0.06) + (way === 'weave' ? 0.08 * Math.min(3, turns) : 0)
            return [{ title, at, art, front, way, score }]
          })
        }
      }
    }
  }
  options.sort((a, b) => b.score - a.score)
  /** What tells two posters apart at a glance; the face and the side come second. */
  const settingOf = ({ title, at, way }: Option) => `${way}|${title.lines}|${Math.round((at.y / H) * 3)}`
  const kindOf = ({ title, at, art, way }: Option) => `${settingOf({ title, at, art, way } as Option)}|${title.runs[0].face}|${Math.round((2 * (art.x + (aw * art.q) / 2)) / W)}`
  // A few of each kind, so one that covers the page a hundred ways does not take every place.
  const each = new Map<string, number>()
  const close = options.filter((option) => {
    const kind = kindOf(option)
    const met = each.get(kind) ?? 0
    each.set(kind, met + 1)
    return met < 24
  }).slice(0, CLOSE)
  const found: (WovenPoster & { setting: string })[] = []
  const done = new Set<string>()
  for (const option of close) {
    const kind = kindOf(option)
    if (done.has(kind)) continue
    const poster = settle(option)
    if (!poster) continue
    done.add(kind)
    found.push({ ...poster, setting: settingOf(option) })
  }
  found.sort((a, b) => b.score - a.score)
  // Every setting once before one comes back, the two ways in turn.
  const out: WovenPoster[] = []
  const shown = new Map<string, number>()
  while (out.length < keep && found.length) {
    const least = Math.min(...found.map(({ setting }) => shown.get(setting) ?? 0))
    if (least >= 2) break
    const fresh = found.filter(({ setting }) => (shown.get(setting) ?? 0) === least)
    const next = fresh.find(({ way }) => way !== out.at(-1)?.way) ?? fresh[0]
    found.splice(found.indexOf(next), 1)
    // The same picture in the same place over the same lines is the same poster, whatever the face.
    const near = (a: number, b: number) => Math.abs(a - b) < 0.09 * W
    if (out.some(({ art, runs }) => near(art.x, next.art.x) && near(art.y, next.art.y) && near(art.q * aw, next.art.q * aw) && near(abs(runs[0]).t, abs(next.runs[0]).t) && near(abs(runs[0]).b, abs(next.runs[0]).b))) continue
    shown.set(next.setting, least + 1)
    out.push({ runs: next.runs, art: next.art, way: next.way, score: next.score })
  }
  return out

  /** The option with its small text, where every character reads and the page is balanced. */
  function settle({ title, at, art, front, way, score }: Option): WovenPoster | undefined {
    const lines = title.runs.map((run) => ({ ...run, x: run.x + at.x, y: run.y + at.y }))
    const inks = reader(ink, mask, art)
    const lifts = [...front]
    // A small picture set large has cells so wide that its edge is uncertain by one of them.
    const edge = art.q * mask.cell
    const around = [[0, 0], [-edge, 0], [edge, 0], [0, -edge], [0, edge]]
    let [k, crossings, behind, hides] = [0, 0, 0, false]
    const runs: TypeRun[] = []
    for (const run of lines) {
      const chars = Array.from(run.text)
      const over = chars.map((_, i) => {
        const one = part(run, i, i + 1)
        if (!inkOf(one).n) return undefined
        const lift = lifts[k]
        k += 1
        // A mark is drawn to the characters of its own text, so it goes with them.
        if (isSymbol(chars[i]) && chars.length > 1) return undefined
        const box = abs(one)
        if (lift || !overlaps(box, art)) return lift
        const { reads, crossed } = readsBehind(one, (x, y) => inks(x, y) >= 0)
        if (!reads) return null
        behind += 1
        if (crossed) crossings += 1
        hides ||= hiddenShare(one, (x, y) => around.every(([dx, dy]) => inks(x + dx, y + dy) >= 0)) >= GRAZE
        return false
      })
      if (over.includes(null)) return undefined
      // Neighbours on one side of the picture stay one text; a space goes with what stands before it.
      let from = 0
      for (let i = 1; i <= chars.length; i += 1) {
        const side = over.slice(from, i).find((one) => one !== undefined)
        if (i < chars.length && (over[i] === undefined || side === undefined || over[i] === side)) continue
        const piece = part(run, from, i)
        runs.push({ ...piece, text: piece.text.trimEnd(), over: side || undefined })
        from = i
      }
    }
    // Where only a mark stood behind the picture, it went to the front with its characters: nothing passes through.
    if (!hides) return undefined
    const boxes = runs.map(abs)
    const type = union(boxes)
    // The small text shares the edge of a wide title, and stands across the page from a narrow column.
    const [near, far] = at.x > margin + 1 ? (['r', 'l'] as const) : (['l', 'r'] as const)
    const sides = title.w > 0.5 * W ? [near, far] : [far, near]
    const places = [...sides.map((side) => [side, 'bottom'] as const), ['l', 'top'] as const]
    const small = !text.subtitle && !text.info && !text.date ? [] : places.map(([side, from]) => smallText(text, smallFaces, { side, from }, page, margin)).find((set) => {
      const own = set.map(abs)
      const box = union(own)
      if (box.l < margin - 2 || box.r > W - margin + 2) return false
      const clear = boxes.every((other) => other.l >= box.r + STEP.group || other.r <= box.l - STEP.group || other.t >= box.b + STEP.group || other.b <= box.t - STEP.group)
      return clear && nearestInk(ink, mask, art, own, STEP.group, page) >= STEP.item
    })
    if (!small) return undefined
    const all = [...runs, ...small]
    const { band, offX, offY } = pairMeasures(all, ink, mask, art, page, margin, true)
    if (band > 0.16 || Math.abs(offY) > 0.14) return undefined
    return { runs: all, art, way, score: score + (0.3 * crossings) / Math.max(1, behind) - 1.5 * band - Math.abs(offX) - Math.abs(offY) - 0.2 * Math.max(0, (type.t - margin) / H - 0.4) }
  }

  function overlaps(box: Box, art: Placed) {
    return box.l < art.x + aw * art.q && box.r > art.x && box.t < art.y + ah * art.q && box.b > art.y
  }
}

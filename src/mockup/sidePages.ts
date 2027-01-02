import type { AxisPage, ShapeElement, SheetPage, TextElement } from '../page/types'
import { SHEET_FIELDS } from '../page/types'
import { photoPalettes } from '../tools/image/palettes'
import { contrastRatio } from '../tools/layout/layer'
import { RATIO_SIZES } from '../tools/ratios'
import type { CoverColors } from './colors'

/*
 * The sides of a mockup that are not its cover, made from it: its name, its palette and the cover itself. They are pages
 * like any other, so each can be opened in the editor and made into something else.
 */

/** A page is a square for these. */
const SIDE = RATIO_SIZES['1:1'].width

/** About how wide a line is, in ems. */
const ems = (line: string) => [...line].reduce((sum, sign) => sum + (/[\u2e80-\uffef]/.test(sign) ? 1 : 0.6), 0)

/** The size at which a name fills this width, on one line or on two. */
function sized(name: string, width: number, most: number) {
  const whole = (0.94 * width) / Math.max(1, ems(name))
  return Math.round(Math.min(most, Math.max(64, whole > 90 ? whole : whole * 1.75)))
}

const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`

/** A label: the name over the hole, the side and the speed beside it, the foot in the accent. The second side has the colours the other way round. */
export function label(cover: AxisPage, name: string, side: 'a' | 'b'): AxisPage {
  const [ground, ink] = side === 'a' ? (['background', 'ink'] as const) : (['ink', 'background'] as const)
  const middle = SIDE / 2
  const shapes: ShapeElement[] = [
    { id: 'ground', shape: [{ d: `M0 0H${SIDE}V${SIDE}H0Z`, fill: ground }] },
    { id: 'foot', shape: [{ d: `M0 1090H${SIDE}V${SIDE}H0Z`, fill: 'accent' }] },
    { id: 'ring', shape: [{ d: circle(middle, middle, 742), stroke: ink, width: 5 }] },
  ]
  const beside = { size: 190, leading: 1, color: ink, align: 'center', anchor: 'center' } as const
  const texts: TextElement[] = [
    { id: 'name', text: name, face: 'hanFlex', size: sized(name, 980, 190), leading: 1.1, color: ink, align: 'center', anchor: 'end', frame: { x: 310, y: 200, w: 980, h: 400 } },
    { id: 'side', text: side.toUpperCase(), face: 'hostBold', ...beside, size: 300, frame: { x: 210, y: 660, w: 400, h: 300 } },
    { id: 'speed', text: '33', face: 'hostBold', ...beside, frame: { x: 990, y: 660, w: 400, h: 300 } },
  ]
  return { format: 'axis/2', canvas: '1:1', ...(cover.palette ? { palette: cover.palette } : {}), elements: [...shapes, ...texts], paper: { kind: 'cotton' } }
}

/** The cover as something to lay on another page; sheets do not lie on sheets. */
const asSheet = (cover: AxisPage) => (cover.sheets ? undefined : (Object.fromEntries(SHEET_FIELDS.filter((field) => cover[field] !== undefined).map((field) => [field, cover[field]])) as unknown as SheetPage))

/** The back of a sleeve: the cover once more, small, and the name large at the foot. */
export function sleeveBack(cover: AxisPage, name: string): AxisPage {
  const margin = 96
  const { width, height } = RATIO_SIZES[cover.canvas ?? '4:5']
  const h = 620
  const sheet = asSheet(cover)
  const size = sized(name, SIDE - 2 * margin, 340)
  return {
    format: 'axis/2',
    canvas: '1:1',
    ...(cover.palette ? { palette: cover.palette } : {}),
    ...(sheet ? { sheets: { cover: sheet } } : {}),
    elements: [
      { id: 'ground', shape: [{ d: `M0 0H${SIDE}V${SIDE}H0Z`, fill: 'accent' }] },
      { id: 'foot', shape: [{ d: `M0 1060H${SIDE}V${SIDE}H0Z`, fill: 'background' }] },
      ...(sheet ? [{ id: 'cover', sheet: 'cover', frame: { x: margin, y: margin, w: Math.round((h * width) / height), h } }] : []),
      { id: 'name', text: name, face: 'hanFlex', size, leading: 1.05, color: 'ink', anchor: 'end', frame: { x: margin, y: 1060, w: SIDE - 2 * margin, h: SIDE - 1060 - margin } },
    ],
    paper: { kind: 'cotton' },
    wear: { dirt: 0.2, wear: 0 },
  }
}

const cjk = (text: string) => /[\u2e80-\u9fff\uf900-\ufaff]/.test(text)

/** The contrast small text needs. */
const READS = 4.5

/** The cover's palette, or the first that reads where its own does not, and which of its colours to write with on each of these grounds. */
export function tonesOn(grounds: readonly string[], { palette }: Pick<AxisPage, 'palette'>) {
  const own = photoPalettes.find(({ id }) => id === palette) ?? photoPalettes[0]
  const best = ({ roles }: typeof own, ground: string) => {
    const [ink, background] = [roles.ink, roles.background].map((color) => contrastRatio(color, ground) ?? 0)
    return { role: ink >= background ? ('ink' as const) : ('background' as const), contrast: Math.max(ink, background) }
  }
  const chosen = [own, ...photoPalettes].find((one) => grounds.every((ground) => best(one, ground).contrast >= READS)) ?? own
  return { palette: chosen.id, tones: grounds.map((ground) => best(chosen, ground).role) }
}

/** The page of a spine: as tall as the book, and of its width only a strip down the middle as wide as the book is thick. */
export const SPINE = RATIO_SIZES['9:16']

/** A spine: the name down its middle, and a mark at the foot. */
export function spine(cover: AxisPage, name: string, { main }: CoverColors): AxisPage {
  const { palette, tones: [color] } = tonesOn([main], cover)
  const ground = main as `#${string}`
  const { width: w, height: h } = SPINE
  // It has to hold on the thinnest book.
  const size = Math.round(Math.min(104, (0.72 * h) / Math.max(1, ems(name))))
  const middle = w / 2
  const long = Math.round(h * 0.76)
  const at = Math.round(h * 0.07)
  const upright = cjk(name)
  const title: TextElement = upright
    ? { id: 'name', text: name, face: 'hanFlex', size, leading: 1, color, vertical: true, align: 'start', frame: { x: middle - size / 2, y: at, w: size, h: long } }
    : { id: 'name', text: name, face: 'hanFlex', size, leading: 1, color, align: 'start', anchor: 'center', frame: { x: middle - long / 2, y: at + long / 2 - size, w: long, h: 2 * size } }
  return {
    format: 'axis/2',
    canvas: '9:16',
    palette,
    elements: [{ id: 'ground', shape: [{ d: `M0 0H${w}V${h}H0Z`, fill: ground }] }, { id: 'mark', shape: [{ d: circle(middle, h - 190, 34), fill: color }] }, title],
    ...(upright ? {} : { overrides: { name: { rotate: 90 } } }),
  }
}

const LEFT = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const TURNS = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
const other = (bars: string) => bars.replace(/./g, (bar) => (bar === '1' ? '0' : '1'))

/** The bars of a book's number (EAN-13) as a path. */
function bars(digits: string, x: number, y: number, w: number, h: number): string {
  const numbers = [...digits].map(Number)
  const left = numbers.slice(1, 7).map((digit, at) => (TURNS[numbers[0]][at] === 'L' ? LEFT[digit] : [...other(LEFT[digit])].reverse().join('')))
  const modules = `101${left.join('')}01010${numbers.slice(7).map((digit) => other(LEFT[digit])).join('')}101`
  const step = w / modules.length
  return [...modules.matchAll(/1+/g)].map((run) => `M${(x + run.index * step).toFixed(1)} ${y}h${(run[0].length * step).toFixed(1)}v${h}h${(-run[0].length * step).toFixed(1)}Z`).join('')
}

/** No book has this number; it is there to be replaced. */
const ISBN = '9780000000002'

/** The back of a book: its name again, the cover small, and the number to sell it by. */
export function bookBack(cover: AxisPage, name: string, { main }: CoverColors): AxisPage {
  const { palette, tones: [color, onLabel] } = tonesOn([main, '#ffffff'], cover)
  const canvas = cover.canvas ?? '4:5'
  const { width: w, height: h } = RATIO_SIZES[canvas]
  const margin = 120
  const sheet = asSheet(cover)
  const code = { w: 440, h: 270 }
  const [x, y] = [w - margin - code.w, h - margin - code.h]
  const small = Math.round((code.h * w) / h)
  return {
    format: 'axis/2',
    canvas,
    palette,
    ...(sheet ? { sheets: { cover: sheet } } : {}),
    elements: [
      { id: 'ground', shape: [{ d: `M0 0H${w}V${h}H0Z`, fill: main as `#${string}` }] },
      { id: 'name', text: name, face: 'hanFlex', size: sized(name, w - 2 * margin, 230), leading: 1.1, color, frame: { x: margin, y: margin, w: w - 2 * margin, h: 520 } },
      { id: 'line', shape: [{ d: `M${margin} ${y - 70}H${w - margin}v6H${margin}Z`, fill: color }] },
      ...(sheet ? [{ id: 'cover', sheet: 'cover', frame: { x: margin, y, w: small, h: code.h } }] : []),
      { id: 'label', shape: [{ d: `M${x} ${y}h${code.w}v${code.h}h${-code.w}Z`, fill: '#ffffff' }, { d: bars(ISBN, x + 40, y + 30, code.w - 80, 170), fill: '#111111' }] },
      { id: 'number', text: 'ISBN 978-0-00-000000-2', face: 'mono', size: 27, leading: 1, color: onLabel, align: 'center', anchor: 'center', frame: { x, y: y + 205, w: code.w, h: 50 } },
    ],
  }
}

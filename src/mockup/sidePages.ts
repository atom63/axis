import type { AxisPage, ShapeElement, SheetPage, TextElement } from '../page/types'
import { SHEET_FIELDS } from '../page/types'
import { RATIO_SIZES } from '../tools/ratios'
import type { OtherSide } from './look'

/*
 * The back of a sleeve and the two labels, made from the cover: its name, its palette and the cover itself. They are
 * pages like any other, so each can be opened in the editor and made into something else.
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
function label(cover: AxisPage, name: string, side: 'a' | 'b'): AxisPage {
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

/** The back: the cover once more, small, and the name large at the foot. */
function back(cover: AxisPage, name: string): AxisPage {
  const margin = 96
  const { width, height } = RATIO_SIZES[cover.canvas ?? '4:5']
  const h = 620
  // Sheets do not lie on sheets.
  const sheet = cover.sheets ? undefined : (Object.fromEntries(SHEET_FIELDS.filter((field) => cover[field] !== undefined).map((field) => [field, cover[field]])) as unknown as SheetPage)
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

/** What stands on a side until it has a page of its own. */
export const madeSide = (side: OtherSide, cover: AxisPage, name: string): AxisPage => (side === 'back' ? back(cover, name) : label(cover, name, side))

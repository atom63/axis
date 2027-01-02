import { futureKind, FUTURE_PARTS } from '../future-parts/kinds'
import { solidKind, SOLIDS } from '../object-3d/kinds'
import { isCjk } from '../layout/typeset'
import type { ToolDefinition, ToolInputValues, ToolParameterValues } from '../types'
import { fmt } from './draw'

/*
 * How each piece lies on a page: its size, its turn, and what comes with it. The editor asks this before anything is
 * drawn, so it is kept apart from the code that draws the pieces, which the editor does not load.
 */

type Piece = NonNullable<ToolDefinition['piece']>

/* Tape and paper clips. */

export const TAPE_KIND = 'tape.kind'
export const TAPE_LENGTH = 'tape.length'
export const CLIP = 'clip'
/** How wide a tape is, px of a page 1600 wide. */
export const TAPE_WIDE = 104
/** A paper clip, in its own px. */
export const WIRE = { w: 70, h: 208 }
export const isClip = (parameters: ToolParameterValues) => parameters[TAPE_KIND] === CLIP

/* Stickers, cards and glass. */

export const STICKER_SHAPE = 'sticker.shape'
export const CARD_TALL = 'card.tall'
export const GLASS_TALL = 'glass.tall'
export const TRACE_TALL = 'trace.tall'
/** What stands behind a pane or a clear sheet that lies on no page, to show what it does. */
export const BEHIND = 'sample:dancer'

/* Objects. */

export const OBJECT_KIND = 'object.kind'

/**
 * Photographed things to lay on a page, cut out beforehand: the px of each picture, how long
 * its long side is on a page 1600 wide, how it lies, and how far it stands off the paper.
 */
export const OBJECTS = {
  'paper-clip': { label: '回形针 Paper clip', w: 261, h: 900, long: 230, turn: 6, lift: 1 },
  'binder-clip': { label: '长尾夹 Binder clip', w: 584, h: 900, long: 250, turn: 0, lift: 2.4 },
  'push-pin': { label: '图钉 Push pin', w: 416, h: 900, long: 170, turn: 14, lift: 3 },
  'torn-paper': { label: '撕下的白纸 Torn paper', w: 742, h: 900, long: 640, turn: -3, lift: 1.3 },
  'torn-kraft': { label: '撕下的牛皮纸 Torn kraft', w: 882, h: 900, long: 640, turn: 3, lift: 1.3 },
  'hang-tag': { label: '吊牌 Hang tag', w: 380, h: 900, long: 520, turn: 8, lift: 1.6 },
  stamp: { label: '空白邮票 Blank stamp', w: 712, h: 900, long: 290, turn: 4, lift: 0.8 },
  receipt: { label: '空白小票 Blank receipt', w: 268, h: 900, long: 760, turn: -4, lift: 1.6 },
} as const
type ObjectKind = keyof typeof OBJECTS
export const OBJECT_KINDS = Object.keys(OBJECTS) as ObjectKind[]
export const objectKind = (parameters: ToolParameterValues) => OBJECT_KINDS.find((kind) => kind === parameters[OBJECT_KIND]) ?? 'torn-paper'

/* Drawings. */

export const DRAWING_KIND = 'drawing.kind'

/**
 * Hand-drawn pictures, cut out beforehand: the px of each, and how long its long side is on a
 * page 1600 wide. They are drawn on the page, so they throw no shadow and lie straight.
 */
export const DRAWINGS = {
  diver: { label: '跳水的人 Diver', w: 900, h: 693, long: 900 },
  cyclist: { label: '骑车的人 Cyclist', w: 900, h: 745, long: 760 },
  trumpeter: { label: '吹小号的人 Trumpeter', w: 536, h: 900, long: 760 },
  hug: { label: '抱在一起 Two people hugging', w: 456, h: 900, long: 720 },
  tightrope: { label: '走钢丝的人 Tightrope walker', w: 900, h: 594, long: 820 },
  umbrella: { label: '打伞的人 Person with an umbrella', w: 545, h: 900, long: 700 },
  whale: { label: '鲸鱼 Whale', w: 900, h: 504, long: 820 },
  crow: { label: '乌鸦 Crow', w: 900, h: 836, long: 700 },
  crab: { label: '螃蟹 Crab', w: 900, h: 849, long: 720 },
  fishbone: { label: '鱼骨头 Fish with its bones', w: 900, h: 528, long: 700 },
  'record-player': { label: '唱片机 Record player', w: 900, h: 712, long: 680 },
  bottle: { label: '酒瓶和杯子 Bottle and glass', w: 582, h: 900, long: 640 },
  'alarm-clock': { label: '闹钟 Alarm clock', w: 674, h: 900, long: 520 },
  shout: { label: '大喊的人 Shouting', w: 787, h: 900, long: 760 },
  lion: { label: '狮子 Lion', w: 900, h: 844, long: 640 },
  crocodile: { label: '鳄鱼 Crocodile', w: 900, h: 350, long: 700 },
  spider: { label: '蜘蛛 Spider', w: 900, h: 833, long: 560 },
  snail: { label: '蜗牛 Snail', w: 900, h: 692, long: 640 },
  dinosaur: { label: '恐龙 Dinosaur', w: 900, h: 836, long: 680 },
  telephone: { label: '电话 Telephone', w: 900, h: 693, long: 560 },
  mug: { label: '杯子 Mug', w: 900, h: 781, long: 520 },
  cake: { label: '蛋糕 Cake', w: 852, h: 900, long: 560 },
  faller: { label: '摔倒的人 Falling', w: 852, h: 900, long: 820 },
  dancers: { label: '跳舞的两个人 Dancing couple', w: 746, h: 900, long: 820 },
  sofa: { label: '一个人搬沙发 Carrying a sofa', w: 900, h: 806, long: 700 },
  'radish-hug': { label: '抱萝卜的人 Hugging a radish', w: 572, h: 900, long: 640 },
  tuba: { label: '吹大号的人 Tuba player', w: 629, h: 900, long: 640 },
  fig: { label: '无花果 Fig', w: 900, h: 805, long: 520 },
  poppy: { label: '虞美人 Poppy', w: 621, h: 900, long: 640 },
  tick: { label: '对勾 Tick', w: 900, h: 892, long: 560 },
  cross: { label: '叉 Cross', w: 878, h: 900, long: 560 },
  'loop-arrow': { label: '绕圈的箭头 Looping arrow', w: 900, h: 693, long: 640 },
  'speech-bubble': { label: '对话框 Speech bubble', w: 900, h: 774, long: 800 },
  frame: { label: '画框 Frame', w: 900, h: 716, long: 900 },
  asterisk: { label: '星号 Asterisk', w: 895, h: 900, long: 480 },
  ring: { label: '圆圈 Ring', w: 897, h: 900, long: 720 },
} as const
type DrawingKind = keyof typeof DRAWINGS
export const DRAWING_KINDS = Object.keys(DRAWINGS) as DrawingKind[]
export const drawingKind = (parameters: ToolParameterValues) => DRAWING_KINDS.find((kind) => kind === parameters[DRAWING_KIND]) ?? 'diver'

/* Paint and ink. */

export const PAINT_KIND = 'paint.kind'

/** Marks of a spray can and of thrown ink, and the room each has on a page 1600 wide, its runs and drops with it. */
export const PAINTS = {
  ring: { label: '喷漆圈 Sprayed ring', w: 900, h: 820 },
  line: { label: '喷漆线 Sprayed line', w: 1060, h: 420 },
  cross: { label: '喷漆叉 Sprayed cross', w: 780, h: 820 },
  arrow: { label: '喷漆箭头 Sprayed arrow', w: 1060, h: 620 },
  cloud: { label: '喷雾 Spray cloud', w: 900, h: 800 },
  blot: { label: '墨团 Blot', w: 820, h: 860 },
  splash: { label: '泼墨 Splash', w: 1120, h: 920 },
  streak: { label: '甩墨 Flicked ink', w: 1240, h: 560 },
} as const
export type PaintKind = keyof typeof PAINTS
export const PAINT_KINDS = Object.keys(PAINTS) as PaintKind[]
export const paintKind = (parameters: ToolParameterValues) => PAINT_KINDS.find((kind) => kind === parameters[PAINT_KIND]) ?? 'ring'

/* Construction lines. */

/** A layout for the lines to stand on where there is no page, as shares of the canvas: a title, a picture, a turned word and two notes. */
export const CONSTRUCT_SAMPLE: { at: [number, number, number, number]; turn?: number; role: 'ink' | 'accent' | 'secondary' }[] = [
  { at: [0.4, 0.17, 0.6, 0.14], role: 'ink' },
  { at: [0.62, 0.52, 0.42, 0.34], role: 'accent' },
  { at: [0.24, 0.5, 0.34, 0.06], turn: -52, role: 'ink' },
  { at: [0.2, 0.86, 0.2, 0.05], role: 'secondary' },
  { at: [0.72, 0.84, 0.22, 0.08], role: 'ink' },
]

/* The overlay sheet. */

/** Round the sheet, for its shadow; a share of the canvas's short side. */
export const SHEET_MARGIN = 0.07
export const SHEET_FOLLOW = 'sheet.follow'

export const SHEET_FIELDS = ['title', 'latin', 'list', 'note', 'mark'] as const
export type SheetField = (typeof SHEET_FIELDS)[number]

export const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean)
const cjk = (text: string) => [...text].some(isCjk)

type PageText = { text: string; size: number }

/** The page's texts, the largest first, as the words of a sheet about the same thing. */
export function sheetWords(texts: PageText[]): Record<SheetField, string> {
  const words: Record<SheetField, string> = { title: '', latin: '', list: '', note: '', mark: '' }
  const said = texts.map(({ text, size }) => ({ text: lines(text).join('\n'), size })).filter(({ text }) => text)
  if (!said.length) return words
  // A title broken over lines, or into texts of one size, for the poster stands in one line here.
  const isTitle = ({ text, size }: PageText) => size > said[0].size * 0.95 && cjk(text) === cjk(said[0].text)
  const first = said.filter(isTitle).map(({ text }) => text).join('\n')
  const rest = said.filter((item) => !isTitle(item)).map(({ text }) => text)
  words.title = lines(first).join(cjk(first) ? '' : ' ')
  const used = new Set<string>()
  const take = (field: 'latin' | 'list', fits: (text: string) => boolean) => {
    const text = rest.find((item) => !used.has(item) && fits(item))
    if (!text) return
    used.add(text)
    words[field] = text
  }
  take('list', (text) => lines(text).length >= 3)
  take('latin', (text) => !cjk(text) && /[a-z]/i.test(text) && lines(text).join(' ').length <= 40)
  words.latin = lines(words.latin).join(' ')
  words.note = rest.filter((text) => !used.has(text)).slice(0, 4).join('\n')
  return words
}

/** What a sheet on a page says: its own words, and where it has none and follows the page, the page's. */
function followed(inputs: ToolInputValues, parameters: ToolParameterValues, page: PageText[]): ToolInputValues {
  if (parameters[SHEET_FOLLOW] === false) return inputs
  const words = sheetWords(page)
  return { ...inputs, ...Object.fromEntries(SHEET_FIELDS.map((field) => [field, inputs[field]?.trim() ? inputs[field] : words[field]])) }
}

export const sheetInputs = (words: Partial<Record<SheetField, string>>): ToolInputValues => ({ title: '', latin: '', list: '', note: '', mark: '', ...words })

export const SHEET_SAMPLE = sheetInputs({ title: '落地之前', latin: 'Before Landing', list: '9.10  周五 19:45\n9.11  周六 14:30\n9.12  周日 19:45', note: '南站旧候车厅\n没有座位，请站在白线外', mark: '2' })

/** A page that starts with something to look through: a photo from edge to edge. */
const photoUnder = ({ width, height }: { width: number; height: number }): ReturnType<NonNullable<Piece['under']>> => ({ elements: [{ id: 'photo', tool: 'subject-mask', inputs: { subject: { sample: BEHIND.replace('sample:', '') } }, parameters: { 'mask.view': 'photo' }, frame: { x: 0, y: 0, w: width, h: height }, fit: 'cover' }] })

/** Each piece's part of its tool. */
export const PLACES = {
  tape: { size: (parameters) => (isClip(parameters) ? { ...WIRE, turn: 6 } : { w: 336, h: TAPE_WIDE, turn: -4 }), cut: TAPE_LENGTH, fills: (parameters) => !isClip(parameters) },
  sticker: { size: (parameters) => (parameters[STICKER_SHAPE] === 'cutout' ? { w: 560, h: 460, turn: -8 } : { w: 360, h: 360, turn: 8 }) },
  'overlay-sheet': { sheet: true, size: (_parameters, page) => ({ w: 940, h: (940 * (page.height - 2 * SHEET_MARGIN * Math.min(page.width, page.height))) / (page.width - 2 * SHEET_MARGIN * Math.min(page.width, page.height)), turn: 5 }), words: followed, alone: SHEET_SAMPLE },
  object: {
    size: (parameters) => {
      const { w, h, long, turn } = OBJECTS[objectKind(parameters)]
      const s = long / Math.max(w, h)
      return { w: Math.round(w * s), h: Math.round(h * s), turn }
    },
  },
  drawing: {
    size: (parameters) => {
      const { w, h, long } = DRAWINGS[drawingKind(parameters)]
      const s = long / Math.max(w, h)
      return { w: Math.round(w * s), h: Math.round(h * s), turn: 0 }
    },
  },
  'paint-mark': { many: true, size: (parameters) => ({ w: PAINTS[paintKind(parameters)].w, h: PAINTS[paintKind(parameters)].h, turn: 0 }) },
  // Printed, so its lines are as thick as they say however large it is.
  'future-parts': {
    many: true,
    printed: true,
    exact: true,
    size: (parameters) => {
      const { w, h } = FUTURE_PARTS[futureKind(parameters)]
      return { w, h, turn: 0 }
    },
  },
  'object-3d': {
    many: true,
    printed: true,
    size: (parameters) => {
      const { w, h } = SOLIDS[solidKind(parameters)]
      return { w, h, turn: 0 }
    },
  },
  'cut-card': { size: (_parameters, { width, height, margin }) => ({ w: width - 2 * margin, h: height - 2 * margin, turn: 0 }), cut: CARD_TALL },
  'data-chart': { printed: true, size: (_parameters, page) => ({ w: page.width * 0.8, h: page.height * 0.4, turn: 0 }) },
  'ribbed-glass': {
    size: (_parameters, { width, height }) => ({ w: Math.round(width * 0.5), h: Math.round(height * 0.7), turn: 0 }),
    cut: GLASS_TALL,
    under: photoUnder,
  },
  // Smaller than the page: its edges tell that a sheet lies there, and that the photo is not simply faded.
  'tracing-paper': {
    sheet: true,
    size: (_parameters, { width, height }) => ({ w: Math.round(width * 0.84), h: Math.round(height * 0.84), turn: -2 }),
    cut: TRACE_TALL,
    under: photoUnder,
  },
  // It covers the whole page; its frame is where the lines are cut.
  construction: {
    size: (_parameters, { width, height }) => ({ w: width, h: height, turn: 0 }),
    // Without elements there are no lines: the blocks of its own picture, to be moved or replaced.
    under: ({ width, height }) => ({
      elements: CONSTRUCT_SAMPLE.map(({ at: [x, y, w, h], role }, i) => ({ id: `block-${i + 1}`, shape: [{ d: `M${fmt((x - w / 2) * width)} ${fmt((y - h / 2) * height)}h${fmt(w * width)}v${fmt(h * height)}h${fmt(-w * width)}z`, fill: role }] })),
      overrides: Object.fromEntries(CONSTRUCT_SAMPLE.map(({ turn }, i) => [`block-${i + 1}`, { opacity: 0.22, ...(turn ? { rotate: turn } : {}) }])),
    }),
  },
} satisfies Record<string, Piece>

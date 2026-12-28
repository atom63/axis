import type { GlyphFont } from '../glyph-fill/font'
import { getGlyphFont } from '../glyph-fill/font'
import type { Rect } from '../image-stretch/engine'
import { getToolImage } from '../image/store'
import type { ResolvedSubject } from '../mask'
import type { Drawn } from '../seedSwap'
import type { ToolInputValues, ToolOutput, ToolRunRequest } from '../types'
import type { ColourSource } from './colours'
import { buildNameBook, parseWords, type NameBook } from './names'

/** How the signs hang: flat on a wall, down a street, in the dark, or round one that is far larger than the rest. */
export const FORM = 'sign.form'

export function num(value: unknown, fallback: number) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function pick<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return (options as readonly string[]).includes(String(value)) ? (value as T) : fallback
}

export function fmt(value: number, digits = 2) {
  return Number(value.toFixed(digits)).toString()
}

export const SOURCES: ColourSource[] = ['photo', 'street', 'palette']
export const SOURCE_LABELS = { photo: '取自照片 From photo', street: '街头油漆 Street paint', palette: '跟配色 Palette' }

/** What a shop that sells this sample is called, and what else hangs in its street. */
const TRADES: Record<string, string> = {
  'table-lamp': '台灯 灯具 灯饰 照明 五金 光源 电器',
  chair: '椅子 家具 桌椅 木器 藤器 家私',
  pendant: '吊灯 灯具 灯饰 照明 五金 电器',
  'side-table': '边几 家具 木器 家私 桌椅 软装',
  lantern: '灯笼 灯彩 花灯 喜庆 年货 纸扎',
  camera: '相机 照相 胶卷 冲印 镜头 摄影',
  headphones: '耳机 音响 数码 电器 唱片 随身听',
  sneaker: '球鞋 运动 鞋帽 跑鞋 体育 户外',
  'tote-bag': '布袋 箱包 手袋 帆布 皮具 文创',
  'soda-can': '汽水 冷饮 饮料 冰棍 烟酒 零食',
  'moka-pot': '咖啡 茶具 炊具 厨具 豆子 日用',
  monstera: '绿植 花木 盆景 园艺 花卉 苗圃',
  helmet: '头盔 摩托 车行 配件 修车 骑行',
  'tin-robot': '玩具 模型 铁皮 童趣 手办 机器人',
  boombox: '音响 磁带 唱片 电器 收音机 随身听',
  'power-drill': '电钻 五金 工具 建材 水电 装修',
  pineapple: '菠萝 水果 鲜果 果汁 果蔬 生鲜',
  'chips-bag': '薯片 零食 炒货 小吃 食品 糖果',
  donut: '甜甜圈 烘焙 甜品 面包 糕点 奶茶',
  onigiri: '饭团 便当 快餐 寿司 小吃 早点',
  croissant: '面包 烘焙 糕点 早点 咖啡 甜品',
  broccoli: '蔬菜 生鲜 果蔬 粮油 菜场 净菜',
  'red-pepper': '辣椒 蔬菜 生鲜 川菜 调料 果蔬',
  banana: '香蕉 水果 鲜果 果蔬 生鲜 果汁',
  'watermelon-slice': '西瓜 水果 鲜果 冷饮 果汁 果蔬',
  dancer: '舞蹈 舞鞋 形体 芭蕾 培训 戏服',
  swimmer: '游泳 泳具 泳衣 体育 健身 户外',
  stair: '楼梯 建材 装修 木器 扶手 五金',
  ridges: '登山 户外 旅行 山货 土产 客栈',
  pebbles: '石头 奇石 石材 园林 水族 古玩',
  cloth: '布料 裁缝 窗帘 绸缎 纺织 服装',
  'night-boat': '渔船 渔具 海鲜 船票 水产 码头',
  'snow-umbrella': '雨伞 修伞 雨具 日用 百货 鞋帽',
  horse: '马具 马术 皮具 牧场 草料 骑行',
  'long-coat': '大衣 裁缝 服装 西服 呢料 干洗',
  'phone-off': '电话 通讯 话吧 电器 维修 充值',
  tulip: '鲜花 花店 花卉 园艺 花束 种子',
  runner: '跑步 运动 跑鞋 体育 健身 户外',
  wave: '海浪 冲浪 海鲜 泳具 客栈 码头',
}

/** The shop names of a street: from the words typed, from the sample's own trade, or from what an upload is called. */
export function streetBook(font: GlyphFont, inputs: ToolInputValues, fallback: string): NameBook {
  const typed = parseWords(inputs.words ?? '')
  const image = getToolImage(inputs.subject)
  const [subject, ...extra] = typed.length ? typed : parseWords(TRADES[image?.key.replace('sample:', '') ?? ''] ?? fallback)
  const book = buildNameBook(font, subject, extra, 24)
  // A typed word that is a shop already takes no second ending: 咖啡馆, not 咖啡馆馆.
  for (const [length, names] of book.byLength) book.byLength.set(length, names.filter((name) => !/([店铺坊屋行馆摊社庄号城部])\1/.test(name)))
  return book
}

/** Every word the samples put on signs. */
export const tradeWords = () => Object.values(TRADES).flatMap(parseWords)

export interface Scene {
  request: ToolRunRequest
  subject?: ResolvedSubject
  book: NameBook
  /** What the signs cover: the page, or with a lockup on it the band beside that, out to the three edges away from it. */
  area: Rect
  /** Where the subject stands. */
  room: Rect
}

/** The subject's cut-out as `#sw-cut`, in photo pixels. */
export function cutDefs(subject: ResolvedSubject) {
  const { image } = subject
  return `<image id="sw-img" width="${image.width}" height="${image.height}" preserveAspectRatio="none" href="${subject.href}" /><clipPath id="sw-subject" clipPathUnits="userSpaceOnUse"><path clip-rule="evenodd" d="${subject.path}" /></clipPath><g id="sw-cut" clip-path="url(#sw-subject)"><use href="#sw-img" /></g>`
}

/** The subject's box at the largest size that fits `w` by `h`, its foot or its middle at a point of the page. */
export function stand(subject: ResolvedSubject, w: number, h: number, cx: number, y: number, by: 'foot' | 'middle') {
  const { bbox } = subject.mask
  const k = subject.scale
  const scale = Math.min(w / (bbox.w * k), h / (bbox.h * k))
  const box = { w: bbox.w * k * scale, h: bbox.h * k * scale }
  const top = by === 'foot' ? y - box.h : y - box.h / 2
  const left = cx - box.w / 2
  return { ...box, x: left, y: top, transform: `translate(${fmt(left - bbox.x * k * scale)} ${fmt(top - bbox.y * k * scale)}) scale(${fmt(scale, 5)})` }
}

/** The finished page: the signs, kept to their area, with the subject over them. */
export function finish({ request, subject, book, area }: Scene, signs: Drawn, front: string, inBand: boolean, defs = ''): Omit<ToolOutput, 'svg'> & { defs: string; body: string } {
  const { canvas } = request
  const { x, y, w, h } = area
  return {
    defs: `${signs.defs}${defs}${subject ? cutDefs(subject) : ''}<clipPath id="sw-area"><rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" /></clipPath>`,
    body: `<g clip-path="url(#sw-area)">${signs.body}</g>${front}`,
    width: canvas.width,
    height: canvas.height,
    inBand: inBand ? true : undefined,
    stats: { ...signs.stats, names: [...book.byLength.values()].reduce((sum, list) => sum + list.length, 0), missingImage: subject ? 0 : 1 },
  }
}

export const signFont = () => getGlyphFont('noto')

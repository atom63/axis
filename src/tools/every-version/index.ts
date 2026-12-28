import { loadVoice, VOICES, voiceOf } from '../data-chart/type'
import { photoPalettes } from '../image/palettes'
import { contrast, fmt, pictureSvg } from '../pieces/draw'
import { PALETTE_PARAMETER } from '../request'
import { mix } from '../sign-wall/colours'
import type { ToolDefinition, ToolOutput, ToolRunRequest } from '../types'
import { pileOf, type Placed } from './sheets'

/*
 * One copy laid out up to a hundred times, all of it printed on one sheet: the versions before the last in ink over
 * each other, the last one left open in them. Opened, the same print is the pile of sheets it was made from.
 */

const COUNT = 'version.count'
const INK = 'version.ink'
const COVER = 'version.cover'
const INKS = 'version.inks'
const OPEN = 'version.open'
const FACE = 'version.face'

const MOST = 100
/** The margins that a version may have, and the paper left bare round the print, shares of the short side: their type ends at
 *  different lines, so the print has a worn edge and not a frame. */
const MARGINS = [0.05, 0.06, 0.07]
const BARE = 0.036
/** How the opened pile is seen: turned, then pressed flat, and how high it stands for the page's height. */
const TURN = (-32 * Math.PI) / 180
const FLAT = 0.56
const TALL = 0.95
/** How much of the page an opened pile fills. */
const FILLS = 0.92
/** The least contrast of the last version while there is little under it, and the sheets that take over from it. */
const READS = 3
const UNDER = 60
/** The ink an old version keeps, and what is left of the rest with every sheet on top of it. */
const FADED = 0.16
const NEWER = 0.86
/** The ink of a sheet in the pile, and how much paper each one is. */
const PILED = 0.5
const VEIL = 0.07

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** The least share of ink on the paper that its own colour reads on. */
function leastCover(paper: string, ink: string) {
  for (let share = 0; share < 0.95; share += 0.05) if (contrast(mix(paper, ink, share), paper) >= READS) return share
  return 0.95
}

function render(request: ToolRunRequest): ToolOutput {
  const { canvas: { width, height }, palette: { background, ink, accent, secondary }, parameters, inputs, seed } = request
  const number = (id: string, fallback: number) => Number(parameters[id] ?? fallback)
  const count = Math.min(MOST, Math.max(1, Math.round(number(COUNT, MOST))))
  const open = Math.min(1, Math.max(0, number(OPEN, 0)))
  const strength = number(INK, 0.3)
  const page = { x: 0, y: 0, w: width, h: height }
  const copy = { title: inputs.title ?? '', text: inputs.text ?? '', facts: inputs.facts ?? '' }
  const short = Math.min(width, height)
  const bare = short * BARE
  const { sheets, units, defs: shared } = pileOf(voiceOf(parameters[FACE]), copy, seed, count, page, MARGINS.map((margin) => short * margin))
  const other = parameters[INKS] === 'two' ? [accent, secondary].find((color) => color && color !== ink && contrast(color, background) > 1.2) ?? ink : ink

  // Lying flat every sheet is the page itself. Opening turns and flattens them all alike and lifts each off the last.
  const angle = TURN * open
  const flat = lerp(1, FLAT, open)
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const lift = count > 1 ? (height * TALL * open) / (count - 1) : 0
  const wide = width * cos + height * Math.abs(sin)
  const high = (width * Math.abs(sin) + height * cos) * flat + lift * (count - 1)
  // On its way too, no corner leaves the page.
  const scale = lerp(1, FILLS, open) * Math.min(width / wide, height / high)
  const matrix = (at: number) => {
    const [a, b, c, d] = [cos * scale, sin * flat * scale, -sin * scale, cos * flat * scale]
    const y = height / 2 + ((count - 1) / 2 - at) * lift * scale
    return `matrix(${[a, b, c, d].map((value) => Number(value.toFixed(5))).join(' ')} ${fmt(width / 2 - (a * width + c * height) / 2)} ${fmt(y - (b * width + d * height) / 2)})`
  }
  const type = (sheet: Placed[]) => sheet.map(({ unit, x, y, k }) => `<use href="#${unit.id}" transform="translate(${fmt(x)} ${fmt(y)}) scale(${Number(k.toFixed(5))})" />`).join('')

  const paper = (paint: string) => `<rect x="${fmt(bare)}" y="${fmt(bare)}" width="${fmt(width - bare * 2)}" height="${fmt(height - bare * 2)}" ${paint} />`

  const under = sheets.slice(0, -1).map((sheet, i) => {
    // The newest ones are the strongest, and each fades as more go over it. Some had more ink than others from the
    // start; the golden ratio spreads those evenly.
    const own = strength * lerp(0.6, 1.4, (i * 0.618034) % 1) * (FADED + (1 - FADED) * NEWER ** (count - 2 - i))
    return `<g transform="${matrix(i)}" fill="${i % 2 ? other : ink}" fill-opacity="${fmt(Math.min(1, lerp(own, PILED * lerp(0.6, 1.4, (i * 0.618034) % 1), open)))}">${open > 0 ? paper(`fill="${background}" fill-opacity="${fmt(VEIL * open)}"`) : ''}${type(sheet)}</g>`
  })
  const least = lerp(leastCover(background, ink), 0, Math.min(1, (count - 1) / UNDER))
  const cover = lerp(Math.max(number(COVER, 0.3), least), 1, open)
  const last = `<g transform="${matrix(count - 1)}">${paper(`fill="${ink}" fill-opacity="${fmt(cover)}"`)}<g fill="${background}">${type(sheets[count - 1])}</g></g>`
  const defs = shared + units.map(({ id, d, uses }) => (uses ? `<g id="${id}">${uses}</g>` : `<path id="${id}" d="${d}" />`)).join('')
  const svg = pictureSvg(request, 'Every Version', defs, [...under, last].join('\n'))
  return { svg, width, height, stats: { versions: count, texts: sheets[count - 1].length, svgBytes: svg.length } }
}

const BIRDS = { title: 'Birds Leave Early', text: 'The field is empty by six. Bring a coat, stand by the fence and count what is left on the wire.', facts: 'Morning Walk\nSat 13 March / 05:40\nNorth Gate\nSheet #' }

export const everyVersionTool: ToolDefinition = {
  id: 'every-version',
  name: '每一版 Every Version',
  description: '同一份文案排上一百版，全部叠印在一张纸上，最后一版留白。也可以把这叠纸拆开看。',
  engineVersion: 'every-version@1',
  canvas: { width: 1600, height: 2000 },
  prepareFor: (parameters, loadAsset, inputs = {}) => loadVoice(voiceOf(parameters[FACE]), [inputs.title ?? '', inputs.text ?? '', ...(inputs.facts ?? '').split('\n'), '0123456789'], loadAsset),
  inputs: [
    { id: 'title', kind: 'text', label: '标题 Title', defaultValue: BIRDS.title, minLength: 1, maxLength: 48 },
    { id: 'text', kind: 'text', label: '正文 Text', defaultValue: BIRDS.text, minLength: 0, maxLength: 240, multiline: true },
    { id: 'facts', kind: 'text', label: '小字（一行一块，/ 换行，# 是第几版）Small type', defaultValue: BIRDS.facts, minLength: 0, maxLength: 200, multiline: true },
  ],
  parameters: [
    { id: COUNT, kind: 'range', label: '版数 Versions', hint: '排了多少版，最上面留白的是最后一版。往回推就能看到前面的某一版。', min: 1, max: MOST, step: 1, defaultValue: MOST },
    { id: OPEN, kind: 'range', label: '拆开 Open', hint: '0 是全部印在一张纸上，1 是把每一版拆成一叠纸。', min: 0, max: 1, step: 0.01, defaultValue: 0 },
    { id: INK, kind: 'range', label: '墨量 Ink', hint: '前面每一版印得多浓。', min: 0.04, max: 0.8, step: 0.01, defaultValue: 0.5 },
    { id: COVER, kind: 'range', label: '底墨 Cover', hint: '最后一版带的一层满版墨，越浓留白的字越清楚，前面的版本越淡。', min: 0, max: 0.95, step: 0.01, defaultValue: 0.3 },
    { id: INKS, kind: 'select', label: '油墨 Inks', options: ['one', 'two'], optionLabels: { one: '一色 One', two: '两色 Two' }, defaultValue: 'one' },
    { id: FACE, kind: 'select', label: '字体 Typeface', options: Object.keys(VOICES), optionLabels: Object.fromEntries(Object.entries(VOICES).map(([id, { label }]) => [id, label])), defaultValue: 'sans' },
    { id: PALETTE_PARAMETER, kind: 'select', label: '配色 Palette', options: photoPalettes.map((preset) => preset.id), optionLabels: Object.fromEntries(photoPalettes.map((preset) => [preset.id, preset.label])), defaultValue: 'ref-white-red' },
  ],
  palettes: photoPalettes,
  presets: [
    { id: 'birds', label: 'Birds Leave Early 叠印', inputs: BIRDS, parameters: {} },
    { id: 'pile', label: 'Birds Leave Early 拆开', inputs: BIRDS, parameters: { [OPEN]: 1 } },
    { id: 'tide', label: '退潮以后 两色', inputs: { title: '退潮 以后', text: '鞋留在台阶上，往灯塔的方向走。水退到哪里，路就到哪里，天黑之前回来。', facts: '海边散步\n十月四日 / 16:20\n东码头\n第 # 版' }, parameters: { [INKS]: 'two', [PALETTE_PARAMETER]: 'ref-white-violet-pink' } },
    { id: 'night', label: 'Leave the Light On 夜里', inputs: { title: 'Leave the Light On', text: 'Someone is still working on the second floor. We keep the door open until the last page is dry.', facts: 'Open Studio\nThu 9 May / 20:00 to late\nMill Lane 4\n# of 100' }, parameters: { [FACE]: 'serif', [PALETTE_PARAMETER]: 'ref-forest-lemon' } },
  ],
  ratios: ['4:5', '3:4', '1:1', '9:16', '16:9'],
  loopDefault: { parameterId: OPEN, to: 1 },
  run: render,
  summarize: (stats) => [{ label: 'versions', value: String(stats.versions ?? 0) }],
}

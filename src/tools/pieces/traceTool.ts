import { photoPalettes } from '../image/palettes'
import { getToolImage, loadSampleInputs } from '../image/store'
import { rgbaHref } from '../photo-print/png'
import { PALETTE_PARAMETER } from '../request'
import { toolRng } from '../seed'
import type { ToolDefinition, ToolOutput, ToolRunRequest } from '../types'
import { cast, fmt, pictureSvg, shadowRoom, type Box } from './draw'
import { BEHIND, PLACES, TRACE_TALL } from './places'
import { traceEdge, TILE, traceGrain, traceMarks, traceMilk, traceWear } from './trace'

const MILK = 'trace.milk'
const SOFT = 'trace.soft'
const MARKS = 'trace.marks'
const WEAR = 'trace.wear'
const TONE = 'trace.tone'

/** What the milk does to the page: the greys lower white as much as they lift black, as a sheet does with no light behind it. */
const TONES = { grey: '#8f928c', green: '#7e8677', warm: '#a99c80', blue: '#8490a0', white: '#f1f2ef' } as const

/** How uneven the pulp is, 0 to 1: enough to see that it is paper. */
const CLOUDED = 0.6

/** How wide a sheet on its own is, page px. */
const WIDE = 1600
let grain: string | undefined

const channels = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)) as [number, number, number]

function render(request: ToolRunRequest): ToolOutput {
  const { canvas, palette, parameters, place, seed, seedBlend } = request
  const { width, height, content } = canvas
  const number = (id: string, fallback: number, least: number, most: number) => Math.min(most, Math.max(least, Number(parameters[id] ?? fallback)))
  const tone = TONES[parameters[TONE] as keyof typeof TONES] ?? TONES.grey

  // On a page it is cut to its frame, and its scratches and its pulp keep their size however large it is.
  const cut = place?.w && place.h ? { w: place.w, h: place.h } : { w: WIDE, h: WIDE * number(TRACE_TALL, 1.25, 0.2, 3) }
  const s = Math.min(content.w / cut.w, content.h / cut.h)
  const box: Box = { x: content.x + (content.w - cut.w * s) / 2, y: content.y + (content.h - cut.h * s) / 2, w: cut.w * s, h: cut.h * s }
  const rng = toolRng(seed, seedBlend, (value) => value * 6151 + 73)
  const haze = number(MILK, 0.5, 0, 1)
  const wear = number(WEAR, 0, 0, 1)
  // Where ink came off, the page's ground shows through the haze.
  const ground = channels(palette.background)
  const bare = channels(tone).map((value, i) => Math.round(value * 0.55 + ground[i] * 0.45)) as [number, number, number]
  const milk = traceMilk({ ...cut, milk: haze, cloud: CLOUDED }, channels(tone), Math.floor(rng.next() * 1e6))
  const marks = traceMarks(cut.w, cut.h, number(MARKS, 0.3, 0, 1), rng)
  // Turned and moved another way on every sheet, so tiles on two of them never add up, nor show their own rows.
  const laid = `translate(${fmt(rng.next() * TILE * s)} ${fmt(rng.next() * TILE * s)}) rotate(${fmt(rng.next() * 360)})`
  const blur = number(SOFT, 5, 0, 30) * s

  const [x, y, w, h] = [box.x, box.y, box.w, box.h].map(fmt)
  const rect = `x="${x}" y="${y}" width="${w}" height="${h}"`
  const d = traceEdge(box, 1.8 * s, rng)
  const all = `x="0" y="0" width="${width}" height="${height}"`
  // On a page the page itself is drawn through it; alone, a photo lies under it.
  const photo = place ? undefined : getToolImage(BEHIND)
  const fits = photo && Math.max(width / photo.width, height / photo.height)
  const behind = photo && fits ? `<image x="${fmt((width - photo.width * fits) / 2)}" y="${fmt((height - photo.height * fits) / 2)}" width="${fmt(photo.width * fits)}" height="${fmt(photo.height * fits)}" href="${photo.href}" />` : ''
  const tile = (id: string, href: string) => `<pattern id="${id}" patternUnits="userSpaceOnUse" patternTransform="${laid}" width="${fmt(TILE * s)}" height="${fmt(TILE * s)}"><image width="${fmt(TILE * s)}" height="${fmt(TILE * s)}" href="${href}" /></pattern>`
  const defs = `<clipPath id="cut"><path d="${d}" /></clipPath><filter id="thin" filterUnits="userSpaceOnUse" ${all}><feGaussianBlur stdDeviation="${fmt(0.6 * s)}" /></filter><mask id="edge" maskUnits="userSpaceOnUse" ${all}><path d="${d}" fill="#fff" filter="url(#thin)" /></mask><mask id="beside" maskUnits="userSpaceOnUse" ${all}><rect width="100%" height="100%" fill="#fff" /><path d="${d}" fill="#000" filter="url(#thin)" /></mask>${cast('lies', place?.turn ?? 0, { by: 5 * s, soft: 8 * s, dark: 0.2 })}${tile('grain', (grain ??= rgbaHref(traceGrain())))}${wear > 0 ? tile('wear', rgbaHref(traceWear(wear, bare))) : ''}${behind && blur > 0.05 ? `<filter id="soft" filterUnits="userSpaceOnUse" ${all}><feGaussianBlur stdDeviation="${fmt(blur)}" /></filter>` : ''}`
  const under = behind && `${behind}<g clip-path="url(#cut)"><g${blur > 0.05 ? ' filter="url(#soft)"' : ''}>${behind}</g></g>`
  // It is thin and lies flat: a light shadow, and a clean cut with no line along it. A line and a dark rim make it glass, and an edge that fades makes it fog.
  const body = `${under}<g mask="url(#beside)">${shadowRoom(all)}<path d="${d}" filter="url(#lies)" /></g>
<g mask="url(#edge)">${wear > 0 ? `<rect ${rect} fill="url(#wear)" />` : ''}<image ${rect} preserveAspectRatio="none" href="${rgbaHref(milk)}" /><rect ${rect} fill="url(#grain)" opacity="${fmt(0.4 + 0.6 * CLOUDED)}" /><g transform="translate(${x} ${y}) scale(${Number(s.toFixed(5))})">${marks}</g></g>`
  const svg = pictureSvg(request, 'Tracing paper', defs, body)
  return { svg, width, height, ink: box, backdrop: { d, blur }, stats: { svgBytes: svg.length } }
}

export const traceTool: ToolDefinition = {
  id: 'tracing-paper',
  name: '硫酸纸 Tracing Paper',
  description: '一张硫酸纸盖住整个画面。压在它下面的变灰变糊，放在它上面的像印在纸面上，叠几张就有几层深浅。',
  engineVersion: 'tracing-paper@1',
  canvas: { width: 1600, height: 2000, marginRatio: 0.08 },
  inkOnly: true,
  prepareFor: (_parameters, loadAsset) => loadSampleInputs({ behind: BEHIND }, loadAsset),
  inputs: [],
  parameters: [
    { id: TONE, kind: 'select', label: '纸色 Stock', options: Object.keys(TONES), optionLabels: { grey: '灰 Grey', green: '灰绿 Grey green', warm: '旧黄 Aged', blue: '灰蓝 Grey blue', white: '白 White' }, defaultValue: 'grey' },
    { id: MILK, kind: 'range', label: '雾度 Haze', hint: '往右，下面的画面被遮得更多。', min: 0, max: 1, step: 0.02, defaultValue: 0.5 },
    { id: SOFT, kind: 'range', label: '模糊 Softness', hint: '纸下面的画面有多糊。纸离画面越远越糊。', min: 0, max: 30, step: 0.5, defaultValue: 5 },
    { id: MARKS, kind: 'range', label: '划痕 Scratches', hint: '划痕、纤维和灰。', min: 0, max: 1, step: 0.05, defaultValue: 0.3 },
    { id: WEAR, kind: 'range', label: '掉墨 Ink wear', hint: '纸下面的墨磨掉了多少。要让最上面的字也旧，就在最上面再盖一张薄的。', min: 0, max: 1, step: 0.05, defaultValue: 0 },
    { id: TRACE_TALL, kind: 'range', label: '高宽比 Proportion', hint: '高是宽的几倍。放到画面上以后由框决定。', min: 0.4, max: 2, step: 0.05, defaultValue: 1.25 },
    { id: PALETTE_PARAMETER, kind: 'select', label: '配色 Palette', hint: '只有底色跟着变，纸有自己的颜色。', options: photoPalettes.map((item) => item.id), optionLabels: Object.fromEntries(photoPalettes.map((item) => [item.id, item.label])), defaultValue: 'studio-white' },
  ],
  palettes: photoPalettes,
  presets: [
    { id: 'grey', label: '灰', inputs: {}, parameters: {} },
    { id: 'top', label: '薄薄一层', inputs: {}, parameters: { [MILK]: 0.2, [SOFT]: 1.5, [MARKS]: 0.6, [WEAR]: 0.5 } },
    { id: 'deep', label: '隔得很远', inputs: {}, parameters: { [TONE]: 'green', [MILK]: 0.62, [SOFT]: 14 } },
    { id: 'aged', label: '旧图纸', inputs: {}, parameters: { [TONE]: 'warm', [MILK]: 0.56, [SOFT]: 4, [MARKS]: 0.8, [WEAR]: 0.6 } },
    { id: 'white', label: '新的白纸', inputs: {}, parameters: { [TONE]: 'white', [MILK]: 0.6, [SOFT]: 6, [MARKS]: 0.05 } },
  ],
  piece: PLACES['tracing-paper'],
  run: render,
  summarize: (stats) => [{ label: 'svg', value: `${Math.round((stats.svgBytes ?? 0) / 1024)} KB` }],
}

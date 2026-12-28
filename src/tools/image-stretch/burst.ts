import type { ParameterDefinition } from '../../engine/parameterSchema'
import type { ResolvedSubject } from '../mask'
import type { ToolCanvas, ToolLoop, ToolOutput, ToolPreset, ToolRunRequest } from '../types'
import { createOccupancy, stampRect, stampSubject } from '../occupancy'
import { colourAt, cutDefs, FORM, fmt, num, page, photoStats, solidAt, subjectBox } from './art'

/* The colours of the subject's edge run out from it to every side of the page, and the subject stays whole on top. */

const form = 'burst'

export const PARAMETERS: ParameterDefinition[] = [
  { id: 'burst.reach', form, kind: 'range', label: '放射长度 Reach', hint: '颜色从主体边缘射出去多远。1 是铺满画面。', min: 0, max: 1, step: 0.01, defaultValue: 1 },
  { id: 'burst.size', form, kind: 'range', label: '主体大小 Size', hint: '主体占画面多大。', min: 0.2, max: 1, step: 0.01, defaultValue: 0.62 },
  { id: 'burst.twist', form, kind: 'range', label: '旋转 Twist', hint: '射线往外走时转过多少。0 是直的，两边是相反的方向。', min: -1, max: 1, step: 0.05, defaultValue: 0 },
  { id: 'burst.depth', form, kind: 'range', label: '取色深度 Depth', hint: '颜色取自边缘往里多深。贴着边取的是轮廓色，往里取的是主体上的花纹。', min: 0.02, max: 0.5, step: 0.01, defaultValue: 0.04 },
  { id: 'burst.rays', form, kind: 'range', label: '射线数 Rays', hint: '少 = 大块色带，多 = 细密的射线。', min: 24, max: 960, step: 8, defaultValue: 800 },
]

export const LOOP: ToolLoop = { parameterId: 'burst.reach', to: 0 }

export const PRESETS: ToolPreset[] = [
  { id: 'burst-donut', label: '放射 · 甜甜圈', inputs: { subject: 'sample:donut' }, parameters: { [FORM]: 'burst', 'palette.preset': 'studio-white' } },
  { id: 'burst-melon', label: '放射 · 西瓜', inputs: { subject: 'sample:watermelon-slice' }, parameters: { [FORM]: 'burst', 'burst.twist': 0.35, 'burst.size': 0.7, 'palette.preset': 'studio-white' } },
]

/** The subject's colour a little way in from its edge, in each of `count` directions from a point. */
export function edgeAround(subject: ResolvedSubject, cx: number, cy: number, count: number, depth: number) {
  const box = subjectBox(subject)
  const far = Math.hypot(Math.max(cx - box.x, box.x + box.w - cx), Math.max(cy - box.y, box.y + box.h - cy))
  const step = Math.max(1, subject.scale / 2)
  const met = Array.from({ length: count }, (_, ray) => {
    const angle = (ray / count) * Math.PI * 2
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    const solid = (r: number) => solidAt(subject, cx + cos * r, cy + sin * r)
    let edge = far
    while (edge > 0 && !solid(edge)) edge -= step
    if (edge <= 0) return undefined
    // A thin part is left again before the depth asked for: its colour is the one half way through it.
    let through = 0
    while (through < edge * depth * 2 && solid(edge - through)) through += step
    const at = edge - Math.min(edge * depth, through / 2)
    return colourAt(subject, cx + cos * at, cy + sin * at)
  })
  // Where the subject is not met at all, the colours on both sides of the hollow run into each other.
  return met.map((own, ray) => {
    if (own || !met.some(Boolean)) return own
    let [before, after] = [1, 1]
    while (!met[(ray - before + count * 2) % count]) before += 1
    while (!met[(ray + after) % count]) after += 1
    const [from, to] = [met[(ray - before + count * 2) % count]!, met[(ray + after) % count]!]
    const share = before / (before + after)
    return mixHex(from, to, share)
  })
}

function mixHex(from: string, to: string, share: number) {
  const channel = (at: number) => {
    const [a, b] = [from, to].map((colour) => parseInt(colour.slice(at, at + 2), 16))
    return Math.round(a + (b - a) * share).toString(16).padStart(2, '0')
  }
  return `#${channel(1)}${channel(3)}${channel(5)}`
}

/** The disc of rays, `radius` px about the middle. */
function stampDisc(canvas: ToolCanvas, cx: number, cy: number, radius: number) {
  const occupancy = createOccupancy(canvas.width, canvas.height)
  const { cell } = occupancy
  for (let y = cell / 2; y < canvas.height; y += cell) {
    const half = Math.sqrt(Math.max(0, radius * radius - (y - cy) ** 2))
    if (half > 0) stampRect(occupancy, cx - half, y - cell / 4, half * 2, cell / 2)
  }
  return occupancy
}

export function draw(request: ToolRunRequest, subject: ResolvedSubject): ToolOutput {
  const { canvas, parameters } = request
  const { width: W, height: H, content } = canvas
  const box = subjectBox(subject)
  const size = num(parameters['burst.size'], 0.62)
  const scale = Math.min((W * size) / box.w, (H * size) / box.h)
  const [ox, oy] = [box.x + box.w / 2, box.y + box.h / 2]
  const [cx, cy] = [content.x + content.w / 2, content.y + content.h / 2]
  const rays = Math.round(num(parameters['burst.rays'], 800))
  const reach = Math.min(1, Math.max(0, num(parameters['burst.reach'], 1)))
  const twist = num(parameters['burst.twist'], 0) * Math.PI * 0.5
  const depth = num(parameters['burst.depth'], 0.04)
  const edges = edgeAround(subject, ox, oy, rays, depth)
  const far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) * 1.01
  const bends = twist === 0 ? 1 : 14
  const wedge = (middle: number, half: number, colour: string) => {
    // It starts from the middle, behind the subject, so a hollow in the outline is filled as well, and grows as one disc.
    // A broad one is flat at its end, so it runs on until the flat clears the corner.
    const end = (far * reach) / Math.cos(half)
    const side = (way: 1 | -1) =>
      Array.from({ length: bends }, (_, bend) => {
        const r = bends === 1 ? end : (end * (bend + 1)) / bends
        const turned = middle + way * half + (twist * r) / far
        return `${fmt(cx + Math.cos(turned) * r, 1)} ${fmt(cy + Math.sin(turned) * r, 1)}`
      })
    return `<path d="M${fmt(cx, 1)} ${fmt(cy, 1)}L${[...side(-1), ...side(1).reverse()].join('L')}Z" fill="${colour}" />`
  }
  const turn = (Math.PI * 2) / rays
  const drawn: string[] = []
  if (reach > 0) {
    // Shown small, thin rays let the ground through between them, so broad ones of the same colours lie underneath.
    const broad = rays > 120 ? 8 : 0
    for (let ray = 0; broad && ray < rays; ray += broad) if (edges[ray]) drawn.push(wedge((ray + (broad - 1) / 2) * turn, turn * broad * 0.55, edges[ray]!))
    // A hair wider than its share, so two rays meet without a line between them.
    edges.forEach((colour, ray) => colour && drawn.push(wedge(ray * turn, turn * 0.6, colour)))
  }
  const svg = page(request, cutDefs(subject), `${drawn.join('')}\n<g transform="translate(${fmt(cx - ox * scale)} ${fmt(cy - oy * scale)}) scale(${fmt(scale, 5)})"><use href="#is-cut" /></g>`)
  const occupancy = stampDisc(canvas, cx, cy, far * reach)
  stampSubject(occupancy, subject, { x: cx - ox * scale, y: cy - oy * scale, s: scale })
  // The subject's own silhouette is only a part of the ink.
  delete occupancy.fine
  return { svg, width: W, height: H, occupancy, stats: { cells: rays, stretched: reach > 0 ? rays : 0, ...photoStats(subject, svg) } }
}

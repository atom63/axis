import { byteOf, colorsOf } from '../gradient/colors'
import { SHAPES, type Shape } from '../gradient/shapes'
import { croppedToolImage, cropKey } from '../image/crop'
import { SAMPLE_IMAGES } from '../image/store'
import type { RasterImage } from '../image/raster'
import { placeSubject } from '../image-stretch/engine'
import { resolveSubject } from '../mask'
import { blur, mapped, shareBelow } from '../photo-print/engine'
import { toolRng } from '../seed'
import type { ToolRunRequest } from '../types'

/** What every texture reads, once per unit (1/1200 of the short side at full detail). */
export interface Picture {
  w: number
  h: number
  /** Where its first unit lies on the page, so dots and cells stay in place when only a part is drawn. */
  ox: number
  oy: number
  /** Pixels a unit: 1, less for a small picture or a draft. */
  detail: number
  /** How much ink the place asks for, 0 to 1; on a dark ground the light is the ink. */
  tone: Float32Array
  /** 1 where the picture is. */
  there: Float32Array
  /** Its own colours, 0 to 1, three a place. */
  rgb: Float32Array
  /** How far the subject stands out of the page, units: round, and the further the wider it is. A whole picture has its light for this. */
  body: Float32Array
  alone: boolean
  /** The few colours that stand for all of it. */
  main: number[][]
  /** Its darkest and its lightest light. */
  ends: [number, number]
  onDark: boolean
  /** Fields made from it that the next drawing may ask for again, by name: see `kept` in `kinds.ts`. */
  made: Map<string, { by: unknown; value: unknown }>
}

const clamp = (value: number, low = 0, high = 1) => (value < low ? low : value > high ? high : value)

/** The photo at every unit, averaged where several of its pixels fall on one. */
function sample(photo: RasterImage, w: number, h: number, stand: { x: number; y: number; s: number }) {
  const rgb = new Float32Array(w * h * 3)
  const there = new Float32Array(w * h)
  const reach = Math.max(1, Math.round(1 / stand.s))
  const { data, width, height } = photo
  for (let y = 0; y < h; y += 1) {
    const top = (y + 0.5 - stand.y) / stand.s
    for (let x = 0; x < w; x += 1) {
      const left = (x + 0.5 - stand.x) / stand.s
      if (left < 0 || top < 0 || left >= width || top >= height) continue
      const [fx, fy] = [left - reach / 2, top - reach / 2]
      const [x0, y0] = [Math.floor(fx), Math.floor(fy)]
      const to = y * w + x
      let sum = 0
      let weight = 0
      for (let j = 0; j <= reach; j += 1) {
        const down = j === 0 ? 1 - (fy - y0) : j === reach ? fy - y0 : 1
        for (let i = 0; i <= reach; i += 1) {
          const share = down * (i === 0 ? 1 - (fx - x0) : i === reach ? fx - x0 : 1)
          const at = (clamp(y0 + j, 0, height - 1) * width + clamp(x0 + i, 0, width - 1)) * 4
          const alpha = (data[at + 3] / 255) * share
          for (let c = 0; c < 3; c += 1) rgb[to * 3 + c] += (data[at + c] / 255) * alpha
          sum += alpha
          weight += share
        }
      }
      if (sum) for (let c = 0; c < 3; c += 1) rgb[to * 3 + c] /= sum
      there[to] = weight ? sum / weight : 0
    }
  }
  return { rgb, there }
}

function gradientPixels(request: ToolRunRequest, shape: Shape, w: number, h: number) {
  const colors = colorsOf(request.palette)
  const unit = Math.min(w, h)
  const paint = SHAPES[shape]({ w, h, unit, place: { cos: 1, sin: 0, size: 1 }, grain: 0, colors, bend: 0.5, flow: 0, rng: toolRng(request.seed, request.seedBlend, (seed) => seed * 4409 + 31) })
  const rgb = new Float32Array(w * h * 3)
  const color = new Float32Array(3)
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    paint(color, (x - w / 2) / unit, (y - h / 2) / unit, x, y, 0)
    for (let c = 0; c < 3; c += 1) rgb[(y * w + x) * 3 + c] = byteOf(color[c]) / 255
  }
  return { rgb, there: new Float32Array(w * h).fill(1) }
}

/** A photo's colours as a printer would mix them: fuller, and not as dark. */
function vivid(rgb: Float32Array) {
  for (let i = 0; i < rgb.length; i += 3) {
    const own = 0.3 * rgb[i] + 0.59 * rgb[i + 1] + 0.11 * rgb[i + 2]
    const up = own + 0.09 * (1 - own) ** 2 * Math.min(1, own * 6)
    // Grey stays grey: only what has a colour gets more of it.
    const chroma = Math.max(rgb[i], rgb[i + 1], rgb[i + 2]) - Math.min(rgb[i], rgb[i + 1], rgb[i + 2])
    const more = 1 + 0.5 * Math.min(1, chroma * 4)
    for (let c = 0; c < 3; c += 1) rgb[i + c] = clamp(up + (rgb[i + c] - own) * more)
  }
}

/** A flat shape blown up like a balloon: a disc becomes half a ball, a stem half a pipe. Worked out on coarse squares. */
function inflated(there: Float32Array, w: number, h: number) {
  const step = Math.max(1, Math.round(Math.max(w, h) / 220))
  const [cols, rows] = [Math.ceil(w / step) + 2, Math.ceil(h / step) + 2]
  const inside = new Uint8Array(cols * rows)
  for (let y = 1; y < rows - 1; y += 1) for (let x = 1; x < cols - 1; x += 1) inside[y * cols + x] = there[Math.min(h - 1, (y - 1) * step + (step >> 1)) * w + Math.min(w - 1, (x - 1) * step + (step >> 1))] > 0.5 ? 1 : 0
  const up = new Float32Array(cols * rows)
  for (let round = 0; round < 160; round += 1) for (let y = 1; y < rows - 1; y += 1) for (let x = 1; x < cols - 1; x += 1) {
    const at = y * cols + x
    if (inside[at]) up[at] += 1.9 * ((up[at - 1] + up[at + 1] + up[at - cols] + up[at + cols] + 4) / 4 - up[at])
  }
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const [fx, fy] = [(x - (step >> 1)) / step + 1, (y - (step >> 1)) / step + 1]
    const [i, j] = [Math.floor(fx), Math.floor(fy)]
    const [u, v] = [fx - i, fy - j]
    const at = j * cols + i
    out[y * w + x] = step * Math.sqrt(Math.max(0, (up[at] * (1 - u) + up[at + 1] * u) * (1 - v) + (up[at + cols] * (1 - u) + up[at + cols + 1] * u) * v))
  }
  return blur(out, w, h, step)
}

/** The picture read last: another texture, weight, size or colour, and the next frame of a loop, are drawn from the same one. Nothing writes into it. */
let last: { from: unknown[]; picture: Picture } | undefined

export function readPicture(request: ToolRunRequest, source: string, w: number, h: number, detail: number, onDark: boolean): Picture | undefined {
  const { canvas, inputs } = request
  const unit = canvas.width / w
  let read: () => { rgb: Float32Array; there: Float32Array }
  let alone = false
  /** All it is made from. A photo and its cut-out are the same object for as long as they are the same picture. */
  let from: unknown[]
  if (source in SHAPES) {
    read = () => gradientPixels(request, source as Shape, w, h)
    from = [source, JSON.stringify([request.palette, request.seed, request.seedBlend])]
  } else {
    const photo = croppedToolImage(inputs.subject, inputs[cropKey('subject')])
    if (!photo) return undefined
    const scene = SAMPLE_IMAGES.find(({ key }) => key === inputs.subject)?.scene
    const found = source === 'whole' || (scene && source !== 'subject') ? undefined : resolveSubject(inputs, 'subject')
    const subject = found && found.mask.source !== 'full' ? found : undefined
    const whole = Math.max(canvas.width / photo.width, canvas.height / photo.height)
    const place = subject ? placeSubject(subject, canvas.content, 0) : { s: whole, x: (canvas.width - photo.width * whole) / 2, y: (canvas.height - photo.height * whole) / 2 }
    alone = !!subject
    from = [subject ?? photo, unit, place.x, place.y, place.s]
    read = () => {
      const got = sample(subject?.pixels ?? photo.pixels, w, h, { x: place.x / unit, y: place.y / unit, s: place.s / unit })
      if (!subject) return got
      const { mask, scale } = subject
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
        // Between the mask's pixels it is read smoothly, and the edge is drawn sharp again.
        const mx = clamp((x * unit + unit / 2 - place.x) / place.s / scale - 0.5, 0, mask.width - 1.001)
        const my = clamp((y * unit + unit / 2 - place.y) / place.s / scale - 0.5, 0, mask.height - 1.001)
        const [i, j] = [Math.floor(mx), Math.floor(my)]
        const at = j * mask.width + i
        const [u, v] = [mx - i, my - j]
        const a = (mask.alpha[at] * (1 - u) + mask.alpha[at + 1] * u) * (1 - v) + (mask.alpha[at + mask.width] * (1 - u) + mask.alpha[at + mask.width + 1] * u) * v
        got.there[y * w + x] *= clamp((a - 0.5) * 2.4 + 0.5)
      }
      return got
    }
  }
  from.push(w, h, detail, onDark)
  if (last && from.length === last.from.length && from.every((value, i) => value === last!.from[i])) return last.picture
  const { rgb, there } = read()
  if (!(source in SHAPES)) vivid(rgb)
  const n = w * h
  const lightness = new Float32Array(n)
  for (let i = 0; i < n; i += 1) lightness[i] = 0.3 * rgb[i * 3] + 0.59 * rgb[i * 3 + 1] + 0.11 * rgb[i * 3 + 2]
  const low = shareBelow(lightness, there, 0.015)
  const high = Math.max(low + 0.25, shareBelow(lightness, there, 0.985))
  const tone = new Float32Array(n)
  for (let i = 0; i < n; i += 1) {
    const level = clamp((lightness[i] - low) / (high - low))
    tone[i] = there[i] ? (onDark ? level : 1 - level) : 0
  }
  // Where a gradient is no more than its ground, the page is left alone.
  if (source in SHAPES) for (let i = 0; i < n; i += 1) there[i] = clamp((tone[i] - 0.09) * 30)
  // The colours a gradient was made of are the ones that stand for it.
  const main = source in SHAPES ? colorsOf(request.palette).stops.map((hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)).map(placed) : fewColors(rgb, there, 4)
  const body = alone ? inflated(there, w, h) : mapped(blur(tone, w, h, 14 * detail), (t) => t * 110 * detail)
  const picture: Picture = { w, h, ox: 0, oy: 0, detail, tone, there, rgb, body, alone, onDark, ends: [low, high], main, made: new Map() }
  last = { from, picture }
  return picture
}

/** A part of the picture, in units. */
export function partOf(picture: Picture, left: number, top: number, w: number, h: number): Picture {
  if (w === picture.w && h === picture.h) return picture
  const cut = (field: Float32Array, deep = 1) => {
    const out = new Float32Array(w * h * deep)
    for (let y = 0; y < h; y += 1) {
      const from = ((y + top) * picture.w + left) * deep
      out.set(field.subarray(from, from + w * deep), y * w * deep)
    }
    return out
  }
  return { ...picture, w, h, ox: left, oy: top, tone: cut(picture.tone), there: cut(picture.there), body: cut(picture.body), rgb: cut(picture.rgb, 3), made: new Map() }
}


/** A colour as its light and its hue, the hue counting more: a red in the shade and a glint on it stay with the red, and not with a green as dark. */
function apart(r: number, g: number, b: number) {
  const full = Math.max(r, g, b) - Math.min(r, g, b) + 0.12
  return [0.7 * (0.3 * r + 0.59 * g + 0.11 * b), (0.5 * (r - g)) / full, (0.35 * (b - (r + g) / 2)) / full]
}
const placed = (color: number[]) => [...color, ...apart(color[0], color[1], color[2])]
const gap = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2

/** Which of a few colours is the nearest. */
export function nearest(colors: number[][], r: number, g: number, b: number) {
  const [light, warm, blue] = apart(r, g, b)
  let best = 0
  let least = Infinity
  for (let k = 0; k < colors.length; k += 1) {
    const own = colors[k]
    const d = (light - own[3]) ** 2 + (warm - own[4]) ** 2 + (blue - own[5]) ** 2
    if (d < least) [least, best] = [d, k]
  }
  return best
}

/** A few colours that stand for all: red, green, blue, and where `apart` puts them. Begun with the ones furthest from each other, so the same picture gives the same ones. */
function fewColors(rgb: Float32Array, there: Float32Array, count: number) {
  const picked: number[] = []
  const step = Math.max(1, Math.floor(there.length / 9000))
  for (let i = 0; i < there.length; i += step) if (there[i] > 0.9) picked.push(i)
  if (!picked.length) return [[0.5, 0.5, 0.5, ...apart(0.5, 0.5, 0.5)]]
  const at = (i: number) => [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]]
  const mean = placed([0, 1, 2].map((c) => picked.reduce((sum, i) => sum + rgb[i * 3 + c], 0) / picked.length))
  const places = picked.map((i) => apart(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]))
  const far = places.map((place) => gap(place, mean.slice(3)))
  let centres: number[][] = []
  for (let k = 0; k < count; k += 1) {
    // Not the furthest of all, which is a glint or a speck.
    const order = [...far.keys()].sort((a, b) => far[b] - far[a] || a - b)
    centres.push(placed(at(picked[order[Math.floor(picked.length * 0.02)]])))
    const own = centres[k].slice(3)
    for (let i = 0; i < far.length; i += 1) far[i] = k ? Math.min(far[i], gap(places[i], own)) : gap(places[i], own)
  }
  for (let round = 0; round < 10; round += 1) {
    const sums = centres.map(() => [0, 0, 0, 0])
    for (const i of picked) {
      const to = sums[nearest(centres, rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2])]
      for (let c = 0; c < 3; c += 1) to[c] += rgb[i * 3 + c]
      to[3] += 1
    }
    centres = centres.map((own, k) => (sums[k][3] ? placed(sums[k].slice(0, 3).map((v) => v / sums[k][3])) : own))
  }
  return centres
}

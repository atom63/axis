import type { SheetGround } from './scene'

/* The colours a mockup takes from its cover: for its own parts, and for what it lies on or hangs on. */

type Lab = [number, number, number]

const light = (part: number) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)
const dark = (part: number) => (part <= 0.0031308 ? part * 12.92 : 1.055 * part ** (1 / 2.4) - 0.055)

/** sRGB, 0 to 1, in OKLab. */
function toLab(rgb: readonly number[]): Lab {
  const [r, g, b] = rgb.map(light)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}

function toHex([L, a, b]: Lab): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
  return `#${rgb.map((part) => Math.round(Math.min(1, Math.max(0, dark(Math.max(0, part)))) * 255).toString(16).padStart(2, '0')).join('')}`
}

const chroma = ([, a, b]: Lab) => Math.hypot(a, b)
const apart = (one: Lab, other: Lab) => Math.hypot(one[0] - other[0], one[1] - other[1], one[2] - other[2])

export interface CoverColors {
  /** What stands out on the cover, the most telling first; never fewer than three. */
  strong: string[]
  /** The colour most of it has. */
  main: string
}

/** How many of a cover's colours are offered. */
const OFFERED = 5
/** Closer than this, two colours would read as one. */
const APART = 0.13
/** What fills up a cover with fewer colours. */
const PLAIN = ['#f2ece0', '#17161a', '#8d8a86']

/** Reads them off a small picture of the cover, as RGBA bytes. */
export function coverColors(pixels: Uint8ClampedArray): CoverColors {
  const bins = new Map<string, { sum: Lab; count: number }>()
  for (let at = 0; at < pixels.length; at += 4) {
    const lab = toLab([pixels[at] / 255, pixels[at + 1] / 255, pixels[at + 2] / 255])
    const key = lab.map((part) => Math.round(part / 0.08)).join()
    const bin = bins.get(key) ?? { sum: [0, 0, 0], count: 0 }
    lab.forEach((part, index) => (bin.sum[index] += part))
    bin.count += 1
    bins.set(key, bin)
  }
  const found = [...bins.values()].map(({ sum, count }) => ({ lab: sum.map((part) => part / count) as Lab, count })).sort((a, b) => b.count - a.count)
  const total = pixels.length / 4
  // A speck says nothing about the cover, and a strong colour more than the ground it is on.
  const telling = found.filter(({ count }) => count / total > 0.004).sort((a, b) => Math.sqrt(b.count) * (0.03 + chroma(b.lab)) - Math.sqrt(a.count) * (0.03 + chroma(a.lab)))
  const chosen: Lab[] = []
  for (const { lab } of telling) if (chosen.length < OFFERED && chosen.every((other) => apart(other, lab) > APART)) chosen.push(lab)
  const strong = chosen.map(toHex)
  for (const color of PLAIN) if (strong.length < 3 && chosen.every((other) => apart(other, hexLab(color)) > APART)) strong.push(color)
  while (strong.length < 3) strong.push(PLAIN[strong.length % PLAIN.length])
  return { strong, main: found[0] ? toHex(found[0].lab) : PLAIN[0] }
}

const hexLab = (hex: string) => toLab([1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255))

interface Palette {
  id: string
  roles: { background: string; ink: string; accent: string }
}

/** The palette that suits a cover best: one whose ground or accent is its strongest colour, and that has its main one too. */
export function nearestPalette({ strong, main }: CoverColors, palettes: readonly Palette[]): string {
  const near = (color: string, { background, ink, accent }: Palette['roles']) => Math.min(...[background, ink, accent].map((role) => apart(hexLab(role), hexLab(color))))
  const off = ({ roles }: Palette) => 2 * near(strong[0], roles) + near(main, roles)
  return palettes.reduce((best, palette) => (off(palette) < off(best) ? palette : best)).id
}

/** A hue at this lightness and strength. */
function tuned([, a, b]: Lab, lightness: number, strength: number): string {
  const own = Math.hypot(a, b)
  const scale = own ? strength / own : 0
  return toHex([lightness, a * scale, b * scale])
}

/** What it lies on or hangs on. `auto` is quiet and has the cover's hue, and stands off from it. */
export function groundColor(ground: SheetGround, { strong, main }: CoverColors): string {
  const [cover, first] = [hexLab(main), hexLab(strong[0])]
  const hue = chroma(cover) > 0.03 ? cover : first
  const quiet = Math.min(chroma(hue), 0.05)
  if (ground === 'auto') return tuned(hue, cover[0] > 0.72 ? 0.68 : 0.82, quiet)
  if (ground === 'color') return tuned(first, Math.min(0.78, Math.max(0.6, first[0])), Math.min(chroma(first), 0.14))
  if (ground === 'deep') return tuned(hue, 0.32, Math.min(quiet, 0.045))
  return ground === 'paper' ? '#dcd6ca' : '#24232a'
}

/** The three colours a part is made of, when `first` is the one that was chosen: then the two that stand off from it most. */
export function pressedFrom(first: string, { strong }: CoverColors): [string, string, string] {
  const own = hexLab(first)
  const others = [...new Set([...strong, ...PLAIN.slice(0, 2)])].filter((color) => color !== first).sort((a, b) => apart(hexLab(b), own) - apart(hexLab(a), own))
  return [first, others[0], others[1]]
}

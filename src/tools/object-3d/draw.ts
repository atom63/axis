import { clamp, smooth, type Pixels } from '../pieces/relief'
import { reader, type Solid } from './solid'
import { seen, type View } from './view'

/*
 * A solid to pixels, without a graphics card, so that it is the same picture in the editor, in a film and on the
 * command line. A studio stands round it; where a mirrored ray meets the metal again, the metal shows in itself.
 */

type Vector = [number, number, number]
type Color = Vector

/* The studios: how bright it is in a direction. x is right, y up, z to the camera. */

const bentX = (x: number, y: number, z: number) => x + 0.08 * Math.sin(y * 5 + z * 3.1 + 0.7)
const bentY = (x: number, y: number, z: number) => y + 0.08 * Math.sin(z * 4.3 + x * 3.7)
const bentZ = (x: number, y: number, z: number) => z + 0.08 * Math.sin(x * 4.9 + y * 2.9)
type Room = (x: number, y: number, z: number) => number

/** A bright sky, a hard dark line, and a floor that catches light again. */
const horizon: Room = (rx, ry, rz) => {
  const x = bentX(rx, ry, rz)
  const y = bentY(rx, ry, rz) + x * 0.16
  const sky = 1 - 0.58 * smooth(0.08, 0.46, y) + 0.62 * smooth(0.52, 0.72, y) - 0.8 * smooth(0.8, 0.98, y)
  const ground = 0.015 + 0.5 * smooth(0.14, 0.58, -y) - 0.47 * smooth(0.62, 0.86, -y)
  return ground + (sky - ground) * smooth(-0.015, 0.03, y) + 0.9 * (1 - smooth(0.02, 0.07, Math.abs(y + 0.42 - x * 0.25)))
}

/** Two long boxes, and a small one above. */
const boxes: Room = (rx, ry, rz) => {
  const x = bentX(rx, ry, rz)
  const y = bentY(rx, ry, rz) + x * 0.16
  const wide = (1 - smooth(0.24, 0.3, Math.abs(x + 0.55))) * smooth(-0.5, -0.35, y)
  const slim = 1 - smooth(0.07, 0.1, Math.abs(x - 0.62))
  const top = smooth(0.62, 0.7, y) * (1 - smooth(0.9, 0.96, y))
  return 0.03 + 1.1 * wide + 0.9 * slim + 0.75 * top + 0.12 * smooth(-1, 0.8, y)
}

/** Many thin bands. */
const bands: Room = (rx, ry, rz) => {
  const x = bentX(rx, ry, rz)
  const y = bentY(rx, ry, rz) + x * 0.16
  return 0.04 + 1.02 * smooth(-0.1, 0.35, Math.sin(y * 13 + x * 4 + Math.sin(bentZ(rx, ry, rz) * 5) * 1.4)) * (0.45 + 0.55 * smooth(-0.9, 0.8, y))
}

/* The metals: how bright the studio is there, how flat the look on it (0 straight on, 1 along it), and the direction. */

type Metal = (light: number, edge: number, x: number, y: number, tint: Color) => Color
const mix = (a: number, b: number, t: number) => a + (b - a) * t

const chrome: Metal = (v) => [v * 1.08 * mix(0.93, 1, v), v * 1.08 * mix(0.96, 1, v), v * 1.08]
const black: Metal = (v, edge) => {
  const [body, rim] = [v ** 2.2 * 0.62 + 0.012, 0.35 * edge * v]
  return [body * 0.92 + rim, body * 0.95 + rim, body + rim]
}
const gold: Metal = (v) => {
  const [body, glint] = [smooth(0, 0.72, v), smooth(0.74, 1.1, v)]
  return [mix(0.1, 0.93, body) + 0.5 * glint, mix(0.035, 0.6, body) + 0.52 * glint, 0.2 * body + 0.5 * glint]
}
const oil: Metal = (v, edge, x, y) => {
  const plain = 0.16 + 0.35 * smooth(0.8, 1.2, v)
  return [0, 0.33, 0.62].map((at) => mix((0.5 + 0.5 * Math.cos(Math.PI * 2 * (at + 1.15 * edge + 0.22 * y + 0.18 * x + 0.35 * v))) * (0.12 + 0.95 * v), v, plain)) as Color
}
const colour: Metal = (v, _edge, _x, _y, tint) => tint.map((c) => mix(c * c * 0.1, c, smooth(0.02, 0.62, v)) + (1 - c) * 0.92 * smooth(0.72, 1.12, v)) as Color

/** What the thing is made of and the studio that suits it. */
export const LOOKS = {
  chrome: { label: '镀铬 Chrome', metal: chrome, room: horizon },
  soft: { label: '柔光铬 Studio chrome', metal: chrome, room: boxes },
  acid: { label: '条纹铬 Striped chrome', metal: chrome, room: bands },
  black: { label: '黑铬 Black chrome', metal: black, room: horizon },
  gold: { label: '金 Gold', metal: gold, room: horizon },
  oil: { label: '油膜 Oil film', metal: oil, room: horizon },
  colour: { label: '强调色 Accent', metal: colour, room: horizon },
} as const
export type Look = keyof typeof LOOKS

export interface Shot extends Omit<View, 'lean'> {
  look: Look
  /** #rrggbb, for the metal that takes a colour. */
  tint: string
}

/** The solid on clear ground. */
export function drawn(solid: Solid, { turn, tilt: degrees, look, tint: hex, width, height, fine }: Shot): Pixels {
  const { W, m, faces, meet } = seen([solid], { turn, tilt: degrees, width, height, fine })
  const { field } = solid

  const { from, band } = field
  const away = reader(field)
  const { metal, room } = LOOKS[look]
  const tint = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as Color
  const [ex, ey, ez] = [-from[0], -from[1], -from[2]]

  const met = new Float64Array(9)
  /** The colour of a face at a sample. */
  const shade = (k: number, sx: number, sy: number): Color => {
    meet(0, k, sx, sy, met)
    const [px, py, pz] = met
    let [, , , x, y, z] = met
    const [, , , , , , vx, vy, vz] = met
    let facing = x * vx + y * vy + z * vz
    // A soft normal can turn from us at the rim: bring it back to the side.
    if (facing > 0) {
      x -= 1.02 * facing * vx
      y -= 1.02 * facing * vy
      z -= 1.02 * facing * vz
      const long = Math.sqrt(x * x + y * y + z * z) || 1
      x /= long
      y /= long
      z /= long
      facing = x * vx + y * vy + z * vz
    }
    let [rx, ry, rz] = [vx - 2 * facing * x, vy - 2 * facing * y, vz - 2 * facing * z]
    const edge = (1 - Math.max(0, -facing)) ** 3
    const lift = band * 0.22
    const ox = px + x * lift
    const oy = py + y * lift
    const oz = pz + z * lift
    let dim = 1
    let gone = band * 0.1
    for (let step = 0; step < 40; step += 1) {
      const hx = ox + rx * gone
      const hy = oy + ry * gone
      const hz = oz + rz * gone
      if (Math.abs(hx) > ex || Math.abs(hy) > ey || Math.abs(hz) > ez) break
      const d = away(hx, hy, hz)
      if (d < band * 0.03) {
        // It meets the metal again: mirror it once more, a little darker.
        const e = band * 0.25
        const nx2 = away(hx + e, hy, hz) - away(hx - e, hy, hz)
        const ny2 = away(hx, hy + e, hz) - away(hx, hy - e, hz)
        const nz2 = away(hx, hy, hz + e) - away(hx, hy, hz - e)
        const size = nx2 * nx2 + ny2 * ny2 + nz2 * nz2 || 1
        const back = (2 * (rx * nx2 + ry * ny2 + rz * nz2)) / size
        rx -= back * nx2
        ry -= back * ny2
        rz -= back * nz2
        dim = 0.72
        break
      }
      gone += Math.max(d * 0.85, band * 0.06)
    }
    const [wx, wy, wz] = [m[0] * rx + m[1] * ry + m[2] * rz, m[3] * rx + m[4] * ry + m[5] * rz, m[6] * rx + m[7] * ry + m[8] * rz]
    const color = metal(clamp(room(wx, wy, wz) * dim, 0, 1.35), edge, wx, wy, tint)
    // Darker in the crooks, where little light gets in.
    const open = clamp(0.5 + away(px + x * band * 0.9, py + y * band * 0.9, pz + z * band * 0.9) / (band * 1.5))
    const light = mix(0.55, 1, open) * (dim < 1 ? 0.86 : 1)
    return [color[0] * light, color[1] * light, color[2] * light]
  }

  const out = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    let [red, green, blue, cover, lit] = [0, 0, 0, 0, 0]
    for (let j = 0; j < fine; j += 1) for (let i = 0; i < fine; i += 1) if (faces[(y * fine + j) * W + x * fine + i] >= 0) cover += 1
    if (!cover) continue
    const full = cover === fine * fine
    for (let j = 0; j < fine; j += 1) for (let i = 0; i < fine; i += 1) {
      // Away from the rim every other sample is enough.
      if (full && (i + j) % 2) continue
      const [sx, sy] = [x * fine + i, y * fine + j]
      const k = faces[sy * W + sx]
      if (k < 0) continue
      const color = shade(k, sx + 0.5, sy + 0.5)
      red += clamp(color[0])
      green += clamp(color[1])
      blue += clamp(color[2])
      lit += 1
    }
    const at = (y * width + x) * 4
    out[at] = Math.round(255 * (red / lit) ** 0.92)
    out[at + 1] = Math.round(255 * (green / lit) ** 0.92)
    out[at + 2] = Math.round(255 * (blue / lit) ** 0.92)
    out[at + 3] = Math.round((255 * cover) / (fine * fine))
  }
  return { width, height, data: out }
}

/*
 * Strokes in space to a closed solid: they melt into one field of distances, and the mesh is the surface of that field.
 * The field stays with the mesh, because the picture walks through it to find where the metal mirrors itself.
 */

/** A point of a stroke and how thick the stroke is there: x, y, z, radius. */
export type Knot = [number, number, number, number]
export type Stroke = Knot[]

export interface Strokes {
  strokes: Stroke[]
  /** How far off two strokes begin to run together. */
  melt: number
  /** Thicker than it is deep by this much, 1 is round. */
  flat: number
  /** How much of a ridge runs along a stroke: 2 is none, 1 is a blade. */
  ridge: number
}

export interface Field {
  data: Float32Array
  dim: [number, number, number]
  from: [number, number, number]
  cell: number
  /** Distances are kept up to this one. */
  band: number
}

export interface Solid {
  positions: Float32Array
  normals: Float32Array
  indices: Uint32Array
  field: Field
}

const AXES = [0, 1, 2] as const

/** The solid of these strokes. */
export function melted(strokes: Strokes, cells: number): Solid {
  const field = meltedField(strokes, cells)
  return { ...surface(field), field }
}

/** The distances to these strokes: the longer side seen from the front is 2 units, and the middle is at 0. */
export function meltedField({ strokes, melt: reach, flat, ridge }: Strokes, cells: number): Field {
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (const stroke of strokes) for (const knot of stroke) for (const k of AXES) {
    low[k] = Math.min(low[k], knot[k] - knot[3])
    high[k] = Math.max(high[k], knot[k] + knot[3])
  }
  const scale = 2 / Math.max(high[0] - low[0], high[1] - low[1])
  const cell = 2 / cells
  // What is thinner than the grid can hold would break up: a point ends there, and a bar stays as thick as that.
  const thin = (cell * 0.72) / Math.sqrt(Math.max(0.3, flat))
  // How much longer the ridged distance is than the larger of its two legs, by how long the other one is.
  const ridged = Float32Array.from({ length: 1026 }, (_, i) => (1 + (i / 1024) ** ridge) ** (1 / ridge))
  const bar = (cell * 1.2) / flat
  const melt = reach * scale
  const band = Math.max(melt, cell * 4, 0.05)
  const dim = AXES.map((k) => Math.ceil(((high[k] - low[k]) * scale + 2 * band + cell * 4) / cell) + 1) as Field['dim']
  const from = dim.map((n) => (-(n - 1) * cell) / 2) as Field['from']
  const [nx, ny] = dim
  const data = new Float32Array(dim[0] * dim[1] * dim[2]).fill(band)
  const near = new Float32Array(data.length).fill(band)
  const middle = AXES.map((k) => (low[k] + high[k]) / 2)

  for (const raw of strokes) {
    const whole = raw.map(([x, y, z, r]): Knot => [(x - middle[0]) * scale, (y - middle[1]) * scale, (z - middle[2]) * scale, r * scale])
    const holds = ([, , , r]: Knot) => r >= thin
    const tapers = whole[whole.length - 1][3] < cell * 0.01
    const start = tapers ? whole.findIndex(holds) : 0
    const end = tapers ? whole.findLastIndex(holds) + 1 : whole.length
    if (start < 0) continue
    const stroke = whole.slice(start, end).map(([x, y, z, r]): Knot => [x, y, z, tapers ? Math.max(thin, r) : Math.max(bar, r)])
    const first = [Infinity, Infinity, Infinity]
    const last = [-1, -1, -1]
    for (let at = 1; at < stroke.length; at += 1) {
      const a = stroke[at - 1]
      const b = stroke[at]
      const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const long = dx * dx + dy * dy + dz * dz || 1e-12
      const pad = Math.max(a[3], b[3]) + band
      const start = AXES.map((k) => Math.max(0, Math.floor((Math.min(a[k], b[k]) - (k === 2 ? pad * flat + cell : pad) - from[k]) / cell)))
      const end = AXES.map((k) => Math.min(dim[k] - 1, Math.ceil((Math.max(a[k], b[k]) + (k === 2 ? pad * flat + cell : pad) - from[k]) / cell)))
      for (const k of AXES) {
        first[k] = Math.min(first[k], start[k])
        last[k] = Math.max(last[k], end[k])
      }
      for (let l = start[2]; l <= end[2]; l += 1) {
        const z = from[2] + l * cell - a[2]
        for (let j = start[1]; j <= end[1]; j += 1) {
          const y = from[1] + j * cell - a[1]
          let i = (l * ny + j) * nx + start[0]
          for (let x = from[0] + start[0] * cell - a[0], n = start[0]; n <= end[0]; n += 1, x += cell, i += 1) {
            const along = (x * dx + y * dy + z * dz) / long
            const t = along < 0 ? 0 : along > 1 ? 1 : along
            const ex = x - t * dx
            const ey = y - t * dy
            const ez = (z - t * dz) / flat
            const aside = ex * ex + ey * ey
            const thick = a[3] + t * (b[3] - a[3])
            // The ridged distance is never the shorter one, so most of the grid is done here.
            const most = near[i] + thick
            if (aside + ez * ez >= most * most) continue
            const e = Math.sqrt(aside)
            const deep = Math.abs(ez)
            const more = e > deep ? e : deep
            const part = more ? ((e > deep ? deep : e) / more) * 1024 : 0
            const step = part | 0
            const away = more * (ridged[step] + (ridged[step + 1] - ridged[step]) * (part - step)) - thick
            if (away < near[i]) near[i] = away
          }
        }
      }
    }
    for (let l = first[2]; l <= last[2]; l += 1) for (let j = first[1]; j <= last[1]; j += 1) {
      for (let n = first[0], i = (l * ny + j) * nx + n; n <= last[0]; n += 1, i += 1) {
        const mine = near[i]
        if (mine >= band) continue
        const h = Math.max(0, 1 - Math.abs(data[i] - mine) / melt)
        data[i] = Math.min(data[i], mine) - (h * h * h * melt) / 6
        near[i] = band
      }
    }
  }
  return { data, dim, from, cell, band }
}

/** Reads a field at any place, between the points of its grid; outside the grid, at its edge. */
export function reader({ data, dim: [nx, ny, nz], from: [x0, y0, z0], cell }: Field) {
  const layer = nx * ny
  const [endX, endY, endZ] = [nx - 1.001, ny - 1.001, nz - 1.001]
  const per = 1 / cell
  // Called some ten million times a picture, so without a function or an array of its own.
  return (x: number, y: number, z: number) => {
    let u = (x - x0) * per
    let v = (y - y0) * per
    let w = (z - z0) * per
    u = u < 0 ? 0 : u > endX ? endX : u
    v = v < 0 ? 0 : v > endY ? endY : v
    w = w < 0 ? 0 : w > endZ ? endZ : w
    const i = u | 0
    const j = v | 0
    const l = w | 0
    u -= i
    v -= j
    w -= l
    const at = (l * ny + j) * nx + i
    const up = at + layer
    const a = (data[at] * (1 - u) + data[at + 1] * u) * (1 - v) + (data[at + nx] * (1 - u) + data[at + nx + 1] * u) * v
    const b = (data[up] * (1 - u) + data[up + 1] * u) * (1 - v) + (data[up + nx] * (1 - u) + data[up + nx + 1] * u) * v
    return a * (1 - w) + b * w
  }
}

const CORNERS = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]

/** Surface nets: one point in each cell that the surface goes through, one square across each edge that it cuts. */
export function surface(field: Field): Omit<Solid, 'field'> {
  const { data, dim: [nx, ny, nz], from, cell } = field
  const points: number[] = []
  const faces: number[] = []
  const id = new Int32Array(nx * ny * nz).fill(-1)
  const [sx, sy, sz] = [1, nx, nx * ny]
  const corner = [0, sx, sy, sx + sy, sz, sz + sx, sz + sy, sz + sx + sy]
  for (let l = 0; l < nz - 1; l += 1) for (let j = 0; j < ny - 1; j += 1) for (let i = 0, at = (l * ny + j) * nx; i < nx - 1; i += 1, at += 1) {
    let inside = 0
    for (let c = 0; c < 8; c += 1) if (data[at + corner[c]] < 0) inside |= 1 << c
    if (!inside || inside === 255) continue
    let [x, y, z, cuts] = [0, 0, 0, 0]
    for (const [a, b] of CORNERS) {
      if (((inside >> a) & 1) === ((inside >> b) & 1)) continue
      const value = data[at + corner[a]]
      const t = value / (value - data[at + corner[b]])
      x += (a & 1) + t * ((b & 1) - (a & 1))
      y += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1))
      z += (a >> 2) + t * ((b >> 2) - (a >> 2))
      cuts += 1
    }
    id[at] = points.length / 3
    points.push(from[0] + (i + x / cuts) * cell, from[1] + (j + y / cuts) * cell, from[2] + (l + z / cuts) * cell)
  }
  const square = (a: number, b: number, c: number, d: number, turned: boolean) => (turned ? faces.push(a, c, b, a, d, c) : faces.push(a, b, c, a, c, d))
  for (let l = 1; l < nz - 1; l += 1) for (let j = 1; j < ny - 1; j += 1) for (let i = 1, at = (l * ny + j) * nx + 1; i < nx - 1; i += 1, at += 1) {
    const inside = data[at] < 0
    if (inside !== data[at + sx] < 0) square(id[at - sy - sz], id[at - sz], id[at], id[at - sy], !inside)
    if (inside !== data[at + sy] < 0) square(id[at - sx - sz], id[at - sx], id[at], id[at - sz], !inside)
    if (inside !== data[at + sz] < 0) square(id[at - sx - sy], id[at - sy], id[at], id[at - sx], !inside)
  }
  const positions = Float32Array.from(points)
  const indices = Uint32Array.from(faces)
  const next = (k: number) => (k % 3 === 2 ? k - 2 : k + 1)

  // The steps of the grid ironed out, in and back out again so that no thorn gets thinner.
  const met = new Uint16Array(positions.length / 3)
  for (const v of indices) met[v] += 1
  for (const pull of [0.5, -0.53, 0.5, -0.53]) {
    const sum = new Float32Array(positions.length)
    for (let k = 0; k < indices.length; k += 1) for (const e of AXES) sum[indices[k] * 3 + e] += positions[indices[next(k)] * 3 + e]
    for (let v = 0; v < met.length; v += 1) for (const e of AXES) positions[v * 3 + e] += pull * (sum[v * 3 + e] / met[v] - positions[v * 3 + e])
  }

  // Which way is out, read from the field: smoother than the faces, whose steps would show in the shine.
  const normals = new Float32Array(positions.length)
  const away = reader(field)
  const reach = cell * 2
  for (let v = 0; v < positions.length; v += 3) {
    const [x, y, z] = [positions[v], positions[v + 1], positions[v + 2]]
    normals[v] = away(x + reach, y, z) - away(x - reach, y, z)
    normals[v + 1] = away(x, y + reach, z) - away(x, y - reach, z)
    normals[v + 2] = away(x, y, z + reach) - away(x, y, z - reach)
  }
  for (let v = 0; v < normals.length; v += 3) {
    const long = Math.sqrt(normals[v] ** 2 + normals[v + 1] ** 2 + normals[v + 2] ** 2) || 1
    for (const e of AXES) normals[v + e] /= long
  }
  return { positions, normals, indices }
}

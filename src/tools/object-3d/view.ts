import type { Solid } from './solid'

/*
 * Where solids stand in a picture: turned, tilted and leant, as large as the picture holds, and which face is nearest at
 * every sample. What a face looks like is for the one who draws it.
 */

/** How far the camera stands off; a solid is about 2 across. */
const CAMERA = 6

/** Turned about the upright axis, then tilted to the camera, then leant to a side: three rows. */
function turned(turn: number, tilt: number, lean: number) {
  const [a, b, c, d] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)]
  const rows = [a, 0, b, d * b, c, -d * a, -c * b, d, c * a]
  if (!lean) return rows
  const [e, f] = [Math.cos(lean), Math.sin(lean)]
  for (let k = 0; k < 3; k += 1) [rows[k], rows[k + 3]] = [e * rows[k] - f * rows[k + 3], f * rows[k] + e * rows[k + 3]]
  return rows
}

/**
 * How many times its box the solid may be drawn, so that it stays inside through a whole turn: one size for
 * every frame, or it would breathe as it turns.
 */
function fitted(solids: Solid[], tilt: number, lean: number, wide: number, tall: number) {
  let most = 0
  for (let step = 0; step < 24; step += 1) {
    const m = turned((step / 24) * Math.PI * 2, tilt, lean)
    for (const { positions } of solids) for (let v = 0; v < positions.length; v += 3) {
      const [x, y, z] = [positions[v], positions[v + 1], positions[v + 2]]
      const near = CAMERA / (CAMERA - (m[6] * x + m[7] * y + m[8] * z))
      most = Math.max(most, (Math.abs(m[0] * x + m[1] * y + m[2] * z) * near) / wide, (Math.abs(m[3] * x + m[4] * y + m[5] * z) * near) / tall)
    }
  }
  return 0.99 / most
}

export interface View {
  /** Turned, in turns; tilted and leant, in degrees. */
  turn: number
  tilt: number
  lean?: number
  width: number
  height: number
  /** Samples along each side of a pixel. */
  fine: number
}

/** The solids as they stand in the picture. */
export function seen(solids: Solid[], { turn, tilt: tilted, lean: leant = 0, width, height, fine }: View) {
  const [tilt, lean] = [(tilted * Math.PI) / 180, (leant * Math.PI) / 180]
  const m = turned(turn * Math.PI * 2, tilt, lean)
  const [W, H] = [width * fine, height * fine]
  const scale = fitted(solids, tilt, lean, W / 2 - 2 * fine, H / 2 - 2 * fine)
  const depths = new Float32Array(W * H).fill(-Infinity)
  const faces = new Int32Array(W * H).fill(-1)
  /** Which of the solids the face is of. */
  const owners = new Uint8Array(W * H)
  const landed = solids.map(({ positions, indices }, owner) => {
    // Every point where it lands, and how near it is.
    const flat = new Float32Array(positions.length)
    for (let v = 0; v < positions.length; v += 3) {
      const [x, y, z] = [positions[v], positions[v + 1], positions[v + 2]]
      const depth = m[6] * x + m[7] * y + m[8] * z
      const near = (CAMERA / (CAMERA - depth)) * scale
      flat[v] = W / 2 + (m[0] * x + m[1] * y + m[2] * z) * near
      flat[v + 1] = H / 2 - (m[3] * x + m[4] * y + m[5] * z) * near
      flat[v + 2] = depth
    }
    // The nearest face of every sample.
    for (let k = 0; k < indices.length; k += 3) {
      const a = indices[k] * 3
      const b = indices[k + 1] * 3
      const c = indices[k + 2] * 3
      const ax = flat[a]
      const ay = flat[a + 1]
      const bx = flat[b]
      const by = flat[b + 1]
      const cx = flat[c]
      const cy = flat[c + 1]
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      // Its back is turned to us; y runs down here.
      if (area >= 0) continue
      const [x0, x1] = [Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - 0.5))]
      const [y0, y1] = [Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5))]
      for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
        const u = ((bx - x - 0.5) * (cy - y - 0.5) - (by - y - 0.5) * (cx - x - 0.5)) / area
        const v = ((cx - x - 0.5) * (ay - y - 0.5) - (cy - y - 0.5) * (ax - x - 0.5)) / area
        if (u < 0 || v < 0 || u + v > 1) continue
        const depth = u * flat[a + 2] + v * flat[b + 2] + (1 - u - v) * flat[c + 2]
        const at = y * W + x
        if (depth <= depths[at]) continue
        depths[at] = depth
        faces[at] = k
        owners[at] = owner
      }
    }
    return flat
  })
  const eye = [m[6] * CAMERA, m[7] * CAMERA, m[8] * CAMERA]

  /** What a sample meets on a face of a solid, written to `out`: the place, the way out of the solid there, and the way the eye looks. */
  const meet = (owner: number, k: number, sx: number, sy: number, out: Float64Array) => {
    const { positions, normals, indices } = solids[owner]
    const flat = landed[owner]
    const a = indices[k] * 3
    const b = indices[k + 1] * 3
    const c = indices[k + 2] * 3
    const ax = flat[a] - sx
    const ay = flat[a + 1] - sy
    const bx = flat[b] - sx
    const by = flat[b + 1] - sy
    const cx = flat[c] - sx
    const cy = flat[c + 1] - sy
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    const s = (bx * cy - by * cx) / area
    const t = (cx * ay - cy * ax) / area
    const q = 1 - s - t
    const px = s * positions[a] + t * positions[b] + q * positions[c]
    const py = s * positions[a + 1] + t * positions[b + 1] + q * positions[c + 1]
    const pz = s * positions[a + 2] + t * positions[b + 2] + q * positions[c + 2]
    let x = s * normals[a] + t * normals[b] + q * normals[c]
    let y = s * normals[a + 1] + t * normals[b + 1] + q * normals[c + 1]
    let z = s * normals[a + 2] + t * normals[b + 2] + q * normals[c + 2]
    let long = Math.sqrt(x * x + y * y + z * z) || 1
    x /= long
    y /= long
    z /= long
    let [vx, vy, vz] = [px - eye[0], py - eye[1], pz - eye[2]]
    long = Math.sqrt(vx * vx + vy * vy + vz * vz)
    vx /= long
    vy /= long
    vz /= long
    out[0] = px
    out[1] = py
    out[2] = pz
    out[3] = x
    out[4] = y
    out[5] = z
    out[6] = vx
    out[7] = vy
    out[8] = vz
  }
  return { W, H, m, faces, owners, meet }
}

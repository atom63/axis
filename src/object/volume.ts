import { isThing, type SolidKind } from '../tools/object-3d/kinds'
import { meltedField, type Field } from '../tools/object-3d/solid'
import { THING_CELLS, thingFields } from '../tools/object-3d/things'
import { grown, THORN_CELLS } from '../tools/object-3d/thorns'

/** What a shape is made from: a thing by its name alone, a metal by a seed and three numbers as well. */
export interface Grown {
  kind: SolidKind
  seed: number
  dense: number
  weight: number
  long: number
}

/** The distances to one to four parts on one grid, as a graphics card takes them: one number a place, or four. */
export interface Volume {
  kind: SolidKind
  data: Float32Array<ArrayBuffer>
  dim: Field['dim']
  from: Field['from']
  cell: number
  parts: number
  /** How far the distances of a metal are true, and how much they were cut down to be safe to walk by. */
  band: number
  keen: number
  /** How far the object reaches from its middle. */
  reach: number
}

/** A part that is not there. */
const FAR = 9

/** Shapes that need the same numbers are the same one. */
export const volumeKey = ({ kind, seed, dense, weight, long }: Grown) => (isThing(kind) ? kind : [kind, seed, dense, weight, long].join(' '))

function reachOf(fields: Field[]) {
  const { dim: [nx, ny, nz], from, cell } = fields[0]
  let most = 0
  for (const { data } of fields) for (let l = 0, i = 0; l < nz; l += 1) for (let j = 0; j < ny; j += 1) {
    const aside = (from[1] + j * cell) ** 2 + (from[2] + l * cell) ** 2
    for (let n = 0; n < nx; n += 1, i += 1) if (data[i] < cell) most = Math.max(most, aside + (from[0] + n * cell) ** 2)
  }
  return Math.sqrt(most)
}

export function volumeOf({ kind, ...numbers }: Grown): Volume {
  if (isThing(kind)) {
    const fields = thingFields(kind, THING_CELLS)
    const data = new Float32Array(fields[0].data.length * 4).fill(FAR)
    fields.forEach((field, part) => field.data.forEach((distance, i) => (data[i * 4 + part] = distance)))
    const { dim, from, cell, band } = fields[0]
    return { kind, data, dim, from, cell, band, keen: 1, parts: fields.length, reach: reachOf(fields) }
  }
  const strokes = grown(kind, numbers)
  const field = meltedField(strokes, THORN_CELLS[kind])
  const { dim, from, cell, band } = field
  // A flattened stroke measures its depth too long: a ray that trusted it would step through.
  const keen = Math.min(1, strokes.flat) * 0.9
  return { kind, data: field.data.map((distance) => distance * keen) as Volume['data'], dim, from, cell, band, keen, parts: 1, reach: reachOf([field]) }
}

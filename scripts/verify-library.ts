/** The poster library: every set's index matches its files, and every page in it is one this version draws in full. */
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { COLUMNS, scatter } from '../src/library/canvas/scatter'
import { canvasShapes, newPose } from '../src/library/canvas/shapes'
import { foldVersions } from '../src/library/fold'
import type { PosterSet } from '../src/library/types'
import { pagePhotos } from '../src/page/photos'
import { resolvePage } from '../src/page/resolve'
import { tools } from '../src/tools'

const SETS = 'src/library/sets'
const PUBLIC = 'public/library'

const sets = readdirSync(SETS).map((file) => {
  const set = JSON.parse(readFileSync(join(SETS, file), 'utf8')) as PosterSet
  assert.equal(file, `${set.id}.json`)
  return set
})
const photos = new Set<string>()
let pages = 0
for (const set of sets) {
  assert.ok(set.name && set.zh && /^\d{4}-\d{2}-\d{2}$/.test(set.made), `${set.id}: needs name, zh and made`)
  const files = set.posters.flatMap(({ id, page }) => [`${id}.webp`, `${id}-tile.webp`, ...(page ? [`${id}.axis.json`] : [])])
  assert.deepEqual(readdirSync(join(PUBLIC, set.id)).sort(), files.sort(), `${set.id}: its files are not the ones its index names`)
  for (const poster of set.posters.filter(({ page }) => page)) {
    const where = `${set.id}/${poster.id}`
    const page = JSON.parse(readFileSync(join(PUBLIC, `${where}.axis.json`), 'utf8'))
    const read = resolvePage(page, tools)
    // A setting left over from an element that was taken off the page changes nothing.
    assert.deepEqual(read.issues.filter(({ message }) => !message.startsWith('no element has this id')), [], `${where}: not drawn in full`)
    for (const ref of pagePhotos(page)) {
      if (!('file' in ref) || !ref.file) continue
      assert.ok(existsSync(join(PUBLIC, 'photos', ref.file)), `${where}: ${ref.file} is missing`)
      photos.add(ref.file)
    }
    pages += 1
  }
}
assert.deepEqual(readdirSync(PUBLIC).filter((name) => name !== 'photos').sort(), sets.map(({ id }) => id).sort(), 'a folder without a set')
assert.deepEqual(readdirSync(join(PUBLIC, 'photos')).filter((name) => !photos.has(name)), [], 'photos no page draws')

// A version names a poster that is there and is no version itself, so all of a poster's versions fold into one place.
const posters = sets.flatMap((set) => set.posters.map((poster) => ({ ...poster, key: `${set.id}/${poster.id}` })))
const versionOf = new Map(posters.map(({ key, of }) => [key, of]))
for (const { key, of } of posters) if (of) assert.ok(versionOf.has(of) && !versionOf.get(of), `${key}: ${of} is not a poster with versions`)
const folds = foldVersions(posters)
assert.deepEqual(folds.flat().map(({ key }) => key).sort(), [...versionOf.keys()].sort(), 'a poster is lost or shown twice')
for (const [first, ...versions] of folds) assert.ok(!first.of && versions.every(({ of }) => of === first.key), `${first.key}: folded with another poster`)
// Where the poster itself is not among them, its first version stands for the rest.
assert.deepEqual(foldVersions([{ key: 'b', of: 'a' }, { key: 'x' }, { key: 'c', of: 'a' }]).map((fold) => fold.map(({ key }) => key)), [['b', 'c'], ['x']])

// On the canvas every poster is there, none beside a version of itself, and a poster's copies are far apart.
const { rows, places } = scatter(posters.map(({ key, of }) => ({ set: key.split('/')[0], family: of ?? key })))
assert.equal(new Set(places.map(({ poster }) => poster)).size, posters.length, 'a poster is missing on the canvas')
const placeAt = (column: number, row: number) => places[((row + rows) % rows) * COLUMNS + ((column + COLUMNS) % COLUMNS)]
let beside = 0
for (const place of places) {
  for (let up = -4; up <= 4; up++)
    for (let over = -4; over <= 4; over++) if (up || over) assert.notEqual(placeAt(place.column + over, place.row + up).poster, place.poster, `${posters[place.poster].key} is on the canvas twice within four places`)
  for (const [over, up] of [[1, 0], [0, 1]]) {
    const [a, b] = [posters[place.poster], posters[placeAt(place.column + over, place.row + up).poster]]
    if ((a.of ?? a.key) === (b.of ?? b.key)) beside++
  }
}
assert.ok(beside / places.length < 0.01, `${beside} posters on the canvas stand beside a version of themselves`)
const pose = newPose()
for (const [name, shape] of Object.entries(canvasShapes(places, rows)))
  for (const aspect of [0.5, 1.6, 3.2]) {
    const view = shape.start(aspect)
    shape.clamp(view, aspect)
    places.forEach((_, at) => {
      shape.pose(at, view, pose)
      assert.ok(Object.values(pose).every(Number.isFinite) && Math.abs(Math.hypot(pose.qx, pose.qy, pose.qz, pose.qw) - 1) < 1e-6, `${name}: a poster is nowhere`)
    })
  }

console.log(`library ok: ${sets.length} sets, ${sets.reduce((sum, { posters }) => sum + posters.length, 0)} posters, ${pages} open as pages, ${folds.length} with their versions together`)

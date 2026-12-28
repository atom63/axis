import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { CHECKS, unitsOf } from './ci/checks'
import { covers, inputsOf, keyOf, trackedFiles } from './ci/inputs'
import { spread } from './ci/plan'

/*
 * What CI runs and leaves out (`scripts/ci`). Run with `npm run verify:ci`; throws on the first failure.
 */

const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }
const run = CHECKS.flatMap((check) => check.scripts)
assert.deepEqual(Object.keys(scripts).filter((name) => name.startsWith('verify:') && !run.includes(name)), [], 'a check is not in scripts/ci/checks.ts, so CI does not run it')
assert.deepEqual(run.filter((name) => !scripts[name]), [], 'scripts/ci/checks.ts names a script that is gone')
console.log(`ok all ${CHECKS.length} checks are in CI`)

const UNITS = unitsOf('core')
const files = trackedFiles()
for (const { reads = [] } of CHECKS) for (const path of reads) assert.ok(path === '.' || [...files.keys()].some((file) => covers([path], file)), `scripts/ci/checks.ts: there is no ${path}`)
const keys = (from: Map<string, string>) => new Map(UNITS.map((unit) => [unit.name, keyOf(unit, from)]))
const before = keys(files)
assert.equal(new Set(before.values()).size, UNITS.length, 'two checks have one key')
for (const unit of unitsOf('all')) if (unit.check.core) assert.ok(![...before.values()].includes(keyOf(unit, files)), `${unit.name}: the core passes for the whole`)
/** The checks that run again when a file changes. */
const again = (path: string) => {
  assert.ok(files.has(path), `there is no ${path}`)
  const after = keys(new Map(files).set(path, 'changed'))
  return UNITS.filter(({ name }) => after.get(name) !== before.get(name)).map(({ name }) => name)
}
assert.equal(again('package-lock.json').length, UNITS.length, 'other packages, and a check does not run again')
assert.equal(again('scripts/ci/run.ts').length, UNITS.length)
const readme = again('README.md')
assert.ok(readme.includes('verify:leaks'.slice(7)) && readme.length < 5, `the README runs ${readme.join(', ')}`)
assert.ok(again('scripts/layout-optical/generator.html').includes('layout-optical'), 'a browser opens the generator from disk, and its check does not run again')
const engine = again('src/tools/photo-print/engine.ts')
for (const name of ['tools', 'page', 'layout-ui', 'determinism']) assert.ok(engine.some((unit) => unit === name || unit.startsWith(`${name} `)), `a tool changes, and ${name} does not run`)
const page = again('scripts/verify-page.ts')
assert.ok(page.some((name) => name.startsWith('page ')) && !page.includes('determinism'), 'a check that changes runs again, and not the others')
for (const unit of UNITS) assert.ok(covers(inputsOf(unit, files), 'package.json'), unit.name)
console.log('ok a check runs again when a file it reads changes, and not for others')

for (const units of [[], UNITS.slice(0, 1), UNITS, unitsOf('all')]) assert.deepEqual(spread(units).flatMap((machine) => machine.units).sort(), units.map(({ name }) => name).sort())
console.log('ok every check is on one machine')

const share = (shard: string) =>
  execFileSync('npx', ['tsx', '-e', "import('./scripts/shard.ts').then(({ mine }) => { const own = []; for (let i = 0; i < 40; i += 1) if (mine(1 + (i % 7))) own.push(i); console.log(JSON.stringify(own)) })"], { env: { ...process.env, SHARD: shard }, encoding: 'utf8' })
const cases = ['1/3', '2/3', '3/3'].flatMap((shard) => JSON.parse(share(shard)) as number[])
assert.deepEqual(cases.sort((a, b) => a - b), Array.from({ length: 40 }, (_, i) => i), 'the shards leave a case out or do one twice')
console.log('ok the shards of a check do every case once')

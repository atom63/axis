import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { unitsOf, type Unit } from './checks.ts'
import { inputsOf, keyOf, trackedFiles } from './inputs.ts'

/*
 * Runs checks side by side, first those that need the whole machine and then the longest, and prints the output of each when it is done.
 *
 *   node scripts/ci/run.ts                    everything, as CI does at night
 *   node scripts/ci/run.ts --core             what a pull request runs, without what is left to the night
 *   node scripts/ci/run.ts page 'tools 2/4'   these: a check with all its shards, or one shard
 *
 * In CI the checks come in UNITS, one a line, and the keys of those that pass go to the file PASSED (`plan.ts`).
 */

const SLOTS = Math.min(4, availableParallelism())
const root = fileURLToPath(new URL('../../', import.meta.url))
const inActions = !!process.env.GITHUB_ACTIONS

const depth = process.env.DEPTH === 'core' || process.argv.includes('--core') ? 'core' : 'all'
const units = unitsOf(depth)
const asked = process.env.UNITS?.split('\n') ?? process.argv.slice(2).filter((word) => word !== '--core')
const isAsked = (ask: string, { name }: Unit) => name === ask || name.startsWith(`${ask} `)
const unknown = asked.filter((ask) => !units.some((unit) => isAsked(ask, unit)))
if (unknown.length) throw new Error(`no check is called ${unknown.join(', ')}; scripts/ci/checks.ts lists them`)
const waiting = units.filter((unit) => !asked.length || asked.some((ask) => isAsked(ask, unit)))

const slotsOf = ({ check }: Unit) => Math.min(SLOTS, check.slots ?? 1)
waiting.sort((a, b) => Number(slotsOf(b) === SLOTS) - Number(slotsOf(a) === SLOTS) || b.seconds - a.seconds)
const files = trackedFiles()
const temp = mkdtempSync(join(tmpdir(), 'checks-'))
const failures: string[] = []
// Every dev server starts from a copy of the dependencies bundled once. Bundled while a page opens, on a busy machine,
// they reload that page under the check and can leave it blank.
const bundled = join(temp, 'vite')
spawnSync('npx', ['vite', 'optimize'], { cwd: root, env: { ...process.env, VITE_CACHE: bundled } })
const count = waiting.length
const began = performance.now()

function run(unit: Unit): Promise<void> {
  const id = unit.name.replace(/\W/g, '-')
  const inputs = join(temp, `${id}.json`)
  const missed = join(temp, `${id}.missed`)
  writeFileSync(inputs, JSON.stringify({ inputs: inputsOf(unit, files), tracked: [...files.keys()] }))
  if (existsSync(bundled)) cpSync(bundled, join(temp, `${id}.vite`), { recursive: true })
  const started = performance.now()
  return new Promise((done) => {
    let output = ''
    const child = spawn(unit.check.scripts.map((script) => `npm run --silent ${script}`).join(' && '), {
      cwd: root,
      shell: true,
      env: {
        ...process.env,
        ...(unit.shard ? { SHARD: unit.shard } : {}),
        CHECKS: depth,
        // Without a graphics card the effects take most of a browser check's time; at night they are drawn whole.
        ...(depth === 'core' ? { AXIS_DRAWN: '0.25' } : {}),
        VITE_CACHE: join(temp, `${id}.vite`),
        CI_ROOT: root,
        CI_INPUTS: inputs,
        CI_MISSED: missed,
        NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import ${new URL('./guard.mjs', import.meta.url).href}`.trim(),
      },
    })
    child.stdout.on('data', (data) => (output += data))
    child.stderr.on('data', (data) => (output += data))
    child.on('close', (code) => {
      const reads = existsSync(missed) ? [...new Set(readFileSync(missed, 'utf8').trim().split('\n'))] : []
      const problem = code !== 0 ? `exit code ${code}` : reads.length ? `reads what scripts/ci/checks.ts does not name for it: ${reads.join(', ')}` : ''
      const line = `${problem ? 'FAIL' : 'ok  '} ${unit.name} (${Math.round((performance.now() - started) / 1000)} s)${problem && `: ${problem}`}`
      if (problem) failures.push(line)
      else if (process.env.PASSED) appendFileSync(process.env.PASSED, `${keyOf(unit, files)}\n`)
      if (inActions) console.log(`::group::${line}\n${output}\n::endgroup::`)
      else console.log(problem ? `${output}\n${line}` : line)
      done()
    })
  })
}

await new Promise<void>((finished) => {
  let free = SLOTS
  const next = () => {
    if (!waiting.length && free === SLOTS) return finished()
    for (let at = waiting.findIndex((unit) => slotsOf(unit) <= free); at >= 0; at = waiting.findIndex((unit) => slotsOf(unit) <= free)) {
      const [unit] = waiting.splice(at, 1)
      free -= slotsOf(unit)
      void run(unit).then(() => {
        free += slotsOf(unit)
        next()
      })
    }
  }
  next()
})

rmSync(temp, { recursive: true, force: true })
console.log(`${count} checks in ${Math.round((performance.now() - began) / 1000)} s`)
if (failures.length) {
  console.log(failures.map((line) => (inActions ? `::error::${line}` : line)).join('\n'))
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, failures.map((line) => `- ${line}\n`).join(''))
  process.exitCode = 1
}

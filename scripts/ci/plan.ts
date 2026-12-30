import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unitsOf, type Unit } from './checks.ts'
import { keyOf, trackedFiles } from './inputs.ts'

/*
 * The first job of CI: leaves out each check that already passed on the same files (`inputs.ts`), in this pull request, in
 * another one or on main, and spreads the rest over GitHub's machines. A machine leaves the keys of what passed on it as an
 * artifact, `passed-…`; this job leaves those it relied on, so they stay among the newest.
 *
 *   node scripts/ci/plan.ts                what a pull request would run and on how many machines, with nothing passed before
 *   NIGHT=true node scripts/ci/plan.ts     the same for the night, when everything runs, whatever passed before
 */

const MACHINES = 8
/** At night every case runs, and the editor's pictures are drawn whole. */
const NIGHT_MACHINES = 12
/** What a machine is filled up to, in seconds: starting one more costs about 40 of its own. */
const FULL = 120
const SLOTS = 4

export interface Machine {
  name: string
  units: string[]
  seconds: number
}

const cost = ({ check, seconds }: Unit) => seconds * (check.slots ?? 1)

export function spread(units: Unit[], most = MACHINES): Machine[] {
  if (!units.length) return []
  const count = Math.min(most, Math.ceil(units.reduce((sum, unit) => sum + cost(unit), 0) / SLOTS / FULL))
  const machines = Array.from({ length: count }, () => ({ units: [] as Unit[], cost: 0 }))
  for (const unit of [...units].sort((a, b) => cost(b) - cost(a))) {
    const machine = machines.reduce((least, other) => (other.cost < least.cost ? other : least))
    machine.units.push(unit)
    machine.cost += cost(unit)
  }
  return machines.map(({ units, cost }, i) => ({
    name: `${i + 1} of ${count}`,
    units: units.map(({ name }) => name),
    seconds: Math.round(Math.max(cost / SLOTS, ...units.map(({ seconds }) => seconds))),
  }))
}

/** The keys in the newest `passed-…` artifacts. Only runs of this repository's own branches count: a fork can write what it likes. */
async function passedBefore(repository: string, token: string): Promise<Set<string>> {
  const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' }
  const answer = await fetch(`https://api.github.com/repos/${repository}/actions/artifacts?per_page=100`, { headers })
  if (!answer.ok) throw new Error(`the list of artifacts: ${answer.status}`)
  interface Artifact {
    id: number
    name: string
    expired: boolean
    archive_download_url: string
    workflow_run: { repository_id: number; head_repository_id: number } | null
  }
  const { artifacts } = (await answer.json()) as { artifacts: Artifact[] }
  const own = artifacts.filter(({ name, expired, workflow_run: run }) => name.startsWith('passed-') && !expired && run && run.repository_id === run.head_repository_id)
  const temp = mkdtempSync(join(tmpdir(), 'passed-'))
  const keys = await Promise.all(own.map(async ({ id, archive_download_url }) => {
    const zip = await fetch(archive_download_url, { headers })
    if (!zip.ok) return []
    const file = join(temp, `${id}.zip`)
    writeFileSync(file, Buffer.from(await zip.arrayBuffer()))
    return execFileSync('unzip', ['-p', file], { encoding: 'utf8' }).split('\n').filter(Boolean)
  }))
  rmSync(temp, { recursive: true, force: true })
  return new Set(keys.flat())
}

if (import.meta.main ?? process.argv[1]?.endsWith('plan.ts')) {
  const files = trackedFiles()
  const { GITHUB_REPOSITORY, GITHUB_TOKEN, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY, PASSED, NIGHT } = process.env
  const units = unitsOf(NIGHT === 'true' ? 'all' : 'core')
  let passed = new Set<string>()
  if (GITHUB_REPOSITORY && GITHUB_TOKEN && NIGHT !== 'true') {
    // Without the earlier results everything runs, which is slow and right.
    passed = await passedBefore(GITHUB_REPOSITORY, GITHUB_TOKEN).catch((error: unknown) => {
      console.log(`::warning::Earlier results cannot be read, so every check runs: ${String(error)}`)
      return new Set<string>()
    })
  }
  const keys = new Map(units.map((unit) => [unit, keyOf(unit, files)]))
  const kept = units.filter((unit) => passed.has(keys.get(unit)!))
  const machines = spread(units.filter((unit) => !kept.includes(unit)), NIGHT === 'true' ? NIGHT_MACHINES : MACHINES)
  const told = [
    ...machines.map(({ name, units, seconds }) => `- **${name}** (about ${seconds} s): ${units.join(', ')}`),
    `- **passed before on the same files** (${kept.length} of ${units.length}): ${kept.map(({ name }) => name).join(', ') || 'none'}`,
  ].join('\n')
  console.log(told)
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${told}\n`)
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `machines=${JSON.stringify(machines.map(({ name, units }) => ({ name, units: units.join('\n') })))}\n`)
  if (PASSED && kept.length) writeFileSync(PASSED, kept.map((unit) => `${keys.get(unit)}\n`).join(''))
}

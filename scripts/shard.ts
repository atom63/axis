/*
 * A long check run by several processes at once, each doing its share of the cases: `SHARD=2/4 npm run verify:tools`.
 * Without SHARD one process does them all. The cases go to the shard with the least to do so far, so every process asks
 * for the same cases in the same order and they agree without talking to each other.
 */
const [index, count] = (process.env.SHARD ?? '1/1').split('/').map(Number)
if (!(Number.isInteger(index) && Number.isInteger(count) && index >= 1 && index <= count)) throw new Error(`SHARD is ${process.env.SHARD}, expected something like 2/4`)

/** On a pull request only the core of the long checks runs; the rest runs at night (`scripts/ci/checks.ts`). By hand, everything does. */
const core = process.env.CHECKS === 'core'

const load = Array.from({ length: count }, () => 0)

/** Ask once for each case, also for those that are skipped: true when it is this process's to do. `seconds` is about how long it takes, `night` is for one a pull request does without. */
export function mine(seconds = 1, night = false): boolean {
  if (night && core) return false
  const next = load.indexOf(Math.min(...load))
  load[next] += seconds
  return next === index - 1
}

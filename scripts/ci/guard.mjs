/*
 * Loaded before a check: notes each file of the repository it reads that `checks.ts` does not name for it, which fails the
 * check at the end (`run.ts`). Without this a change to such a file would leave an old result standing.
 */
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = process.env.CI_ROOT
const { inputs, tracked } = JSON.parse(fs.readFileSync(process.env.CI_INPUTS, 'utf8'))
const files = new Set(tracked)
const missed = new Set()
const append = fs.appendFileSync

function note(path) {
  if (path instanceof URL ? path.protocol !== 'file:' : typeof path !== 'string') return
  const at = relative(root, resolve(path instanceof URL ? fileURLToPath(path) : path))
  if (missed.has(at) || !files.has(at) || inputs.some((input) => input === '.' || at === input || at.startsWith(`${input}/`))) return
  missed.add(at)
  append(process.env.CI_MISSED, `${at}\n`)
}

function watch(from, names) {
  for (const name of names) {
    const real = from[name]
    from[name] = Object.assign(function (path, ...rest) {
      note(path)
      return real.call(this, path, ...rest)
    }, real)
  }
}
watch(fs, ['readFile', 'readFileSync', 'createReadStream', 'open', 'openSync', 'copyFile', 'copyFileSync'])
watch(fs.promises, ['readFile', 'open', 'copyFile'])
syncBuiltinESMExports()

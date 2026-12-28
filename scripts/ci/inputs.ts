import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import type { Unit } from './checks.ts'

/*
 * What a check reads, and a key made of it: the same key is the same check on the same files, so its result still holds.
 */

/** Read by every check: the packages, the workflow with its versions of Node and the machines, and this folder. */
const ALWAYS = ['package.json', 'package-lock.json', '.github/workflows/ci.yml', 'scripts/ci', 'scripts/shard.ts']

const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }

/** Each tracked file with the hash of its content, as Git keeps them. */
export function trackedFiles(): Map<string, string> {
  const lines = execFileSync('git', ['ls-files', '-s', '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean)
  return new Map(lines.map((line) => {
    const [about, path] = line.split('\t')
    const [mode, hash] = about.split(' ')
    return [path, `${mode} ${hash}`]
  }))
}

const isFile = (path: string) => existsSync(path) && statSync(path).isFile()
const ENDS = ['', '.ts', '.tsx', '.mjs', '.js', '/index.ts', '/index.tsx']
const seen = new Map<string, string[]>()

/** The files of this repository a module names: imports, also those made on the way, and `new URL('./…', import.meta.url)`. */
function named(path: string): string[] {
  const known = seen.get(path)
  if (known) return known
  const found: string[] = []
  seen.set(path, found)
  if (!/\.(ts|tsx|mjs|js)$/.test(path)) return found
  // Types are gone before the code runs.
  const code = readFileSync(path, 'utf8').replace(/^(import|export) type [^'"]*['"][^'"]+['"]/gm, '')
  for (const [, said] of code.matchAll(/(?:\bfrom|\bimport|\bimport\s*\(|new URL\()\s*['"](\.{1,2}\/[^'"?]+)/g)) {
    const at = normalize(join(dirname(path), said))
    const file = ENDS.map((end) => at + end).find(isFile)
    if (file) found.push(file)
  }
  return found
}

function closure(entries: string[]): Set<string> {
  const all = new Set<string>()
  const open = [...entries]
  while (open.length) {
    const path = open.pop()!
    if (all.has(path)) continue
    all.add(path)
    open.push(...named(path))
  }
  return all
}

/** The files and folders a unit depends on, `.` for everything. */
export function inputsOf({ check }: Unit, files: Map<string, string>): string[] {
  const reads = check.reads ?? []
  if (reads.includes('.')) return ['.']
  const own = check.scripts.flatMap((script) => (scripts[script] ?? '').match(/scripts\/[\w/-]+\.ts/g) ?? [])
  // A folder of code is read with all that its code imports.
  const code = [...files.keys()].filter((path) => /\.tsx?$/.test(path) && covers(reads, path))
  return [...new Set([...ALWAYS, ...reads, ...closure([...own, ...code])])].sort()
}

export const covers = (inputs: string[], path: string) => inputs.some((input) => input === '.' || path === input || path.startsWith(`${input}/`))

export function keyOf(unit: Unit, files: Map<string, string>): string {
  const inputs = inputsOf(unit, files)
  const hash = createHash('sha256').update(JSON.stringify([unit.name, unit.check.core && unit.depth, unit.check.scripts.map((script) => scripts[script])]))
  for (const [path, content] of files) if (covers(inputs, path)) hash.update(`${path}\0${content}\n`)
  return hash.digest('hex').slice(0, 20)
}

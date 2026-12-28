import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { FORMULA_KINDS, type Formula } from '../src/formulas/formulas'

const USUAL = join(homedir(), '.claude/skills/poster-recipes/layout/formulas.json')

/** The list of formulas: the file `AXIS_FORMULAS` names, else the one of the `poster-recipes` skill where it is installed. */
export async function loadFormulas(cwd: string): Promise<Formula[]> {
  const named = process.env.AXIS_FORMULAS
  const path = named ? resolve(cwd, named) : USUAL
  const text = await readFile(path, 'utf8').catch(() => {
    throw new Error(`${named ? `${path} cannot be read` : 'there is no list of formulas here'}. Name a JSON file of them in AXIS_FORMULAS (docs/AGENT.md says what is in it)`)
  })
  const list = JSON.parse(text) as Formula[]
  if (!Array.isArray(list) || !list.every((item) => item.id && item.name && item.en && item.says && item.how && item.fits && FORMULA_KINDS.includes(item.kind))) throw new Error(`${path} is not a list of formulas: each needs id, kind, name, en, says, how and fits`)
  return list.map((item) => (item.example ? { ...item, example: resolve(dirname(path), item.example) } : item))
}

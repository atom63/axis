import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { loadFormulas } from '../cli/formulas'
import { applyFormulas, readFormulas, type Formula } from '../src/formulas/formulas'
import { resolvePage } from '../src/page/resolve'
import type { AxisPage } from '../src/page/types'
import { tools } from '../src/tools'

/** Every formula of a list can be called by each of its names, and its keys resolve. */
export function everyFormula(list: Formula[]) {
  const page = { format: 'axis/2', elements: [{ id: 'title', text: '夜班', size: 400, frame: { columns: [1, 12], rows: [1, 5] } }, { id: 'row', text: '22:00', size: 60, frame: { columns: [1, 12], rows: [8, 9] } }] } as AxisPage
  assert.equal(new Set(list.map((formula) => formula.id)).size, list.length)
  for (const formula of list) {
    assert.ok(formula.id.startsWith(`${formula.kind}-`), formula.id)
    for (const name of [formula.name, formula.en, formula.id, ...(formula.aliases ?? []), ...Object.keys(formula.variants ?? {})]) {
      const read = readFormulas(`${name}，题目 小船，2 张`, list)
      assert.deepEqual([read.formulas.map((item) => item.id), read.subject, read.count, read.unknown], [[formula.id], '小船', 2, []], name)
    }
    for (const id of formula.never ?? []) assert.ok(list.some((item) => item.id === id), `${formula.id} never ${id}`)
    assert.deepEqual(resolvePage(applyFormulas(page, [formula]).page, tools).issues, [], formula.id)
  }
}

// By itself it checks the list `axis formulas` uses here.
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const list = await loadFormulas(process.cwd())
  for (const { id, example } of list) if (example) assert.ok(existsSync(example), `${id}: ${example} is missing`)
  everyFormula(list)
  console.log(`ok   ${list.length} formulas`)
}

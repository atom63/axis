import { keepLocked, lockedOn } from '../../cli/agent'
import { elementOf } from '../../src/page/motion'
import { assert, fc, holds, type Property } from './harness'

/* What the agent may do to a page with locked elements, on the page and on a sheet that lies on it: anything but to them. */

type Json = Record<string, unknown>
const IDS = ['a', 'b', 'c']
const size = fc.nat(5)
const list = fc.uniqueArray(fc.record({ id: fc.constantFrom(...IDS), size }), { selector: ({ id }) => id, maxLength: 3 })
const locks = fc.dictionary(fc.constantFrom(...IDS, 'lies'), fc.record({ rotate: size, locked: fc.constant(true) }, { requiredKeys: [] }), { maxKeys: 3 })
const tracks = fc.uniqueArray(fc.record({ target: fc.constantFrom(...IDS.flatMap((id) => [`${id}.position`, `${id}.parameters.x.y`]), 'light.sweep'), keys: fc.array(size, { maxLength: 2 }) }), { selector: ({ target }) => target, maxLength: 5 })
const sheet = fc.record({ elements: list, overrides: locks }, { requiredKeys: ['elements'] })
const page = fc.record(
  { elements: fc.tuple(list, fc.boolean()).map(([own, lies]) => [...own, ...(lies ? [{ id: 'lies', sheet: 'card' }] : [])]), overrides: locks, timeline: fc.record({ seconds: size, tracks }), sheets: fc.record({ card: sheet }, { requiredKeys: [] }) },
  { requiredKeys: ['elements'] },
)

/** All there is to an element, by the name `lockedOn` gives it. */
function allOf(of: Json, name: string): string {
  const [id, on] = name.split('/').reverse()
  const where = (on ? (of.sheets as Record<string, Json> | undefined)?.[on] : of) ?? {}
  const moved = on ? [] : ((of.timeline as { tracks: { target: string }[] } | undefined)?.tracks ?? []).filter(({ target }) => elementOf(target) === id)
  return JSON.stringify([(where.elements as Json[] | undefined)?.find((element) => element.id === id), (where.overrides as Json | undefined)?.[id], moved])
}

/** Every name there is. */
const NAMES = [...IDS, 'lies', ...IDS.map((id) => `card/${id}`)]

export const properties: Property[] = [
  {
    name: 'agent: whatever it writes, a locked element stays as it was, with what moves it and on a sheet too',
    fix: 'a track added to a locked element, and any change to one on a sheet, went through',
    check: () =>
      holds(fc.record({ before: page, after: page }), 2000, ({ before, after }) => {
        const locked = lockedOn(before)
        const { page: now, kept } = keepLocked(before, after)
        for (const name of locked) assert(allOf(now, name) === allOf(before, name), `${name} is ${allOf(now, name)}, was ${allOf(before, name)}`)
        for (const name of locked) assert(kept.includes(name) || allOf(after, name) === allOf(before, name), `${name} was changed and is not named`)
        const laid = before.sheets?.card && before.elements.some((element) => 'sheet' in element)
        const stays = laid && locked.some((name) => name.startsWith('card/'))
        assert(!stays || now.elements instanceof Array && now.elements.some((element: Json) => element.sheet === 'card'), 'a sheet with something locked on it is gone')
        assert(!laid || !locked.includes('lies') || (now.sheets as Json | undefined)?.card, 'a locked sheet lies there with nothing to show')
        // The rest is the agent's.
        for (const name of NAMES) if (!locked.includes(name) && !(name === 'lies' && stays) && !(name.startsWith('card/') && !after.sheets?.card)) assert(allOf(now, name) === allOf(after, name), `${name} is not as it was written`)
        assert(kept.length > 0 || now === after, 'nothing was put back, yet the page is another')
        assert(keepLocked(before, now).kept.length === 0, 'a second time still puts something back')
      }),
  },
]

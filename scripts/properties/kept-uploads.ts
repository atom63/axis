import { restoreNamed } from '../../src/lib/keptUploads'
import { renderPool } from '../../src/render/pool'
import { assert, fc, holdsAsync, type Property } from './harness'

/* The photos a browser keeps, with a stand-in for its database and for the decoder. */

/** As much of IndexedDB as reading every record takes. */
function database(records: object[]) {
  const answer = <T>(result: T) => {
    const request = { result, onsuccess: undefined as (() => void) | undefined }
    queueMicrotask(() => request.onsuccess?.())
    return request
  }
  const store = { getAll: () => answer(records) }
  return { open: () => answer({ transaction: () => ({ objectStore: () => store }), close: () => undefined }) }
}

const photos = fc.uniqueArray(fc.record({ id: fc.nat(99), broken: fc.boolean(), named: fc.boolean() }), { selector: ({ id }) => id, minLength: 1, maxLength: 8 })

export const properties: Property[] = [
  {
    name: 'kept uploads: a photo that no longer decodes takes no other photo of the page with it',
    fix: 'one photo that failed to decode ended the loop, and every photo after it stayed the sample',
    check: async () => {
      const real = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB')
      const pool = renderPool()
      const { decode, holds } = pool
      try {
        await holdsAsync(photos, 100, async (kept) => {
          const back: string[] = []
          const key = (id: number) => `upload:${id}`
          Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: database(kept.map(({ id }, at) => ({ key: key(id), label: key(id), file: new Blob(), at }))) })
          pool.holds = () => false
          pool.decode = (file) => {
            if (kept.some(({ id, broken }) => broken && key(id) === file.name)) return Promise.reject(new Error('not a picture'))
            back.push(file.name)
            const pixels = { width: 1, height: 1, data: new Uint8ClampedArray(4) }
            return Promise.resolve({ key: file.name, label: file.name, href: 'data:,', width: 1, height: 1, analysis: pixels, pixels, source: { width: 1, height: 1 } })
          }
          const named = kept.filter((photo) => photo.named)
          await restoreNamed(JSON.stringify(named.map(({ id }) => key(id))))
          const due = named.filter(({ broken }) => !broken).map(({ id }) => key(id))
          assert(back.sort().join() === due.sort().join(), `${due.join()} should be back, ${back.join() || 'none'} is`)
        })
      } finally {
        Object.assign(pool, { decode, holds })
        if (real) Object.defineProperty(globalThis, 'indexedDB', real)
        else Reflect.deleteProperty(globalThis, 'indexedDB')
      }
    },
  },
]

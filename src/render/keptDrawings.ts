import type { Picture } from '../page/render'

/**
 * The drawings of the pictures on a page, kept in this browser: a page opened again shows what was drawn for it
 * the last time instead of drawing it once more. What a picture is drawn from is its key, and `AXIS_DRAWING` (a hash
 * of the drawing code and its files, `scripts/drawing-version.ts`) says which build drew it: another one starts anew.
 */

const DB = 'axis-studio-drawings'
const DRAWINGS = 'drawings'
/** When each drawing was last used and what it weighs, apart from the drawings, so that making room reads none of them. */
const USES = 'uses'
const VERSION = import.meta.env.AXIS_DRAWING
/** The build whose drawings are here, where it can be read without waiting. */
const DRAWN_BY = 'axis-studio:drawn-by'

/** The most that is kept, in characters of SVG, and the most one drawing may take of it. */
const ROOM = 60_000_000
const LARGEST = 12_000_000
/** A drawing that stands this long is no step of a drag, in ms. */
const SETTLED = 1500
/** Reading is to save time: past this the picture is drawn. */
const PATIENCE = 400

interface Use {
  key: string
  version: string
  at: number
  size: number
}

const answer = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

let opening: Promise<IDBDatabase | undefined> | undefined
function open() {
  opening ??= new Promise<IDBDatabase | undefined>((resolve) => {
    // A private window may have no database: pictures are then drawn each time.
    try {
      const request = indexedDB.open(DB, 1)
      request.onupgradeneeded = () => {
        request.result.createObjectStore(DRAWINGS)
        request.result.createObjectStore(USES, { keyPath: 'key' })
      }
      request.onsuccess = () => {
        // A newer build in another tab may change the database.
        request.result.onversionchange = () => request.result.close()
        resolve(request.result)
      }
      request.onerror = () => resolve(undefined)
    } catch {
      resolve(undefined)
    }
  })
  return opening
}

async function read(key: string): Promise<Picture | undefined> {
  const db = await open()
  if (!db) return undefined
  const transaction = db.transaction([DRAWINGS, USES], 'readwrite')
  const uses = transaction.objectStore(USES)
  const use = (await answer(uses.get(key))) as Use | undefined
  if (!use || use.version !== VERSION) return undefined
  uses.put({ ...use, at: Date.now() } satisfies Use)
  return (await answer(transaction.objectStore(DRAWINGS).get(key))) as Picture | undefined
}

/** The picture drawn from this before, by the same build; undefined when there is none. */
export function keptDrawing(key: string): Promise<Picture | undefined> {
  if (!VERSION) return Promise.resolve(undefined)
  const late = new Promise<undefined>((resolve) => setTimeout(resolve, PATIENCE))
  return Promise.race([read(key).catch(() => undefined), late])
}

/** Whether this build has kept a drawing here before. */
export function keepsDrawings(): boolean {
  try {
    return !!VERSION && localStorage.getItem(DRAWN_BY) === VERSION
  } catch {
    return false
  }
}

async function write(key: string, picture: Picture) {
  const db = await open()
  if (!db || !VERSION) return
  const transaction = db.transaction([DRAWINGS, USES], 'readwrite')
  const drawings = transaction.objectStore(DRAWINGS)
  const uses = transaction.objectStore(USES)
  drawings.put(picture, key)
  uses.put({ key, version: VERSION, at: Date.now(), size: picture.svg.length } satisfies Use)
  const all = ((await answer(uses.getAll())) as Use[]).sort((a, b) => b.at - a.at)
  let room = ROOM
  for (const use of all) {
    room -= use.size
    if (use.version === VERSION && room >= 0) continue
    drawings.delete(use.key)
    uses.delete(use.key)
  }
  // Last, as a browser with no room left refuses it.
  localStorage.setItem(DRAWN_BY, VERSION)
}

const waiting = new Map<string, number>()

/** Keeps a drawing once it stands: the next one for the same `place` takes its turn. */
export function keepDrawing(place: string, key: string, picture: Picture) {
  if (!VERSION) return
  window.clearTimeout(waiting.get(place))
  waiting.delete(place)
  if (picture.svg.length > LARGEST) return
  waiting.set(
    place,
    window.setTimeout(() => {
      waiting.delete(place)
      write(key, picture).catch(() => undefined)
    }, SETTLED),
  )
}

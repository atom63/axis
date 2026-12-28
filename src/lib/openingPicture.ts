import { currentPagePicture, pageAt } from './keptPages'
import { readLibraryClosed } from './libraryFold'

/*
 * A page's finished picture, on screen while the editor that opens it is still on its way, exactly where the editor
 * will draw the page. The document runs `showOpeningPicture` itself before any of the app is there
 * (`scripts/opening-picture.ts`), so this and what it imports stay small and know nothing of React.
 */

const ID = 'opening-picture'
/** Where the canvas lay when the editor last opened, by how the editor was laid out. */
const PLACE = 'axis-studio:canvas-place'
/** The pictures as sharp as the screen shows them; the small ones of the lists are in `keptPages.ts`. */
const SHARP = 'axis-studio-page-pictures'
/** When the page had last changed as its sharp picture was drawn: another time, and it shows an older page. */
const DRAWN_AT = 'x-page-at'
const KEPT = 40
/** How long the small picture waits for the sharp one, ms: showing one after the other would flicker. */
const PATIENCE = 120

/** The distance of the canvas from each side of the window, px: top, right, bottom, left. */
type Place = readonly [number, number, number, number]

/** How the editor lies before it has ever been open here. */
const FIRST: Record<string, Place> = { phone: [60, 0, 170, 0], open: [57, 9, 61, 401], closed: [57, 9, 61, 81] }

const layout = () => (window.matchMedia('(max-width: 767px)').matches ? 'phone' : readLibraryClosed() ? 'closed' : 'open')

function places(): Partial<Record<string, Place>> {
  try {
    return (JSON.parse(window.localStorage.getItem(PLACE) ?? 'null') as Partial<Record<string, Place>> | null) ?? {}
  } catch {
    return {}
  }
}

/** Notes where the canvas lies in an editor that has just opened. */
export function rememberCanvasPlace(canvas: Element) {
  const { top, right, bottom, left } = canvas.getBoundingClientRect()
  const place = [top, window.innerWidth - right, window.innerHeight - bottom, left].map(Math.round)
  try {
    window.localStorage.setItem(PLACE, JSON.stringify({ ...places(), [layout()]: place }))
  } catch {
    // The picture then lies where it does the first time.
  }
}

const sharpKey = (id: string) => `/page-pictures/${id}`

/** The sharp picture of a page as it is now, as an address and ready to be painted; undefined when there is none. */
export async function sharpPicture(id: string): Promise<string | undefined> {
  try {
    const kept = await (await caches.open(SHARP)).match(sharpKey(id))
    if (!kept || kept.headers.get(DRAWN_AT) !== String(pageAt(id))) return undefined
    const image = new Image()
    image.src = URL.createObjectURL(await kept.blob())
    await image.decode()
    return image.src
  } catch {
    return undefined
  }
}

/** Keeps the sharp picture of a page that was last changed `at`; the oldest one makes room. */
export async function keepSharpPicture(id: string, picture: Blob, at: number) {
  const cache = await caches.open(SHARP)
  await cache.delete(sharpKey(id))
  await cache.put(sharpKey(id), new Response(picture, { headers: { [DRAWN_AT]: String(at) } }))
  const all = await cache.keys()
  await Promise.all(all.slice(0, Math.max(0, all.length - KEPT)).map((old) => cache.delete(old)))
}

export function dropSharpPicture(id: string) {
  // Without a store there is nothing to drop.
  void (async () => (await caches.open(SHARP)).delete(sharpKey(id)))().catch(() => undefined)
}

/** The page an address of the editor opens. One with an element chosen opens with its settings beside it, and lies elsewhere. */
function openedPage(): string | undefined {
  const [path, search] = window.location.hash.split('?')
  const asked = new URLSearchParams(search)
  return path === '#/layout' && !asked.has('select') ? (asked.get('page') ?? undefined) : undefined
}

export function clearOpeningPicture() {
  document.getElementById(ID)?.remove()
}

/** Shows the picture of the page the address opens, until the editor has it on its canvas and clears it. */
export function showOpeningPicture() {
  const id = openedPage()
  const small = id && currentPagePicture(id)
  if (!small || document.getElementById(ID)) return
  const frame = document.createElement('div')
  frame.id = ID
  const image = document.createElement('img')
  image.alt = ''
  const kind = layout()
  const [top, right, bottom, left] = places()[kind] ?? FIRST[kind]
  frame.style.inset = `${top}px ${right}px ${bottom}px ${left}px`
  frame.append(image)
  document.body.append(frame)
  const late = window.setTimeout(() => (image.src = small), PATIENCE)
  void sharpPicture(id).then((sharp) => {
    if (!sharp) {
      if (!image.src) image.src = small
    } else if (!image.src) image.src = sharp
    window.clearTimeout(late)
  })
  // Left before it opened.
  window.addEventListener('hashchange', () => openedPage() === id || clearOpeningPicture(), { once: true })
}

/** What the picture on screen shows, for the canvas that takes its place. */
export const openingPicture = () => document.querySelector<HTMLImageElement>(`#${ID} img[src]`)?.src

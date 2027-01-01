import { Button, toast } from '@atom63/ui-react'
import { MediaLightbox, useMediaLightbox, type MediaLightboxItem } from '@atom63/ui-react/media'
import { PencilRuler } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useCompact } from '../../hooks/useCompact'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useI18n } from '../../i18n/context'
import { posterTitle, type LibraryPoster } from '../../library'
import { foldVersions } from '../../library/fold'
import { countRemix } from '../../lib/stats'
import { fetchPosterPage } from '../../library/fetchPage'
import type { usePages } from '../../layout-editor/usePages'

const NONE: readonly LibraryPoster[] = []

/**
 * Shows posters large, one after another within their run (a poster and its versions, or the ones that have none),
 * and opens the one on screen as a page of its own to change.
 * `asked` is the poster the address names: the viewer follows it, and `onShow` puts the poster on screen there,
 * undefined once none is. The first one is a step in the history, so the back button closes the viewer.
 * `shown` is the poster on screen until the viewer has gone, which is a while after the address has let go of it.
 */
export function usePosterViewer(runs: readonly (readonly LibraryPoster[])[], openPage: ReturnType<typeof usePages>['openPage'], asked: string | undefined, onShow: (poster: string | undefined, push?: boolean) => void) {
  const { t, locale } = useI18n()
  // A phone's wall has no names over its posters, so the poster shown large says its own.
  const compact = useCompact()
  const still = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [opening, setOpening] = useState<string>()
  const runOf = (poster: string | undefined) => runs.find((run) => run.some(({ key }) => key === poster))
  /** The poster opened last: its run is the one on screen, until the viewer has closed too. */
  const [opened, setOpened] = useState(asked)
  const [followed, setFollowed] = useState(asked)
  if (asked !== followed) {
    setFollowed(asked)
    if (asked) setOpened(asked)
  }
  const posters = runOf(opened) ?? NONE
  const versions = posters.length > 1 && foldVersions(posters).length === 1
  /** A poster's tile, or for a version the tile it is folded into. */
  const tileOf = (poster: string | undefined) => {
    const tile = (key: string | undefined) => document.querySelector<HTMLElement>(`[data-poster="${key}"]`)
    return tile(poster) ?? runOf(poster)?.reduce<HTMLElement | null>((found, { key }) => found ?? tile(key), null) ?? null
  }
  // The run changes as it opens, so the count is that of all of them.
  const { index, isOpen, origin, transition, openAt, close, setIndex } = useMediaLightbox(runs.flat().length, { getOrigin: (at) => tileOf(posters[at]?.key) })
  const [there, setThere] = useState(isOpen)
  if (isOpen && !there) setThere(true)
  const items = useMemo<MediaLightboxItem[]>(() => {
    const titles = posters.map((poster) => posterTitle(poster, locale))
    return posters.map((poster, at) => {
      const title = titles[at]
      // A version says what it is by its own name, or by its set where versions share a name.
      const shared = titles.indexOf(title) !== titles.lastIndexOf(title)
      const caption = shared ? (locale === 'zh' ? poster.set.zh : poster.set.name) : title
      return { id: poster.key, src: poster.picture, thumbSrc: poster.tile, alt: title, title, ...(versions ? { caption } : compact ? { caption: title } : {}) }
    })
  }, [posters, versions, compact, locale])

  /** The poster on screen, and the ones put in the address that it has not come back with yet. */
  const current = useRef<string>(undefined)
  const sent = useRef(new Set<string | undefined>())
  /** The viewer was opened here, so the entry before this one in the history is the library without it. */
  const pushed = useRef(false)
  const latest = useRef<ViewTransition>(undefined)

  function put(poster: string | undefined, push?: boolean) {
    // Leaving a poster gives up opening it.
    setOpening(undefined)
    current.current = poster
    sent.current.add(poster)
    if (push) pushed.current = true
    if (!poster && pushed.current) {
      pushed.current = false
      window.history.back()
    } else onShow(poster, push)
  }

  const placeOf = (poster: string) => runOf(poster)?.findIndex(({ key }) => key === poster) ?? -1

  function show({ key }: LibraryPoster, from?: HTMLElement | null) {
    setOpened(key)
    openAt(placeOf(key), from ?? tileOf(key))
    put(key, true)
  }

  /** Puts another poster of the run on screen. The viewer slides to the next one, but cuts to one further away: that one fades in. */
  function turn(next: number) {
    const change = () => {
      setIndex(next)
      if (posters[next]?.key !== current.current) put(posters[next]?.key)
    }
    latest.current?.skipTransition()
    latest.current = undefined
    if (still || Math.abs(next - index) < 2 || !document.startViewTransition) return change()
    document.documentElement.dataset.turning = ''
    // The page is taken a moment after it is asked for: by then another turn may have come, which counts.
    const fade = document.startViewTransition(() => {
      if (latest.current === fade) flushSync(change)
    })
    latest.current = fade
    const done = () => {
      if (latest.current && latest.current !== fade) return
      latest.current = undefined
      delete document.documentElement.dataset.turning
    }
    void fade.finished.then(done, done)
    fade.ready.catch(() => undefined)
  }

  const known = !!runOf(asked)
  // The address changed by itself: a link was opened, or a step taken in the history.
  useEffect(() => {
    if (asked === current.current) return sent.current.clear()
    if (sent.current.has(asked)) return
    pushed.current = false
    // Not among the posters yet: a link opened over a search is followed once the search has gone.
    if (!asked || !known) {
      current.current = undefined
      return close()
    }
    current.current = asked
    tileOf(asked)?.scrollIntoView({ block: 'center' })
    openAt(placeOf(asked), tileOf(asked))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the address counts
  }, [asked, known])
  useEffect(
    () => () => {
      current.current = undefined
    },
    [],
  )

  async function remix(poster: LibraryPoster) {
    setOpening(poster.key)
    try {
      const page = await fetchPosterPage(poster)
      if (current.current === poster.key && (await openPage(page, posterTitle(poster, locale), poster.picture, true))) countRemix(poster.key)
    } catch {
      if (current.current === poster.key) toast.error(t('page.openFailed', { name: posterTitle(poster, locale) }))
    } finally {
      setOpening((now) => (now === poster.key ? undefined : now))
    }
  }

  /** Opens a poster as a page without showing it large first. */
  async function remixNow(poster: LibraryPoster) {
    current.current = poster.key
    await remix(poster)
    // Another one may have been opened large meanwhile.
    if (current.current === poster.key) current.current = undefined
  }

  const viewer = (
    <MediaLightbox
      className="poster-viewer"
      items={items}
      open={isOpen}
      thumbnails={versions}
      index={index}
      origin={origin}
      transition={transition}
      onIndexChange={turn}
      onExitComplete={() => setThere(false)}
      onOpenChange={(open) => {
        if (open) return
        close()
        put(undefined)
      }}
      actions={(_, at) => {
        const poster = posters[at]
        return poster?.page ? (
          <Button variant="overlay" loading={opening === poster.key} onClick={() => void remix(poster)}>
            <PencilRuler aria-hidden />
            {t('library.remix')}
          </Button>
        ) : (
          <Button variant="overlay" disabled>
            {t('library.lookOnly')}
          </Button>
        )
      }}
      labels={{
        close: t('library.viewer.close'),
        previous: t('library.viewer.previous'),
        next: t('library.viewer.next'),
        gallery: t('library.title'),
        carousel: t('library.viewer.carousel'),
        thumbnails: t('library.viewer.versions'),
        slide: t('library.viewer.slide'),
        view: (title) => t('library.viewer.view', { title }),
        position: (at, total) => t('library.viewer.position', { at: at + 1, total }),
        zoomIn: (title) => t('library.viewer.zoomIn', { title }),
        zoomOut: (title) => t('library.viewer.zoomOut', { title }),
        imageError: t('library.viewer.failed'),
        retry: t('library.viewer.retry'),
      }}
    />
  )
  return { show, viewer, remix: remixNow, opening, shown: there ? posters[index] : undefined }
}

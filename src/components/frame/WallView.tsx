import { Button, Card, SearchField, Tabs, TabsList, TabsTrigger } from '@atom63/ui-react'
import { ArrowLeft, Orbit } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useI18n } from '../../i18n/context'
import type { usePages } from '../../layout-editor/usePages'
import { LIBRARY_CANVAS_HREF, type LibrarySearch } from '../../lib/routes'
import { LIBRARY, mixedPosters, POSTER_SETS, type LibraryPoster } from '../../library'
import { foldVersions } from '../../library/fold'
import { usePosterViewer } from '../library/usePosterViewer'
import { PosterWall } from './PosterWall'

const FOLDS = foldVersions(mixedPosters())
/** Pictures on a set's cover. */
const COVER = 3

interface WallViewProps {
  search: LibrarySearch
  onSearch: (search: LibrarySearch, push?: boolean) => void
  openPage: ReturnType<typeof usePages>['openPage']
}

/** The finished posters as one wall, or by the set they were made in. */
export function WallView({ search, onSearch, openPage }: WallViewProps) {
  const { t, locale } = useI18n()
  const set = POSTER_SETS.find(({ id }) => id === search.set)
  const tab = search.view ?? 'posters'
  const [query, setQuery] = useState(search.q ?? '')
  const stepped = useRef(false)
  // The field leads while someone types; a step in the history sets it.
  useEffect(() => {
    const onStep = () => {
      stepped.current = true
    }
    window.addEventListener('popstate', onStep)
    return () => window.removeEventListener('popstate', onStep)
  }, [])
  useEffect(() => {
    if (stepped.current) setQuery(search.q ?? '')
    stepped.current = false
  }, [search.q])

  const words = query.trim().toLowerCase().split(/\s+/)
  const matches = (poster: LibraryPoster) => {
    if (set && poster.set.id !== set.id) return false
    const said = `${poster.name} ${poster.zh ?? ''} ${poster.set.name} ${poster.set.zh}`.toLowerCase()
    return words.every((word) => said.includes(word))
  }
  // On the wall a poster and its versions take one place, and open together; a set shows each of its own.
  const folds = set ? LIBRARY.filter(matches).map((poster) => [poster]) : FOLDS.filter((fold) => fold.some(matches))
  const tiles = folds.map((versions) => ({ poster: versions.find(matches)!, opens: versions.find((version) => version.page), count: versions.length }))
  const runs = [folds.filter(({ length }) => length === 1).flat(), ...folds.filter(({ length }) => length > 1)]
  const sets = POSTER_SETS.flatMap((item) => {
    const own = LIBRARY.filter((poster) => poster.set.id === item.id)
    return own.some(matches) ? [{ item, own }] : []
  })
  const address = (setId: string | undefined, q: string, poster?: string, view: LibrarySearch['view'] | null = search.view): LibrarySearch => ({ ...(view && !setId ? { view } : {}), ...(setId ? { set: setId } : {}), ...(q.trim() ? { q: q.trim() } : {}), ...(poster ? { poster } : {}) })
  const { show, viewer, remix, opening } = usePosterViewer(runs, openPage, search.poster, (poster, push) => onSearch(address(set?.id, query, poster), push))
  const nameOf = (item: { name: string; zh: string }) => (locale === 'zh' ? item.zh : item.name)
  const go = (setId: string | undefined, q: string, push?: boolean, view: LibrarySearch['view'] | null = search.view) => {
    setQuery(q)
    onSearch(address(setId, q, undefined, view), push)
  }

  // The sheet stays from one wall to the next: each starts at its top.
  const top = useRef<HTMLDivElement>(null)
  const place = set?.id ?? tab
  const placed = useRef(place)
  useLayoutEffect(() => {
    if (placed.current === place) return
    placed.current = place
    top.current?.closest('[data-slot="scroll-area-viewport"], [data-slot="app-view-main"]')?.scrollTo(0, 0)
  }, [place])

  return (
    <div ref={top} className="wall">
      <h1 className="visually-hidden">{t('library.title')}</h1>
      <SearchField className="wall__search" size="lg" aria-label={t('library.searchAll')} placeholder={t('library.searchAll')} value={query} onValueChange={(next) => go(set?.id, next)} />
      {set ? (
        <div className="wall__head">
          <Button variant="ghost" tone="muted" size="icon-sm" edge="start" aria-label={t('library.backToSets')} onClick={() => go(undefined, '', true, 'sets')}>
            <ArrowLeft aria-hidden />
          </Button>
          <h2>{nameOf(set)}</h2>
          <span className="home__count">{t('library.count', { count: tiles.length })}</span>
        </div>
      ) : (
        <div className="wall__bar">
          <Tabs value={tab} onValueChange={(next) => go(undefined, query, true, next === 'sets' ? 'sets' : null)}>
            <TabsList aria-label={t('library.title')} variant="underline">
              <TabsTrigger value="posters">
                {t('library.posters')} <span className="home__count">{tiles.length}</span>
              </TabsTrigger>
              <TabsTrigger value="sets">
                {t('library.setsTab')} <span className="home__count">{sets.length}</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <Button variant="outline" size="sm" render={<a href={LIBRARY_CANVAS_HREF} />}>
            <Orbit aria-hidden />
            <span className="wall__explore">{t('library.canvas')}</span>
          </Button>
        </div>
      )}
      {!set && tab === 'sets' ? (
        <ul className="wall__sets">
          {sets.map(({ item, own }) => (
            <li key={item.id}>
              <Card
                variant="ghost"
                padding="none"
                className="home-tile__link"
                render={
                  <a
                    href={`#/library?set=${item.id}`}
                    onClick={(event) => {
                      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                      event.preventDefault()
                      go(item.id, '', true)
                    }}
                  />
                }
              >
                <span className="wall__cover">
                  {own.slice(0, COVER).map((poster) => (
                    <img key={poster.key} src={poster.tile} alt="" loading="lazy" decoding="async" draggable={false} />
                  ))}
                </span>
                <span className="home-tile__text">
                  <span className="home-tile__name">{nameOf(item)}</span>
                  <span className="home-tile__note">{t('library.count', { count: own.length })}</span>
                </span>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <PosterWall tiles={tiles} onOpen={show} onRemix={(poster) => void remix(poster)} opening={opening} />
      )}
      {(tab === 'sets' && !set ? sets : tiles).length ? null : (
        <div className="library__none">
          <p>{t('library.none')}</p>
          <Button variant="outline" size="sm" onClick={() => go(undefined, '')}>
            {t('library.clear')}
          </Button>
        </div>
      )}
      {viewer}
    </div>
  )
}

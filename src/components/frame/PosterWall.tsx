import { Button } from '@atom63/ui-react'
import { PencilRuler } from 'lucide-react'
import { useI18n } from '../../i18n/context'
import { posterHref } from '../../lib/routes'
import { posterTitle, type LibraryPoster } from '../../library'

interface PosterWallProps {
  /** `opens` is the version that opens as a page. */
  tiles: readonly { poster: LibraryPoster; opens?: LibraryPoster; count: number }[]
  onOpen: (poster: LibraryPoster, from: HTMLElement) => void
  onRemix: (poster: LibraryPoster) => void
  /** The poster being opened as a page. */
  opening?: string
}

/** A wall of posters, as pictures alone: the name and the way in come with the pointer or the focus. */
export function PosterWall({ tiles, onOpen, onRemix, opening }: PosterWallProps) {
  const { t, locale } = useI18n()
  return (
    <ul className="poster-wall">
      {tiles.map(({ poster, opens, count }) => {
        const title = posterTitle(poster, locale)
        return (
          <li key={poster.key} className="poster-wall__tile" data-tall={poster.width / poster.height < 0.78 || undefined} data-busy={(!!opening && opening === opens?.key) || undefined}>
            {/* eslint-disable-next-line atom63/no-raw-control -- a picture that is a link: no box of a component around it */}
            <a
              className="poster-wall__link"
              href={posterHref(poster.key)}
              aria-label={title}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                event.preventDefault()
                onOpen(poster, event.currentTarget.querySelector('img')!)
              }}
            >
              <img data-poster={poster.key} src={poster.tile} width={poster.width} height={poster.height} alt="" loading="lazy" decoding="async" draggable={false} />
            </a>
            <div className="poster-wall__bar">
              <span className="poster-wall__name">
                <span>{title}</span>
                {count > 1 ? <span className="poster-wall__note">{t('library.versions', { count })}</span> : opens ? null : <span className="poster-wall__note">{t('library.lookOnly')}</span>}
              </span>
              {opens ? (
                <Button variant="overlay" size="sm" loading={opening === opens.key} aria-label={`${t('library.remix')} ${title}`} onClick={() => onRemix(opens)}>
                  <PencilRuler aria-hidden />
                  {t('library.remix')}
                </Button>
              ) : null}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

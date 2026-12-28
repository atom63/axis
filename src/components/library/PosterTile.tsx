import { useI18n } from '../../i18n/context'
import { posterHref } from '../../lib/routes'
import { posterTitle, type LibraryPoster } from '../../library'
import { HomeTile } from '../home/HomeTile'

interface PosterTileProps {
  poster: LibraryPoster
  note?: string
}

/** A poster as a tile that leads to it in the library. */
export function PosterTile({ poster, note }: PosterTileProps) {
  const { locale } = useI18n()
  return (
    <HomeTile
      href={posterHref(poster.key)}
      name={posterTitle(poster, locale)}
      note={note}
      picture={() => <img data-poster={poster.key} src={poster.tile} width={poster.width} height={poster.height} alt="" loading="lazy" decoding="async" draggable={false} />}
    />
  )
}

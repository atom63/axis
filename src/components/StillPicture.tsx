import { Skeleton } from '@atom63/ui-react'
import { useOwnStill, type OwnStill } from '../render/ownStills'

interface StillPictureProps {
  /** The picture drawn ahead, fetched once it is near the screen. */
  src?: string | null
  /** The same with the photo in use, which takes its place once it is drawn. */
  own?: OwnStill
  className?: string
  /** The class while there is no picture. */
  waiting?: string
}

/** A small picture of what a tool makes. */
export function StillPicture({ src, own, className, waiting = className }: StillPictureProps) {
  const drawn = useOwnStill(own)
  const href = drawn ?? src
  return href ? <img className={className} src={href} alt="" loading="lazy" decoding="async" draggable={false} data-own={drawn ? '' : undefined} /> : <Skeleton className={waiting} />
}

import { Button } from '@atom63/ui-react'
import { useI18n } from '../i18n/context'

interface SectionHeadProps {
  name: string
  open: boolean
  /** Opens or closes the section; without it everything shows and the head is a title alone. */
  onToggle?: () => void
}

/** The name of a section of the library. The whole row opens and closes it, not the word at its end alone. */
export function SectionHead({ name, open, onToggle }: SectionHeadProps) {
  const { t } = useI18n()
  const word = t(open ? 'page.library.less' : 'page.library.all')
  return (
    <div className="library-section__header">
      <h2>
        {onToggle ? (
          <Button className="library-section__toggle" variant="ghost" tone="muted" size="sm" edge="both" aria-expanded={open} aria-label={`${name}: ${word}`} onClick={onToggle}>
            <span className="library-section__name">{name}</span>
            <span className="library-section__word">{word}</span>
          </Button>
        ) : (
          name
        )}
      </h2>
    </div>
  )
}

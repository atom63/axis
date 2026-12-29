import { useI18n } from '../i18n/context'

interface OpeningProps {
  /** What is on its way, when it is not a page that opens. */
  label?: string
  /** How much is left of it. */
  note?: string
}

/** Says that a page is on its way; CSS holds it back for a moment, as most waits are too short to read. */
export function Opening({ label, note }: OpeningProps) {
  const { t } = useI18n()
  return (
    <p className="studio-opening" role="status">
      <span className="studio-opening__label">{label ?? t('page.opening')}</span>
      {note ? <span className="studio-opening__note">{note}</span> : null}
    </p>
  )
}

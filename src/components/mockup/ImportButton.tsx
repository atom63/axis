import { Button } from '@atom63/ui-react'
import { Import } from 'lucide-react'
import { useRef } from 'react'
import { useI18n } from '../../i18n/context'
import { ImportInput } from './ImportInput'

/** Opens the browser's file picker and hands on what was chosen. */
export function ImportButton({ onFile }: { onFile: (file: File) => void }) {
  const { t } = useI18n()
  const picker = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button size="sm" onClick={() => picker.current?.click()}>
        <Import aria-hidden />
        {t('record.import')}
      </Button>
      <ImportInput ref={picker} onFile={onFile} />
    </>
  )
}

import { useState } from 'react'
import { TextareaField } from '../components/fields'
import { useI18n } from '../i18n/context'
import type { LayoutEditor } from './useLayoutEditor'
import { useTypedWords } from './useTypedWords'

/** The words of a text element. A page has no empty text, so the field holds an emptied one until something is typed. */
export function WordsField({ id, editor, element, text }: { id: string; editor: LayoutEditor; element: string; text: string }) {
  const { t } = useI18n()
  const [typed, setTyped] = useState<string>()
  const write = useTypedWords(editor, [element], text)
  return (
    <TextareaField
      id={id}
      label={t('page.words')}
      value={typed ?? text}
      onChange={(value) => {
        setTyped(value.trim() ? undefined : value)
        if (value.trim()) write(value)
      }}
    />
  )
}

import { useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/messages/zh'
import type { Family } from './families'

/** The name of a typeface, in the interface's language where it has none of its own. */
export function useFamilyName() {
  const { t } = useI18n()
  return ({ id, name }: Family) => name ?? t(`page.family.${id}` as MessageKey)
}

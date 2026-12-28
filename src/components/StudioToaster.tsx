import { Toaster } from '@atom63/ui-react'
import { useAppUpdate } from '@atom63/ui-react/inform/react'
import { useCompact } from '../hooks/useCompact'
import { useI18n } from '../i18n/context'

/** The DS Toaster for results that finish while their surface is closed (a loop export), and for a newer version of the studio. */
export function StudioToaster() {
  const { t } = useI18n()
  const compact = useCompact()
  // It only offers: reloading by itself could take work with it.
  useAppUpdate({
    buildId: import.meta.env.A63_BUILD_ID,
    enabled: import.meta.env.PROD,
    title: t('update.title'),
    description: t('update.description'),
    actionLabel: t('update.action'),
    // It stays until it is answered, and on a phone the tab bar and the editor's controls are at the bottom.
    ...(compact && { position: 'top-center' }),
  })
  return (
    <Toaster
      position="bottom-right"
      statusLabels={{ success: t('toast.success'), error: t('toast.error'), info: t('toast.info'), warning: t('toast.warning'), loading: t('toast.loading') }}
    />
  )
}

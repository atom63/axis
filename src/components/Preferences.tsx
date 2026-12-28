import { Button, SidebarMenuButton, SidebarMenuItem } from '@atom63/ui-react'
import { Languages } from 'lucide-react'
import { useI18n } from '../i18n/context'
import { LOCALE_SWITCH_LABELS } from '../i18n/locale'
import { AppearanceMenu } from './AppearanceMenu'
import { Hint } from './Hint'

/** The interface's own settings, the same on every page: its language and its appearance. As icons, or as `rows` of a menu. */
export function Preferences({ rows }: { rows?: boolean }) {
  const { locale, setLocale } = useI18n()
  const other = locale === 'zh' ? 'en' : 'zh'
  if (rows)
    return (
      <>
        <SidebarMenuItem>
          <SidebarMenuButton tooltip={LOCALE_SWITCH_LABELS[other]} lang={other === 'zh' ? 'zh-CN' : 'en'} onClick={() => setLocale(other)}>
            <Languages aria-hidden />
            <span>{LOCALE_SWITCH_LABELS[other]}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
        <SidebarMenuItem>
          <AppearanceMenu row />
        </SidebarMenuItem>
      </>
    )
  return (
    <>
      <Hint label={LOCALE_SWITCH_LABELS[other]}>
        <Button variant="ghost" tone="muted" size="icon-sm" lang={other === 'zh' ? 'zh-CN' : 'en'} aria-label={LOCALE_SWITCH_LABELS[other]} onClick={() => setLocale(other)}>
          <Languages aria-hidden />
        </Button>
      </Hint>
      <AppearanceMenu />
    </>
  )
}

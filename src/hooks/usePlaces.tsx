import { ScrollArea, TabBar } from '@atom63/ui-react'
import { FolderOpen, LayoutTemplate, Shapes } from 'lucide-react'
import { RAIL_WIDTH, StudioRail } from '../components/StudioRail'
import { useI18n } from '../i18n/context'
import { HOME_HREF, LAYOUT_HREF, TOOLS_INDEX_HREF } from '../lib/routes'
import { useMediaQuery } from './useMediaQuery'

/** AppView draws its rail from this width (Tailwind's `md`). */
const RAIL_QUERY = '(min-width: 48rem)'

/** The window has room for the rail, which carries the language and the appearance. */
export function useRailed() {
  return useMediaQuery(RAIL_QUERY)
}

/** The local workspace's pages: the folder, the tools and the layout editor. The site has the menu of `StudioFrame`. */
export type Place = 'home' | 'tools' | 'layout'

/** For AppView, on a page with no parts of its own to list: the workspace's pages in the rail, or in a bar at the foot of a narrow window. */
export function usePlaces(current?: Place) {
  const { t } = useI18n()
  const railed = useRailed()
  const places = [
    { id: 'home' as const, label: t('workspace.folder'), icon: FolderOpen, href: HOME_HREF },
    { id: 'tools' as const, label: t('index.tools'), icon: Shapes, href: TOOLS_INDEX_HREF },
    { id: 'layout' as const, label: t('page.title'), icon: LayoutTemplate, href: LAYOUT_HREF },
  ]
  return {
    rail: (
      <div className="rail-scroll">
        <ScrollArea orientation="vertical">
          <StudioRail<Place> items={places} current={current} />
        </ScrollArea>
      </div>
    ),
    railLabel: t('nav.home'),
    railWidth: RAIL_WIDTH,
    tabBar: railed ? undefined : (
      <TabBar label={t('nav.sections')} items={places.map(({ id, label, icon: Icon, href }) => ({ href, icon: <Icon />, label, current: id === current }))} />
    ),
  }
}

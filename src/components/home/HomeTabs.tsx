import { TabBar } from '@atom63/ui-react'
import { Disc3, Files, Images, Shapes } from 'lucide-react'
import { useI18n } from '../../i18n/context'
import { GRAPHICS_HREF, LIBRARY_HREF, MINE_HREF, RECORD_HREF } from '../../lib/routes'

/** The places the phone's bar goes to: the finished posters, the pages kept here, the graphics a page can start from, and the mockups. */
export type HomePlace = 'mine' | 'library' | 'graphics' | 'record'

/** The bar at the foot of the phone's first screens. */
export function HomeTabs({ current }: { current: HomePlace }) {
  const { t } = useI18n()
  return (
    <TabBar
      label={t('nav.places')}
      items={[
        { href: LIBRARY_HREF, icon: <Images />, label: t('library.title'), current: current === 'library' },
        { href: MINE_HREF, icon: <Files />, label: t('index.mine'), current: current === 'mine' },
        { href: GRAPHICS_HREF, icon: <Shapes />, label: t('index.tools'), current: current === 'graphics' },
        { href: RECORD_HREF, icon: <Disc3 />, label: t('record.place'), current: current === 'record' },
      ]}
    />
  )
}

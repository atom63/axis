import { ScrollArea } from '@atom63/ui-react'
import { AppView } from '@atom63/ui-react/layout'
import { Brand } from '../components/Brand'
import { WallView } from '../components/frame/WallView'
import { BackToTop } from '../components/home/BackToTop'
import { HomeTabs } from '../components/home/HomeTabs'
import { TopBar } from '../components/TopBar'
import { useCompact } from '../hooks/useCompact'
import { usePlaces } from '../hooks/usePlaces'
import { useI18n } from '../i18n/context'
import { usePages } from '../layout-editor/usePages'
import type { LibrarySearch } from '../lib/routes'
import { workspaceEnabled } from '../workspace/api'

interface LibraryPageProps {
  /** What the address asks for: a poster shown large, one set, words to search for. */
  search: LibrarySearch
  /** Puts it in the address; `push` as a step the back button undoes. */
  onSearch: (search: LibrarySearch, push?: boolean) => void
}

/** The library on a phone and in the local workspace: the wall of the site's window, in the frame each of them has. */
export function LibraryPage({ search, onSearch }: LibraryPageProps) {
  const places = usePlaces()
  const compact = useCompact()
  const { t } = useI18n()
  const { openPage } = usePages()
  const wall = <WallView search={search} onSearch={onSearch} openPage={openPage} />

  if (compact)
    return (
      <AppView layout="phone" className="home home--phone" overlay={<BackToTop />} tabBar={workspaceEnabled ? places.tabBar : <HomeTabs current="library" />}>
        {workspaceEnabled ? (
          <header className="home__header">
            <Brand crumb={t('library.title')} />
          </header>
        ) : null}
        {wall}
      </AppView>
    )
  return (
    <AppView chrome="flush" className="studio-shell home" topBar={<TopBar crumb={t('library.title')} />} {...places}>
      <ScrollArea orientation="vertical">{wall}</ScrollArea>
    </AppView>
  )
}

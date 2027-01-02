import { Button, DropdownMenuItem, ScrollArea } from '@atom63/ui-react'
import { AppView } from '@atom63/ui-react/layout'
import { FolderOpen, MessageCircle, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { Brand } from '../components/Brand'
import { OpenedPalette } from '../components/OpenedPalette'
import { HomeTabs, type HomePlace } from '../components/home/HomeTabs'
import { HomeTile } from '../components/home/HomeTile'
import { SamplePreview } from '../components/home/SamplePreview'
import { MoreTools, ToolTiles } from '../components/home/ToolTiles'
import { MockupPlace } from '../components/mockup/MockupPlace'
import { ObjectPlace } from '../components/object/ObjectPlace'
import { PosterTile } from '../components/library/PosterTile'
import { TopBar } from '../components/TopBar'
import { useCompact } from '../hooks/useCompact'
import { useHomeCommands } from '../hooks/useHomeCommands'
import { usePlaces } from '../hooks/usePlaces'
import { useI18n } from '../i18n/context'
import { pageContent } from '../layout-editor/pageStore'
import { usePages } from '../layout-editor/usePages'
import { newPageId, pagePicture } from '../lib/keptPages'
import { PAGE_SAMPLES } from '../lib/pageSamples'
import { FEEDBACK_HREF, LIBRARY_HREF, newPageHref, pageHref, mockupHref, samplePageHref, toolHref } from '../lib/routes'
import { coverOf } from '../mockup/look'
import { LIBRARY, libraryPicks } from '../library'
import { foldVersions } from '../library/fold'
import { HOME_TOOLS, NEWEST_TOOLS } from '../tools/catalog'
import { workspaceEnabled } from '../workspace/api'

interface IndexPageProps {
  /** The tool opened last in the local workspace, offered as "continue" in the search. */
  lastToolId?: string
  /** The part a phone shows. */
  place?: Exclude<HomePlace, 'library'>
  /** The kind of mockup asked for, in their place. */
  as?: string
}

/** Posters of the library offered to someone with no page yet. */
const PICKS = libraryPicks(12)
/** As the library counts them: a poster and its versions are one. */
const POSTERS = foldVersions(LIBRARY).length
/** The samples with a tile: what a page does that no tool's picture shows. */
const PAGE_TILES = PAGE_SAMPLES.filter((sample) => sample !== 'lamp')

/**
 * On a phone, the pages kept in this browser, the one changed last first, or the graphics a new page can start
 * from, with a bar at its foot to go between them and the library, which is home. The local workspace, where the layout editor does
 * not work yet, shows the tools alone and opens each one's own page. A window of the site has `HomePage`.
 */
export function IndexPage({ lastToolId, place = 'mine', as }: IndexPageProps) {
  const compact = useCompact()
  const editing = !workspaceEnabled
  const places = usePlaces('tools')
  const { t, ago, locale } = useI18n()
  const [searching, setSearching] = useState(false)
  const [blankId, setBlankId] = useState(newPageId)
  const picker = useRef<HTMLInputElement>(null)
  const keptHere = usePages()
  const { pages, nameOf, openFile, actions, dialog } = keptHere
  const kept = editing ? pages.filter(pageContent).sort((a, b) => b.at - a.at) : []
  /** Someone with no page yet finds a few posters to start from under the blank page. */
  const shows = { mine: editing && place === 'mine', library: editing && place === 'mine' && !kept.length, graphics: !editing || place === 'graphics' }

  const blank = (
    <HomeTile key="blank" href={pageHref(blankId)} name={t('index.blank')} blank picture={() => <Plus aria-hidden />} onFollow={() => setBlankId(newPageId())} />
  )
  const commands = useHomeCommands({ lastToolId, kept, nameOf, create: actions.create, show: actions.show, openFile: () => picker.current?.click(), open: searching })

  const content = (
    <>
      <div className="home__content">
        {editing && place === 'mockup' ? <MockupPlace as={as} pages={keptHere} heading="h2" /> : null}
        {editing && place === 'object' ? <ObjectPlace heading="h2" /> : null}
        {shows.mine ? (
          <section className="home__section" aria-labelledby="home-mine">
            <div className="home__heading">
              <h2 id="home-mine">{t('index.mine')}</h2>
              {kept.length ? <span className="home__count">{kept.length}</span> : null}
            </div>
            <ul className="home__tiles home__pages">
              {blank}
              {kept.map(({ id, at }) => {
                const picture = pagePicture(id)
                return (
                  <HomeTile
                    key={id}
                    href={pageHref(id)}
                    name={nameOf(id)}
                    note={ago(at)}
                    picture={() => (picture ? <img src={picture} alt="" draggable={false} /> : null)}
                    menu={
                      <>
                        <DropdownMenuItem onClick={() => actions.rename(id)}>{t('page.rename')}</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => actions.copy(id)}>{t('page.duplicatePage')}</DropdownMenuItem>
                        <DropdownMenuItem render={<a href={mockupHref(coverOf(id))} />}>{t('mockup.open')}</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => actions.remove(id)}>{t('page.deletePage')}</DropdownMenuItem>
                      </>
                    }
                  />
                )
              })}
            </ul>
          </section>
        ) : null}
        {shows.library ? (
          <section className="home__section" aria-labelledby="home-library">
            <div className="home__heading">
              <h2 id="home-library">{t('library.title')}</h2>
              <div className="home__actions">
                <Button variant="ghost" tone="muted" size="sm" render={<a href={LIBRARY_HREF} />}>
                  {t('index.library.all', { count: POSTERS })}
                </Button>
              </div>
            </div>
            <ul className="home__tiles home__library">
              {PICKS.map((poster) => (
                <PosterTile key={poster.key} poster={poster} note={locale === 'zh' ? poster.set.zh : poster.set.name} />
              ))}
            </ul>
          </section>
        ) : null}
        {shows.graphics ? (
          <section className="home__section" aria-labelledby="home-start">
            <div className="home__heading">
              <h2 id="home-start">{t('index.tools')}</h2>
            </div>
            <ul className="home__tiles home__tools">
              <ToolTiles tools={editing ? HOME_TOOLS : NEWEST_TOOLS} hrefOf={editing ? newPageHref : toolHref} />
              {editing
                ? PAGE_TILES.map((sample) => (
                    <HomeTile
                      key={sample}
                      href={samplePageHref(sample)}
                      name={t(`index.sample.${sample}`)}
                      note={compact ? undefined : t(`index.sample.${sample}.line`)}
                      picture={(active) => <SamplePreview sample={sample} playing={active} />}
                    />
                  ))
                : null}
            </ul>
          </section>
        ) : null}
        {editing && shows.graphics ? <MoreTools /> : null}
      </div>
      {/* eslint-disable-next-line atom63/no-raw-control -- the browser's file picker; the button above opens it */}
      <input
        ref={picker}
        type="file"
        hidden
        accept="application/json,.json"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void openFile(file)
        }}
      />
      {dialog}
    </>
  )

  if (compact)
    return (
      <AppView layout="phone" className="home home--phone" tabBar={editing ? <HomeTabs current={place} /> : places.tabBar}>
        <header className="home__header">
          <Brand />
          {editing ? (
            <Button variant="ghost" tone="muted" size="icon-sm" aria-label={t('index.openFile')} onClick={() => picker.current?.click()}>
              <FolderOpen aria-hidden />
            </Button>
          ) : null}
          {editing ? (
            <Button variant="ghost" tone="muted" size="icon-sm" aria-label={t('nav.feedback')} render={<a href={FEEDBACK_HREF} target="_blank" rel="noreferrer" />}>
              <MessageCircle aria-hidden />
            </Button>
          ) : null}
        </header>
        {content}
      </AppView>
    )

  return (
    <AppView
      chrome="flush"
      className="studio-shell home"
      topBar={<TopBar home onSearch={() => setSearching(true)} />}
      {...places}
    >
      <ScrollArea orientation="vertical">{content}</ScrollArea>
      <OpenedPalette open={searching} onOpenChange={setSearching} items={commands} />
    </AppView>
  )
}

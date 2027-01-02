import { Button, DropdownMenuItem } from '@atom63/ui-react'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { StudioFrame, type FramePlace } from '../components/frame/StudioFrame'
import { WallView } from '../components/frame/WallView'
import { MockupPlace } from '../components/mockup/MockupPlace'
import { ObjectPlace } from '../components/object/ObjectPlace'
import { HomeTile } from '../components/home/HomeTile'
import { SamplePreview } from '../components/home/SamplePreview'
import { MoreTools, ToolTiles } from '../components/home/ToolTiles'
import { useI18n } from '../i18n/context'
import { pageContent } from '../layout-editor/pageStore'
import { usePages } from '../layout-editor/usePages'
import { newPageId, pagePicture } from '../lib/keptPages'
import { PAGE_SAMPLES } from '../lib/pageSamples'
import { HOME_HREF, pageHref, mockupHref, samplePageHref, type LibrarySearch } from '../lib/routes'
import { coverOf } from '../mockup/look'
import { HOME_TOOLS } from '../tools/catalog'

/** The samples with a tile: what a page does that no tool's picture shows. */
const PAGE_TILES = PAGE_SAMPLES.filter((sample) => sample !== 'lamp')
const NOTHING = () => {}

interface HomePageProps {
  place: FramePlace
  /** The kind of mockup asked for, in their place. */
  as?: string
  /** What the address asks of the library. */
  search?: LibrarySearch
  onSearch?: (search: LibrarySearch, push?: boolean) => void
}

/** The studio's places in a window: the finished posters, the pages kept in this browser, the tools a page can start from. */
export function HomePage({ place, as, search = {}, onSearch = NOTHING }: HomePageProps) {
  const { t, ago } = useI18n()
  const pages = usePages()
  const [blankId, setBlankId] = useState(newPageId)
  const { nameOf, actions } = pages
  const kept = pages.pages.filter(pageContent).sort((a, b) => b.at - a.at)

  const mine = (
    <div className="home__content">
      <section className="home__section" aria-labelledby="home-mine">
        <div className="home__heading">
          <h1 id="home-mine">{t('index.mine')}</h1>
          {kept.length ? <span className="home__count">{kept.length}</span> : null}
        </div>
        {kept.length ? null : (
          <div className="home__none">
            <p>{t('index.mine.none')}</p>
            <Button variant="outline" size="sm" render={<a href={HOME_HREF} />}>
              {t('index.mine.see')}
            </Button>
          </div>
        )}
        <ul className="home__tiles home__pages">
          <HomeTile href={pageHref(blankId)} name={t('index.blank')} blank picture={() => <Plus aria-hidden />} onFollow={() => setBlankId(newPageId())} />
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
    </div>
  )

  const graphics = (
    <div className="home__content">
      <section className="home__section" aria-labelledby="home-start">
        <div className="home__heading">
          <h1 id="home-start">{t('index.start')}</h1>
        </div>
        <ul className="home__tiles home__tools">
          <ToolTiles tools={HOME_TOOLS} />
          {PAGE_TILES.map((sample) => (
            <HomeTile key={sample} href={samplePageHref(sample)} name={t(`index.sample.${sample}`)} note={t(`index.sample.${sample}.line`)} picture={(active) => <SamplePreview sample={sample} playing={active} />} />
          ))}
        </ul>
      </section>
      <MoreTools />
    </div>
  )

  const mockup = (
    <div className="home__content">
      <MockupPlace as={as} pages={pages} heading="h1" />
    </div>
  )

  const object = (
    <div className="home__content">
      <ObjectPlace heading="h1" />
    </div>
  )

  return (
    <StudioFrame current={place} pages={pages}>
      {place === 'library' ? <WallView search={search} onSearch={onSearch} openPage={pages.openPage} /> : place === 'mine' ? mine : place === 'mockup' ? mockup : place === 'object' ? object : graphics}
    </StudioFrame>
  )
}

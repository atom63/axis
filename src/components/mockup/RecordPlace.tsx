import { Button } from '@atom63/ui-react'
import { useShown } from '../../hooks/useShown'
import { useI18n } from '../../i18n/context'
import { pageContent } from '../../layout-editor/pageStore'
import type { usePages } from '../../layout-editor/usePages'
import { pagePicture } from '../../lib/keptPages'
import { LIBRARY_HREF, recordHref } from '../../lib/routes'
import { recordOf } from '../../mockup/look'
import { HomeTile } from '../home/HomeTile'
import { ImportButton } from './ImportButton'

/** Where a record starts: the pages kept in this browser, each of which can be its cover, and a cover from a file. */
export function RecordPlace({ pages: { pages, nameOf, importFile }, heading: Heading }: { pages: ReturnType<typeof usePages>; heading: 'h1' | 'h2' }) {
  const { t, ago } = useI18n()
  // A label or a back is seen on its own cover's record.
  const covers = pages.filter((page) => pageContent(page) && recordOf(page.id) === page.id).sort((a, b) => b.at - a.at)
  const shown = useShown()
  const open = (id: string) => {
    if (shown.current) window.location.assign(recordHref(id, true))
  }
  return (
    <section className="home__section" aria-labelledby="home-record">
      <div className="home__heading">
        <Heading id="home-record">{t('record.title')}</Heading>
        <div className="home__actions">
          <ImportButton onFile={(file) => void importFile(file, open)} />
        </div>
      </div>
      <div className="home__none">
        <p>{t(covers.length ? 'record.start' : 'record.start.none')}</p>
        {covers.length ? null : (
          <Button variant="outline" size="sm" render={<a href={LIBRARY_HREF} />}>
            {t('index.mine.see')}
          </Button>
        )}
      </div>
      <ul className="home__tiles home__pages">
        {covers.map(({ id, at }) => {
          const picture = pagePicture(id)
          return <HomeTile key={id} href={recordHref(id, true)} name={nameOf(id)} note={ago(at)} picture={() => (picture ? <img src={picture} alt="" draggable={false} /> : null)} />
        })}
      </ul>
    </section>
  )
}

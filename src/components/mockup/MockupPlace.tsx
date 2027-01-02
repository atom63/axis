import { Button } from '@atom63/ui-react'
import { useShown } from '../../hooks/useShown'
import { useI18n } from '../../i18n/context'
import { pageContent } from '../../layout-editor/pageStore'
import type { usePages } from '../../layout-editor/usePages'
import { pagePicture } from '../../lib/keptPages'
import { LIBRARY_HREF, mockupHref, mockupsHref } from '../../lib/routes'
import { coverOf } from '../../mockup/look'
import { HomeTile } from '../home/HomeTile'
import { mockupKind, MOCKUPS } from '../../mockup/kinds'
import { ImportButton } from './ImportButton'
import { MockupKinds } from './MockupKinds'

/** Where a mockup starts: its kind, the pages kept in this browser, each of which can be its cover, and a cover from a file. */
export function MockupPlace({ as, pages: { pages, nameOf, importFile }, heading: Heading }: { as?: string; pages: ReturnType<typeof usePages>; heading: 'h1' | 'h2' }) {
  const { t, ago } = useI18n()
  const kind = (mockupKind(as) ?? MOCKUPS[0]).id
  // A label or a back is seen on its own cover's mockup.
  const covers = pages.filter((page) => pageContent(page) && coverOf(page.id) === page.id).sort((a, b) => b.at - a.at)
  const shown = useShown()
  const open = (id: string) => {
    if (shown.current) window.location.assign(mockupHref(id, kind, true))
  }
  return (
    <section className="home__section" aria-labelledby="home-mockup">
      <div className="home__heading">
        <Heading id="home-mockup">{t('mockup.title')}</Heading>
        <div className="home__actions">
          <ImportButton onFile={(file) => void importFile(file, open)} />
        </div>
      </div>
      <div className="mockup-kinds">
        <MockupKinds value={kind} onChange={(next) => window.location.replace(mockupsHref(next))} />
      </div>
      <div className="home__none">
        <p>{t(covers.length ? 'mockup.start' : 'mockup.start.none')}</p>
        {covers.length ? null : (
          <Button variant="outline" size="sm" render={<a href={LIBRARY_HREF} />}>
            {t('index.mine.see')}
          </Button>
        )}
      </div>
      <ul className="home__tiles home__pages">
        {covers.map(({ id, at }) => {
          const picture = pagePicture(id)
          return <HomeTile key={id} href={mockupHref(id, kind, true)} name={nameOf(id)} note={ago(at)} picture={() => (picture ? <img src={picture} alt="" draggable={false} /> : null)} />
        })}
      </ul>
    </section>
  )
}

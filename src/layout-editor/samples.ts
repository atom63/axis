import type { I18n } from '../i18n/context'
import type { PageSample } from '../lib/pageSamples'
import type { AxisPage } from '../page/types'
import { samplePage } from './document'
import { foldedPage } from './foldedPage'
import { sheetsPage } from './sheetsPage'

/** A sample with its words in the interface's language. */
export function pageSample(id: PageSample, t: I18n['t']): AxisPage {
  if (id === 'lamp') return samplePage({ title: t('page.sample.title'), name: t('page.sample.name'), body: t('page.sample.body') })
  if (id === 'sheets') return sheetsPage()
  const word = (name: 'title' | 'latin' | 'dates' | 'time' | 'kind' | 'programme' | 'line' | 'more' | 'place' | 'when') => t(`page.folded.${name}`)
  return foldedPage({ title: word('title'), latin: word('latin'), dates: word('dates'), time: word('time'), kind: word('kind'), programme: word('programme'), line: word('line'), more: word('more'), place: word('place'), when: word('when') })
}

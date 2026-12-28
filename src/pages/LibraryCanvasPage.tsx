import { Button, SegmentedControl } from '@atom63/ui-react'
import { ArrowLeft, Minus, Plus } from 'lucide-react'
import { useRef, useState } from 'react'
import { CanvasStage } from '../components/library/CanvasStage'
import { usePosterViewer } from '../components/library/usePosterViewer'
import { useI18n } from '../i18n/context'
import { usePages } from '../layout-editor/usePages'
import { LIBRARY_HREF, type LibraryCanvasSearch } from '../lib/routes'
import { LIBRARY } from '../library'
import type { PosterCanvas } from '../library/canvas/engine'
import { CANVAS_SHAPES, isCanvasShape } from '../library/canvas/shapes'
import { foldVersions } from '../library/fold'

const FOLDS = foldVersions(LIBRARY)
/** What opens together: a poster with its versions, or all that have none. */
const RUNS = [FOLDS.filter(({ length }) => length === 1).flat(), ...FOLDS.filter(({ length }) => length > 1)]

interface LibraryCanvasPageProps {
  search: LibraryCanvasSearch
  /** Puts it in the address; `push` as a step the back button undoes. */
  onSearch: (search: LibraryCanvasSearch, push?: boolean) => void
}

/** The library as one endless canvas: every poster in space, to wander through and to open. */
export function LibraryCanvasPage({ search, onSearch }: LibraryCanvasPageProps) {
  const { t } = useI18n()
  const { shape = 'wall' } = search
  const engineRef = useRef<PosterCanvas>(null)
  const [works, setWorks] = useState(true)
  const [made, setMade] = useState(0)
  const { openPage } = usePages()
  const inAddress = (next: LibraryCanvasSearch): LibraryCanvasSearch => ({ ...(next.shape && next.shape !== 'wall' ? { shape: next.shape } : {}), ...(next.poster ? { poster: next.poster } : {}) })
  const { show, viewer, shown } = usePosterViewer(RUNS, openPage, search.poster, (poster, push) => onSearch(inAddress({ shape, poster }), push))

  return (
    <main className="library-canvas">
      <h1 className="visually-hidden">{t('library.canvas.title')}</h1>
      {works ? (
        <CanvasStage key={made} shape={shape} shown={LIBRARY.find(({ key }) => key === search.poster) ?? shown} engineRef={engineRef} onOpen={show} onFail={() => setWorks(false)} onLost={() => setMade((now) => now + 1)} />
      ) : (
        <p className="library-canvas__failed">{t('library.canvas.failed')}</p>
      )}
      <div className="library-canvas__back">
        <Button variant="raised" size="sm" render={<a href={LIBRARY_HREF} />}>
          <ArrowLeft aria-hidden />
          {t('library.title')}
        </Button>
      </div>
      {works ? (
        <div className="library-canvas__dock">
          <SegmentedControl
            aria-label={t('library.canvas.shape')}
            value={shape}
            onValueChange={(next) => isCanvasShape(next) && onSearch(inAddress({ shape: next }))}
            items={CANVAS_SHAPES.map((value) => ({ value, label: t(`library.canvas.${value}`) }))}
          />
          <div className="library-canvas__zoom">
            <Button variant="ghost" tone="muted" size="icon" aria-label={t('library.canvas.closer')} onClick={() => engineRef.current?.zoom(0.45)}>
              <Plus aria-hidden />
            </Button>
            <Button variant="ghost" tone="muted" size="icon" aria-label={t('library.canvas.back')} onClick={() => engineRef.current?.zoom(-0.45)}>
              <Minus aria-hidden />
            </Button>
          </div>
        </div>
      ) : null}
      {viewer}
    </main>
  )
}

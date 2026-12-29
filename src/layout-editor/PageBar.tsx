import { Button, Popover, PopoverContent, PopoverTrigger, Separator } from '@atom63/ui-react'
import { ChartNoAxesGantt, Hand, Pause, Play } from 'lucide-react'
import type { ReactNode, Ref } from 'react'
import { FitScroll } from '../components/FitScroll'
import { Hint } from '../components/Hint'
import { useI18n } from '../i18n/context'
import { DrawControl } from './DrawControl'
import { GuidesToggle, RatioField, SnapToggle } from './ElementControls'
import { LibraryPart, type LibraryProps } from './Library'
import { LIBRARY_ICONS } from './libraryIcons'
import { PAGE_PARTS, type LibraryTab } from './libraryTabs'
import { SideSwitch } from './SideSwitch'
import type { Draw } from './useDraw'

interface PageBarProps {
  library: LibraryProps
  card: Draw
  guides: boolean
  onGuides: (on: boolean) => void
  snapping: boolean
  onSnapping: (on: boolean) => void
  /** The parts that are there: a sheet on the page has no effects. */
  tabs: readonly LibraryTab[]
  /** The part that is open. */
  part?: LibraryTab
  onPart: (part: LibraryTab | undefined) => void
  /** Missing where nothing moves. */
  onPlay?: () => void
  playing: boolean
  /** Missing where there is no timeline. */
  onTimeline?: () => void
  timeline: boolean
  /** The agent is at work on this poster, and says at the place what it does. */
  working: boolean
  onStop: () => void
  /** Where the canvas puts its zoom. */
  zoom: Ref<HTMLSpanElement>
}

function Part({ tab, library, open, onOpen }: { tab: (typeof PAGE_PARTS)[number]; library: LibraryProps; open: boolean; onOpen: (open: boolean) => void }) {
  const { t } = useI18n()
  const Icon = LIBRARY_ICONS[tab]
  return (
    <Popover open={open} onOpenChange={onOpen}>
      <PopoverTrigger render={<Button variant={open ? 'secondary' : 'ghost'} tone={open ? undefined : 'muted'} size="sm" aria-label={t(`page.library.${tab}`)} title={t(`page.library.${tab}`)} />}>
        <Icon aria-hidden />
        <span className="page-bar__word">{t(`page.library.${tab}`)}</span>
      </PopoverTrigger>
      <PopoverContent side="top" sideOffset={12} align="center" className="page-bar__panel" aria-label={t(`page.library.${tab}`)}>
        <FitScroll>
          <LibraryPart {...library} tab={tab} />
        </FitScroll>
      </PopoverContent>
    </Popover>
  )
}

const Group = ({ children }: { children: ReactNode }) => <div className="page-bar__group">{children}</div>
const Rule = () => <Separator orientation="vertical" className="page-bar__rule" />

/** At the foot of the canvas: what is set on the whole poster. While the agent works on it, the way to stop it. */
export function PageBar({ library, card, guides, onGuides, snapping, onSnapping, tabs, part, onPart, onPlay, playing, onTimeline, timeline, working, onStop, zoom }: PageBarProps) {
  const { t } = useI18n()
  const { editor } = library
  return (
    <div className="page-bar" role="group" aria-label={t('page.wholeBar')}>
      {working ? (
        <Group>
          <Button variant="secondary" size="sm" onClick={onStop}>
            <Hand aria-hidden />
            {t('agent.takeOver')}
          </Button>
        </Group>
      ) : (
        <>
          {card.ready ? (
            <>
              <DrawControl card={card} />
              <Rule />
            </>
          ) : null}
          <Group>
            <SideSwitch editor={editor} />
            <RatioField editor={editor} />
            <GuidesToggle guides={guides} onGuides={onGuides} />
            <SnapToggle snapping={snapping} onSnapping={onSnapping} />
          </Group>
          <Rule />
          <Group>
            {PAGE_PARTS.filter((tab) => tabs.includes(tab)).map((tab) => (
              <Part key={tab} tab={tab} library={library} open={tab === part} onOpen={(open) => onPart(open ? tab : undefined)} />
            ))}
          </Group>
          {onTimeline ? (
            <>
              <Rule />
              <Group>
                {onPlay && !timeline ? (
                  <Hint label={t(playing ? 'timeline.pause' : 'timeline.play')}>
                    <Button variant="ghost" tone="muted" size="icon-sm" aria-label={t(playing ? 'timeline.pause' : 'timeline.play')} onClick={onPlay}>
                      {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
                    </Button>
                  </Hint>
                ) : null}
                <Hint label={t('timeline.label')}>
                  <Button variant={timeline ? 'secondary' : 'ghost'} tone={timeline ? undefined : 'muted'} size="icon-sm" aria-label={t('timeline.label')} aria-pressed={timeline} onClick={onTimeline}>
                    <ChartNoAxesGantt aria-hidden />
                  </Button>
                </Hint>
              </Group>
            </>
          ) : null}
        </>
      )}
      <Rule />
      <span className="layout-zoom" ref={zoom} />
    </div>
  )
}

import { Button } from '@atom63/ui-react'
import type { LucideIcon } from 'lucide-react'
import { useI18n } from '../i18n/context'
import { HOME_HREF } from '../lib/routes'
import { AppLogoSymbol } from './AppLogo'
import { Preferences } from './Preferences'

/** Of the rail, in every page that has one: the columns after it start at the same place. */
export const RAIL_WIDTH = '5rem'

interface StudioRailProps<Id extends string> {
  /** An item with an address is a link to that page. */
  items: readonly { id: Id; label: string; icon: LucideIcon; href?: string }[]
  /** The part of the page that is open or in view. */
  current?: Id
  /** The items open and close a panel, so they are pressed or not; else they say where the page is. */
  toggles?: boolean
  /** Starts with the mark, which goes home. */
  mark?: boolean
  onPick?: (id: Id) => void
}

/** The window's first column, the same on every page: the parts of the page or the studio's pages, and the interface's settings at its foot. */
export function StudioRail<Id extends string>({ items, current, toggles, mark, onPick }: StudioRailProps<Id>) {
  const { t } = useI18n()
  const links = items.some(({ href }) => href)
  const buttons = items.map(({ id, label, icon: Icon, href }) => {
    const on = id === current
    return (
      <Button
        key={id}
        variant={on ? 'secondary' : 'ghost'}
        tone={on ? undefined : 'muted'}
        size="tile"
        className="studio-rail__item"
        aria-pressed={toggles ? on : undefined}
        aria-current={!toggles && on ? (href ? 'page' : 'location') : undefined}
        // eslint-disable-next-line atom63/no-raw-control -- the Button's own link form, only for the items with an address
        render={href ? <a href={href} /> : undefined}
        onClick={onPick && (() => onPick(id))}
      >
        <Icon aria-hidden />
        {label}
      </Button>
    )
  })
  return (
    <div className="studio-rail" data-a63-ground="base">
      {mark ? (
        <Button className="studio-rail__home" variant="link" size="icon" aria-label={t('nav.home')} render={<a href={HOME_HREF} />}>
          <AppLogoSymbol size={24} />
        </Button>
      ) : null}
      {links ? <nav className="studio-rail__places" aria-label={t('nav.sections')}>{buttons}</nav> : buttons}
      <div className="studio-rail__foot">
        <Preferences />
      </div>
    </div>
  )
}

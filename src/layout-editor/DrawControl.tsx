import { Button, DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuTrigger } from '@atom63/ui-react'
import { ChevronDown, Dices } from 'lucide-react'
import { SwitchField } from '../components/fields'
import { Hint } from '../components/Hint'
import { useI18n } from '../i18n/context'
import { DRAWN_PARTS } from '../lib/drawnParts'
import type { Draw } from './useDraw'

/** Draws a card, and beside it what a card may change. */
export function DrawControl({ card }: { card: Draw }) {
  const { t } = useI18n()
  return (
    <div className="page-bar__group">
      <Hint label={t('page.draw.hint')} keys="R">
        <Button size="sm" loading={card.busy} disabled={card.disabled} onClick={() => void card.draw()}>
          <Dices aria-hidden />
          {t('page.draw')}
        </Button>
      </Hint>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" tone="muted" size="icon-sm" aria-label={t('page.draw.parts')} title={t('page.draw.parts')} />}>
          <ChevronDown aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" sideOffset={12}>
          <DropdownMenuGroup>
            <DropdownMenuLabel>{t('page.draw.parts')}</DropdownMenuLabel>
            {DRAWN_PARTS.map((part) => (
              <DropdownMenuCheckboxItem key={part} checked={card.parts.includes(part)} disabled={card.parts.length === 1 && card.parts[0] === part} onCheckedChange={(on) => card.toggle(part, on)}>
                {t(`page.draw.parts.${part}`)}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

/** What a card may change, as a phone's panel. */
export function DrawnParts({ card }: { card: Draw }) {
  const { t } = useI18n()
  return DRAWN_PARTS.map((part) => (
    <SwitchField key={part} id={`drawn-${part}`} label={t(`page.draw.parts.${part}`)} checked={card.parts.includes(part)} disabled={card.parts.length === 1 && card.parts[0] === part} onChange={(on) => card.toggle(part, on)} />
  ))
}

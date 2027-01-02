import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@atom63/ui-react'
import { Check, Import, Pencil, WandSparkles } from 'lucide-react'
import { useI18n } from '../../i18n/context'
import { pagePicture } from '../../lib/keptPages'

interface SideTileProps {
  name: string
  /** What is on it now, small. */
  picture?: string
  round?: boolean
  onEdit: () => void
  /** The pages it can have instead. */
  pages?: { id: string; name: string }[]
  /** The page it has; without one it is made from the cover. */
  page?: string
  /** Without a page it is made from the cover again. */
  onPage: (page: string | undefined) => void
  /** Puts something from a file there. */
  onImport: () => void
}

/** One side of the mockup: what is on it, and a menu to change that. */
export function SideTile({ name, picture, round, onEdit, pages, page, onPage, onImport }: SideTileProps) {
  const { t } = useI18n()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" tone="muted" className="mockup-side" />}>
        <span className="mockup-side__both">
          <span className="mockup-side__picture" data-round={round || undefined}>
            {picture ? <img src={picture} alt="" draggable={false} /> : null}
          </span>
          <span className="mockup-side__name">{name}</span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="mockup-menu">
        <DropdownMenuItem onClick={onEdit}>
          <Pencil aria-hidden />
          {t('mockup.edit')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onImport}>
          <Import aria-hidden />
          {t('mockup.import')}
        </DropdownMenuItem>
        {page ? (
          <DropdownMenuItem onClick={() => onPage(undefined)}>
            <WandSparkles aria-hidden />
            {t('mockup.made')}
          </DropdownMenuItem>
        ) : null}
        {pages?.length ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>{t('mockup.pages')}</DropdownMenuLabel>
              {pages.map((item) => {
                const small = pagePicture(item.id)
                return (
                  <DropdownMenuItem key={item.id} onClick={() => onPage(item.id)}>
                    <span className="mockup-menu__picture">{small ? <img src={small} alt="" /> : null}</span>
                    <span className="mockup-menu__name">{item.name}</span>
                    {item.id === page ? <Check aria-label={t('mockup.chosen')} /> : null}
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuGroup>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

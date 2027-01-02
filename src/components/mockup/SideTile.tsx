import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@atom63/ui-react'
import { Check, Pencil, WandSparkles } from 'lucide-react'
import { useI18n } from '../../i18n/context'
import { pagePicture } from '../../lib/keptPages'

interface SideTileProps {
  name: string
  /** What is on it now, small. */
  picture?: string
  round?: boolean
  onEdit: () => void
  /** The pages it can have instead; the cover itself has none. */
  pages?: { id: string; name: string }[]
  /** The page it has; without one it is made from the cover. */
  page?: string
  onPage?: (page: string | undefined) => void
}

/** One side of the record: what is on it, and a menu to change that. */
export function SideTile({ name, picture, round, onEdit, pages, page, onPage }: SideTileProps) {
  const { t } = useI18n()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" tone="muted" className="record-side" />}>
        <span className="record-side__both">
          <span className="record-side__picture" data-round={round || undefined}>
            {picture ? <img src={picture} alt="" draggable={false} /> : null}
          </span>
          <span className="record-side__name">{name}</span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="record-menu">
        <DropdownMenuItem onClick={onEdit}>
          <Pencil aria-hidden />
          {t('record.edit')}
        </DropdownMenuItem>
        {onPage ? (
          <>
            {page ? (
              <DropdownMenuItem onClick={() => onPage(undefined)}>
                <WandSparkles aria-hidden />
                {t('record.made')}
              </DropdownMenuItem>
            ) : null}
            {pages?.length ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel>{t('record.pages')}</DropdownMenuLabel>
                  {pages.map((item) => {
                    const small = pagePicture(item.id)
                    return (
                      <DropdownMenuItem key={item.id} onClick={() => onPage(item.id)}>
                        <span className="record-menu__picture">{small ? <img src={small} alt="" /> : null}</span>
                        <span className="record-menu__name">{item.name}</span>
                        {item.id === page ? <Check aria-label={t('record.chosen')} /> : null}
                      </DropdownMenuItem>
                    )
                  })}
                </DropdownMenuGroup>
              </>
            ) : null}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

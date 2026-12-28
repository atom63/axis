import { Button } from '@atom63/ui-react'
import { ChevronDown } from 'lucide-react'
import { useId, useState } from 'react'
import { useCompact } from '../../hooks/useCompact'
import { useI18n } from '../../i18n/context'
import { newPageHref } from '../../lib/routes'
import { MORE_TOOLS, type ToolCatalogEntry } from '../../tools/catalog'
import { HomeTile } from './HomeTile'
import { ToolPreview } from './ToolPreview'

interface ToolTilesProps {
  tools: readonly ToolCatalogEntry[]
  hrefOf?: (tool: string) => string
}

/** Tools as pictures, each opening a new page with its picture on it. */
export function ToolTiles({ tools, hrefOf = newPageHref }: ToolTilesProps) {
  const compact = useCompact()
  const { text, toolText } = useI18n()
  return tools.flatMap((entry) => {
    const tool = toolText(entry.toolId)
    if (!tool) return []
    return [
      <HomeTile
        key={entry.toolId}
        href={hrefOf(entry.toolId)}
        name={tool.name}
        note={compact ? undefined : text(`index.line.${entry.toolId}`, tool.description)}
        picture={(active) => <ToolPreview entry={entry} playing={active} />}
      />,
    ]
  })
}

/** The tools used less, there once asked for. */
export function MoreTools() {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const list = useId()
  return (
    <section className="home__section" aria-label={t('index.more')}>
      <h2 className="home__more">
        <Button variant="ghost" tone="muted" size="sm" edge="start" aria-expanded={open} aria-controls={open ? list : undefined} onClick={() => setOpen(!open)}>
          {t('index.more')}
          <span className="home__count">{MORE_TOOLS.length}</span>
          <ChevronDown aria-hidden />
        </Button>
      </h2>
      {open ? (
        <ul id={list} className="home__tiles home__more-tools">
          <ToolTiles tools={MORE_TOOLS} />
        </ul>
      ) : null}
    </section>
  )
}

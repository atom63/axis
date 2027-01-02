import {
  Button,
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
  Separator,
  Spinner,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetPanel,
  SheetTitle,
  SheetTrigger,
} from '@atom63/ui-react'
import { BookImage, Download, Images } from 'lucide-react'
import type { ReactNode } from 'react'
import { useI18n } from '../i18n/context'
import { EXPORT_SCALES, exportScaleOptions, type ExportScale } from '../lib/exportScales'
import { SelectField, SwitchField } from './fields'
import { FitScroll } from './FitScroll'


interface ToolExportMenuProps {
  canvas: { width: number; height: number }
  scale: ExportScale
  onScaleChange: (scale: ExportScale) => void
  /** The credit mark in the corner of the picture, on stills and loops. */
  mark: boolean
  onMarkChange: (mark: boolean) => void
  /** Whether the still comes with its SVG and its file; without this it always does. */
  sources?: { on: boolean; onChange: (on: boolean) => void }
  onExport: () => void
  /** Which export is under way. */
  exporting?: 'still' | 'versions'
  disabled: boolean
  /** For a page with more than one version: all of them at once. */
  versions?: { count: number; onExport: () => void }
  /** Shows the page as a mockup. */
  onMockup?: () => void
  /** The loop video section (`LoopExport`). */
  loop?: ReactNode
  /** Progress of a loop or of all the versions, shown on the trigger so it stays visible with the popover closed. */
  loopProgress?: { done: number; total: number }
  /** The phone's top bar: an icon-only trigger that opens a bottom sheet instead of a popover. */
  iconOnly?: boolean
  /** Editing a workspace file: the still is saved to `out/` beside it rather than downloaded. */
  toFolder?: boolean
}

/**
 * Export sits with the picture it exports, in the stage header: one trigger that opens the still
 * (PNG + SVG + its axis/1 configuration at a chosen size) and the loop video. On the phone it opens
 * as a bottom sheet above the dock.
 */
export function ToolExportMenu({ canvas, scale, onScaleChange, mark, onMarkChange, sources, onExport, exporting, disabled, versions, onMockup, loop, loopProgress, iconOnly, toFolder }: ToolExportMenuProps) {
  const { t } = useI18n()
  const label = loopProgress ? t('export.progress', { percent: Math.round((loopProgress.done / Math.max(1, loopProgress.total)) * 100) }) : t(exporting ? 'common.exporting' : 'export.trigger')
  const sign = exporting || loopProgress ? <Spinner aria-hidden /> : <Download aria-hidden />
  const body = (
    <>
      <SelectField
        id="tool-export-scale"
        label={t('export.size')}
        value={String(scale)}
        options={exportScaleOptions(t, canvas, EXPORT_SCALES)}
        onChange={(value) => onScaleChange(Number(value) as ExportScale)}
        description={scale === 4 ? t('export.printHint') : undefined}
      />
      <SwitchField id="tool-export-mark" label={t('export.mark')} checked={mark} onChange={onMarkChange} />
      {sources ? <SwitchField id="tool-export-sources" label={t('export.sources')} checked={sources.on} onChange={sources.onChange} /> : null}
      <Button variant="secondary" onClick={onExport} loading={exporting === 'still'} disabled={disabled || exporting === 'versions'}><Download size={15} aria-hidden />
        {toFolder ? t('workspace.exportStill') : t(sources && !sources.on ? 'export.png' : 'export.still', { scale })}
      </Button>
      {versions ? (
        <Button variant="secondary" onClick={versions.onExport} loading={exporting === 'versions'} disabled={disabled || exporting === 'still'}>
          <Images aria-hidden />
          {t('export.versions', { count: versions.count })}
        </Button>
      ) : null}
      {onMockup ? (
        <Button variant="secondary" onClick={onMockup}>
          <BookImage aria-hidden />
          {t('mockup.open')}
        </Button>
      ) : null}
      {loop ? (
        <>
          <Separator />
          {loop}
        </>
      ) : null}
    </>
  )
  if (iconOnly)
    return (
      <Sheet>
        <SheetTrigger render={<Button variant="ghost" tone="muted" size="icon" aria-label={label} className="tool-export__trigger" />}>
          {sign}
        </SheetTrigger>
        <SheetContent side="bottom" className="tool-export-sheet" closeProps={{ 'aria-label': t('export.close') }}>
          <SheetHeader>
            <SheetTitle>{t('export.stillTitle')}</SheetTitle>
            <SheetDescription>{t(sources ? 'export.pngDescription' : 'export.stillDescription')}</SheetDescription>
          </SheetHeader>
          <SheetPanel className="tool-export__body tool-export--sheet">{body}</SheetPanel>
        </SheetContent>
      </Sheet>
    )
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="primary" size="sm" className="tool-export__trigger" />}>
        {sign}
        {label}
      </PopoverTrigger>
      <PopoverContent align="end" className="tool-export">
        <FitScroll>
          <div className="tool-export__body">
            <PopoverHeader>
              <PopoverTitle>{t('export.stillTitle')}</PopoverTitle>
              <PopoverDescription>{t(sources ? 'export.pngDescription' : 'export.stillDescription')}</PopoverDescription>
            </PopoverHeader>
            {body}
          </div>
        </FitScroll>
      </PopoverContent>
    </Popover>
  )
}

import { SegmentedControl } from '@atom63/ui-react'
import { useI18n } from '../i18n/context'
import type { GraphicElement } from '../page/types'
import { patchElement } from './document'
import type { LayoutEditor } from './useLayoutEditor'

/** The tool a photo comes onto the page with, and what it shows of it. */
export const PHOTO_TOOL = 'subject-mask'
const VIEW = 'mask.view'
const VIEWS = ['cutout', 'photo'] as const

/** Whether a photo is cut out or whole; its other looks (silhouette, outline) are in its settings. */
export function PhotoCut({ editor, element: { id, tool }, fullWidth }: { editor: Pick<LayoutEditor, 'page' | 'edit'>; element: Pick<GraphicElement, 'id' | 'tool'>; fullWidth?: boolean }) {
  const { t } = useI18n()
  if (tool !== PHOTO_TOOL) return null
  const own = editor.page.elements.find((element): element is GraphicElement => element.id === id && 'tool' in element)
  const preset = own?.preset && own.preset !== 'cutout' ? own.preset : VIEWS[0]
  return (
    <SegmentedControl
      size="sm"
      fullWidth={fullWidth}
      aria-label={t('page.photo.cut')}
      items={VIEWS.map((view) => ({ value: view, label: t(`page.photo.${view}`) }))}
      value={String(own?.parameters?.[VIEW] ?? preset)}
      onValueChange={(view) =>
        editor.edit((now) => {
          const element = now.elements.find((item) => item.id === id)
          return element && 'tool' in element ? patchElement(now, id, { parameters: { ...element.parameters, [VIEW]: view } }) : now
        })
      }
    />
  )
}

import { useState, type DragEvent } from 'react'
import { useI18n } from '../i18n/context'
import { picturePresets } from '../layout-editor/libraryTabs'
import { showsOwnPhoto } from '../render/ownStills'
import { presetRequest } from '../render/stillRequests'
import { presetStill } from '../render/stills'
import type { ToolDefinition, ToolInputValues, ToolPreset } from '../tools/types'
import { StillPicture } from './StillPicture'

export type PresetStatus = 'current' | 'edited' | undefined

interface PresetGridProps {
  tool: ToolDefinition
  status: (preset: ToolPreset) => PresetStatus
  onPick: (preset: ToolPreset) => void
}

/** The presets of a tool's picture, each shown as the picture it makes. */
export function PresetGrid({ tool, status, onPick }: PresetGridProps) {
  // One name at a time under the pictures: the one pointed at, else the one in use.
  const [pointed, setPointed] = useState<ToolPreset>()
  const presets = picturePresets(tool)
  const named = pointed ?? presets.find((preset) => status(preset))
  return (
    <div className="preset-grid">
      <div className="preset-list__cards" onPointerLeave={() => setPointed(undefined)} onBlur={() => setPointed(undefined)}>
        {presets.map((preset) => {
          const state = status(preset)
          return (
            <PresetCard key={`${tool.id}/${preset.id}`} tool={tool} preset={preset} status={state} onPoint={() => setPointed(preset)} onPick={() => onPick(preset)} />
          )
        })}
      </div>
      <p className="preset-grid__name" aria-hidden>
        {named?.label}
      </p>
    </div>
  )
}

interface PresetCardProps {
  tool: ToolDefinition
  preset: ToolPreset
  status: PresetStatus
  /** The photo a pick keeps, which the picture then shows in place of the preset's own. */
  photo?: ToolInputValues
  onPick: () => void
  onPoint?: () => void
  /** Makes the card draggable; called when a drag starts. */
  onDragStart?: (event: DragEvent) => void
}

/** One preset as the picture it makes. */
export function PresetCard({ tool, preset, status, photo, onPick, onPoint, onDragStart, ...rest }: PresetCardProps) {
  const { t } = useI18n()
  return (
    // eslint-disable-next-line atom63/no-raw-control -- a pressable picture that says when it is edited; MediaTile's pressed state has no third value
    <button {...rest} type="button" className="preset-card" data-status={status} aria-pressed={status === 'current'} draggable={!!onDragStart} onDragStart={onDragStart} onPointerEnter={onPoint} onFocus={onPoint} onClick={onPick}>
      <span className="preset-card__picture">
        <StillPicture src={presetStill(tool.id, preset.id)} own={photo && showsOwnPhoto(tool.id) ? { tool: tool.id, request: presetRequest(tool, preset, photo) } : undefined} waiting="preset-card__waiting" />
        {status === 'edited' ? <span className="preset-card__edited">{t('presets.edited')}</span> : null}
      </span>
      <span className="visually-hidden">{preset.label}</span>
    </button>
  )
}

import { ToggleGroup, ToggleGroupItem } from '@atom63/ui-react'
import type { CSSProperties } from 'react'
import { ControlRow } from '../ControlRow'

interface SwatchRowProps {
  label: string
  value: string
  /** Each with the colour it shows. */
  options: { value: string; label: string; color: string }[]
  onChange: (value: string) => void
}

/** One colour of a few, by looking. */
export function SwatchRow({ label, value, options, onChange }: SwatchRowProps) {
  return (
    <ControlRow label={label}>
      <ToggleGroup variant="ghost" size="sm" className="color-swatches" aria-label={label} value={[value]} onValueChange={([next]) => next && onChange(String(next))}>
        {options.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value} data-value={option.value} className="color-swatches__item" aria-label={option.label} title={option.label}>
            {/* eslint-disable-next-line atom63/no-inline-style -- an artwork colour, as a custom property */}
            <span className="color-swatches__dot" style={{ '--swatch': option.color } as CSSProperties} />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </ControlRow>
  )
}

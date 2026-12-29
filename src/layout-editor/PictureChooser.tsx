import { Skeleton } from '@atom63/ui-react'
import type { SelectOption } from '../components/fields'
import { Chooser } from './Chooser'

interface PictureChooserProps {
  id: string
  label: string
  description?: string
  value: string
  options: SelectOption[]
  onPreview?: (value?: string) => void
  onChange: (value: string) => void
  boxed?: boolean
  disabled?: boolean
}

/** A choice among things that look different, each shown as what it makes. */
export function PictureChooser({ value, options, ...props }: PictureChooserProps) {
  const current = options.find((option) => option.value === value)
  return (
    <Chooser
      {...props}
      as="tiles"
      value={value}
      named={current?.label ?? value}
      options={options.map((option) => ({
        value: option.value,
        label: option.label,
        look: (
          <span className="chooser__tile">
            {option.picture ? <img className="chooser__picture" src={option.picture} alt="" loading="lazy" decoding="async" draggable={false} /> : <Skeleton className="chooser__picture" />}
            <span className="chooser__caption">{option.label}</span>
          </span>
        ),
      }))}
    >
      {current?.picture ? <img className="chooser__thumb" src={current.picture} alt="" draggable={false} /> : null}
      <span className="chooser__name">{current?.label ?? value}</span>
    </Chooser>
  )
}

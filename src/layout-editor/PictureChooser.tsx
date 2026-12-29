import type { SelectOption } from '../components/fields'
import { StillPicture } from '../components/StillPicture'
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
            <StillPicture className="chooser__picture" src={option.picture} own={option.own} />
            <span className="chooser__caption">{option.label}</span>
          </span>
        ),
      }))}
    >
      {current?.picture ? <StillPicture className="chooser__thumb" src={current.picture} own={current.own} /> : null}
      <span className="chooser__name">{current?.label ?? value}</span>
    </Chooser>
  )
}

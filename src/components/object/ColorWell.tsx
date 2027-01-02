import { Input } from '@atom63/ui-react'

interface ColorWellProps {
  id: string
  label: string
  /** `#rrggbb` */
  value: string
  onChange: (value: string) => void
}

/** Any colour, from the browser's own picker. */
export function ColorWell({ id, label, value, onChange }: ColorWellProps) {
  return <Input id={id} type="color" className="object-well" aria-label={label} title={label} value={value} onChange={(event) => onChange(event.currentTarget.value)} />
}

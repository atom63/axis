import {
  Field,
  FieldDescription,
  FieldLabel,
  Input,
  PropertyRow,
  Select,
  SelectItem,
  SelectContent,
  SelectTrigger,
  SelectValue,
  Slider,
  Switch,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
} from '@atom63/ui-react'
import { useState, type ChangeEvent, type CompositionEvent, type CSSProperties, type ReactNode } from 'react'
import { PictureChooser } from '../layout-editor/PictureChooser'
import type { OwnStill } from '../render/ownStills'
import { choiceLayout, lengthOf } from './choiceLayout'
import { Hint } from './Hint'
import { ControlRow } from './ControlRow'
import { useFieldRows } from './fieldRows'
import { ValueTrack } from './ValueTrack'

/**
 * The studio's labelled controls, composed from Atom63 parts: a Field (disabled state and
 * description) holding a PropertyRow (label, value readout, keyframe action) and the DS Select,
 * Slider, Input or Switch. Sliders stay neutral; the accent is kept for the main action.
 * In a desktop inspector (`FieldRows`) each is one row of a block instead: a number is a track as wide as the
 * row, and a few options stand side by side.
 */

export interface SelectOption {
  value: string
  label: string
  /** Colours shown before the label, such as a palette's ground, ink and accent. */
  swatch?: string[]
  /** A page's proportion, width by height, drawn before the label. */
  proportion?: number
  /** What it looks like, as the address of a picture; `null` while that is being drawn. A list of them opens as pictures. */
  picture?: string | null
  /** The same with the photo in use, to draw here. */
  own?: OwnStill
}

function OptionLabel({ option }: { option?: SelectOption }) {
  if (option?.proportion)
    return (
      <span className="studio-swatched">
        <span className="studio-proportion" aria-hidden>
          {/* eslint-disable-next-line atom63/no-inline-style -- a runtime proportion, as a custom property */}
          <span data-wide={option.proportion > 1 || undefined} style={{ '--proportion': option.proportion } as CSSProperties} />
        </span>
        {option.label}
      </span>
    )
  if (!option?.swatch) return option?.label
  return (
    <span className="studio-swatched">
      <span className="studio-swatch" aria-hidden>
        {option.swatch.map((color, index) => (
          // eslint-disable-next-line atom63/no-inline-style -- an artwork colour, as a custom property
          <span key={index} style={{ '--swatch': color } as CSSProperties} />
        ))}
      </span>
      {option.label}
    </span>
  )
}

interface SelectFieldProps {
  id: string
  label: ReactNode
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  /** Shows an option on the page while it is pointed at, in a list of pictures; `undefined` ends it. */
  onPreview?: (value?: string) => void
  disabled?: boolean
  description?: ReactNode
  className?: string
  /** A small control beside the label, such as the keyframe button. */
  action?: ReactNode
  /** Only the select, named for assistive tech by its label: for compact bars like the timeline's. */
  bare?: boolean
  /** A bare one without its box, among other quiet controls. */
  variant?: 'ghost'
  /** Off for a select low on the screen: the list then opens above or below the trigger, inside the viewport. */
  alignItemWithTrigger?: boolean
}

/** A description a control can carry itself: in a row it only shows as a tooltip. */
const said = (description: ReactNode) => (typeof description === 'string' ? description : undefined)

/** The longest label that leaves a text room to be written beside it. */
const BESIDE = 16

export function SelectField({ id, label, value, options, onChange, onPreview, disabled, description, className, action, bare, variant, alignItemWithTrigger }: SelectFieldProps) {
  const rows = useFieldRows()
  const plain = (look?: 'ghost') => (
    <Select items={options} value={value} disabled={disabled} onValueChange={(next) => next != null && onChange(String(next))}>
      <SelectTrigger id={id} aria-description={rows ? said(description) : undefined} size="sm" variant={look} aria-label={bare && typeof label === 'string' ? label : undefined}>
        <SelectValue>{(chosen: string) => <OptionLabel option={options.find((option) => option.value === chosen)} />}</SelectValue>
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={alignItemWithTrigger}>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} data-value={option.value}>
            <OptionLabel option={option} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
  const list = (look?: 'ghost') =>
    options.some(({ picture }) => picture !== undefined) ? (
      <PictureChooser id={id} boxed={look !== 'ghost'} label={typeof label === 'string' ? label : ''} description={said(description)} value={value} options={options} disabled={disabled} onPreview={onPreview} onChange={onChange} />
    ) : (
      plain(look)
    )
  if (bare)
    return (
      <Field className={['studio-field', className].filter(Boolean).join(' ')} disabled={disabled}>
        {plain(variant)}
      </Field>
    )
  if (rows) {
    const layout = choiceLayout(typeof label === 'string' ? label : undefined, options)
    return (
      <ControlRow label={label} labelFor={layout === 'list' ? id : undefined} hint={description} action={action} stacked={layout === 'line'} className={className}>
        {layout === 'list' ? (
          list('ghost')
        ) : (
          <ToggleGroup id={id} variant="ghost" size="sm" className="control-row__options" aria-label={typeof label === 'string' ? label : undefined} aria-description={said(description)} disabled={disabled} value={[value]} onValueChange={([next]) => next && onChange(String(next))}>
            {options.map((option) => (
              <ToggleGroupItem key={option.value} className="control-row__option" value={option.value} data-value={option.value}>
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </ControlRow>
    )
  }
  return (
    <Field className={['studio-field', className].filter(Boolean).join(' ')} disabled={disabled}>
      <PropertyRow label={label} labelFor={id} actions={action} size="sm" disabled={disabled}>
        {list()}
      </PropertyRow>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
    </Field>
  )
}

interface SliderFieldProps {
  id: string
  label: ReactNode
  /** The accessible name of the thumb, when `label` is not plain text. */
  name: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
  format?: (value: number) => string
  disabled?: boolean
  icon?: ReactNode
  /** A small control beside the value, such as the keyframe button. */
  action?: ReactNode
  /** One line under the slider on what it does. */
  description?: ReactNode
  /** Where a double click on the row puts it back. */
  home?: number
}

export function SliderField({ id, label, name, value, min, max, step, onChange, format, disabled, icon, action, description, home }: SliderFieldProps) {
  const rows = useFieldRows()
  if (rows)
    return (
      <div className="control-row control-row--track">
        <ValueTrack id={id} name={name} description={said(description)} label={description ? <Hint label={description}><span>{label}</span></Hint> : label} value={value} min={min} max={max} step={step} home={home} format={format} disabled={disabled} action={action} onChange={onChange} />
      </div>
    )
  return (
    <Field className="studio-field studio-slider" disabled={disabled}>
      <PropertyRow label={label} icon={icon} value={format ? format(value) : String(value)} actions={action} size="sm" disabled={disabled}>
        <Slider
          id={id}
          tone="neutral"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          getThumbAriaLabel={() => name}
          onValueChange={(next) => onChange(next)}
        />
      </PropertyRow>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
    </Field>
  )
}

/**
 * A text control's value and handlers. While an input method composes (pinyin on its way to a character), the
 * control keeps what is typed to itself: a caller that trims to a length would cut the letters under the hand.
 */
function useComposedText<T extends HTMLInputElement | HTMLTextAreaElement>(value: string | number, onChange: (value: string) => void) {
  const [composing, setComposing] = useState<string>()
  return {
    value: composing ?? value,
    onChange: (event: ChangeEvent<T>) => {
      const next = event.currentTarget.value
      if ((event.nativeEvent as InputEvent).isComposing) setComposing(next)
      else {
        setComposing(undefined)
        onChange(next)
      }
    },
    onCompositionEnd: (event: CompositionEvent<T>) => {
      setComposing(undefined)
      onChange(event.currentTarget.value)
    },
  }
}

interface TextFieldProps {
  id: string
  label: ReactNode
  value: string | number
  onChange: (value: string) => void
  type?: 'text' | 'number'
  min?: number
  className?: string
  action?: ReactNode
  description?: ReactNode
}

export function TextField({ id, label, value, onChange, type = 'text', min, className, action, description }: TextFieldProps) {
  const rows = useFieldRows()
  const text = useComposedText<HTMLInputElement>(value, onChange)
  if (rows)
    return (
      <ControlRow label={label} labelFor={id} hint={description} action={action} stacked={typeof label === 'string' && lengthOf(label) > BESIDE}>
        <Input id={id} className={['control-row__text', className].filter(Boolean).join(' ')} aria-description={said(description)} variant="plain" size="sm" type={type} min={min} {...text} />
      </ControlRow>
    )
  return (
    <Field className="studio-field">
      <PropertyRow label={label} labelFor={id} actions={action} size="sm">
        <Input id={id} className={className} size="sm" type={type} min={min} {...text} />
      </PropertyRow>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
    </Field>
  )
}

interface SwitchFieldProps {
  id: string
  label: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  description?: ReactNode
  disabled?: boolean
}

export function SwitchField({ id, label, checked, onChange, description, disabled }: SwitchFieldProps) {
  const rows = useFieldRows()
  const control = <Switch id={id} aria-description={rows ? said(description) : undefined} size="sm" checked={checked} disabled={disabled} onCheckedChange={(next) => onChange(next)} />
  if (rows)
    return (
      <ControlRow label={label} labelFor={id} hint={description} className="control-row--switch">
        {control}
      </ControlRow>
    )
  return (
    <Field className="studio-field studio-switch" orientation="horizontal">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {control}
      {description ? <FieldDescription className="studio-switch__hint">{description}</FieldDescription> : null}
    </Field>
  )
}

interface TextareaFieldProps {
  id: string
  label: ReactNode
  value: string
  onChange: (value: string) => void
  maxRows?: number
}

export function TextareaField({ id, label, value, onChange, maxRows = 6 }: TextareaFieldProps) {
  const rows = useFieldRows()
  const text = useComposedText<HTMLTextAreaElement>(value, onChange)
  if (rows)
    return (
      <ControlRow label={label} labelFor={id} stacked>
        <Textarea id={id} className="control-row__lines" variant="plain" size="sm" rows={2} maxRows={maxRows} {...text} />
      </ControlRow>
    )
  return (
    <Field className="studio-field">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea id={id} size="sm" rows={3} maxRows={maxRows} {...text} />
    </Field>
  )
}

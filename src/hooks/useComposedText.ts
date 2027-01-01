import { useState, type ChangeEvent, type CompositionEvent } from 'react'

/**
 * A text control's value and handlers. While an input method composes (pinyin on its way to a character), the
 * control keeps what is typed to itself: a caller that trims to a length would cut the letters under the hand.
 */
export function useComposedText<T extends HTMLInputElement | HTMLTextAreaElement>(value: string | number, onChange: (value: string) => void) {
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

import { whenIdle } from '../lib/whenIdle'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { I18nContext, type I18n } from './context'
import { ago } from './ago'
import { format } from './format'
import { htmlLang, storeLocale, type Locale } from './locale'
import { loadDictionary, type Dictionary } from './dictionary'
import { localizeTool } from './localizeTool'

interface I18nProviderProps {
  /** The language to open in, and its words: loaded before the first picture, so no text ever shows without them. */
  locale: Locale
  dictionary: Dictionary
  children: ReactNode
}

/** Holds the studio's language. Everything that shows text reads it through `useI18n()`. */
export function I18nProvider({ locale: first, dictionary, children }: I18nProviderProps) {
  const [{ locale, words }, setLanguage] = useState({ locale: first, words: dictionary })
  const asked = useRef<Locale>(first)

  useEffect(() => {
    document.documentElement.lang = htmlLang(locale)
  }, [locale])

  // The other language follows once the page stands, so that a change is there at once.
  useEffect(() => whenIdle(() => void loadDictionary(locale === 'zh' ? 'en' : 'zh').catch(() => undefined)), [locale])

  const setLocale = useCallback((next: Locale) => {
    asked.current = next
    // Stored first: where the words cannot be had now, the next visit opens in the language that was chosen.
    storeLocale(next)
    void loadDictionary(next).then(
      (loaded) => {
        if (asked.current !== next) return
        setLanguage({ locale: next, words: loaded })
      },
      () => undefined,
    )
  }, [])

  const value = useMemo<I18n>(() => {
    const { messages, texts } = words
    return {
      locale,
      setLocale,
      t: (key, vars) => format(messages[key], vars),
      tool: (tool) => localizeTool(tool, locale, texts),
      toolText: (toolId) => (Object.hasOwn(texts.tools, toolId) ? texts.tools[toolId] : undefined),
      text: (key, fallback) => (key in messages ? messages[key as keyof typeof messages] : fallback),
      sample: (key, fallback) => texts.shared.samples[key] ?? fallback,
      ago: (at) => ago(locale, at, Date.now()) || messages['index.justNow'],
    }
  }, [locale, words, setLocale])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

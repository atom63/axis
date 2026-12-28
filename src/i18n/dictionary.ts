import type { Locale } from './locale'
import type { Messages } from './messages/zh'
import type { ToolTexts } from './tools/types'

/** Everything the studio says in one language. */
export interface Dictionary {
  messages: Messages
  texts: ToolTexts
}

const LOADERS: Record<Locale, () => Promise<Dictionary>> = {
  zh: async () => {
    const [{ zh }, { zhTools }] = await Promise.all([import('./messages/zh'), import('./tools/zh')])
    return { messages: zh, texts: zhTools }
  },
  en: async () => {
    const [{ en }, { enTools }] = await Promise.all([import('./messages/en'), import('./tools/en')])
    return { messages: en, texts: enTools }
  },
}

/** The words of one language; the other one stays on the server until someone asks for it. */
export const loadDictionary = (locale: Locale) => LOADERS[locale]()

import type { Locale } from '../locale'
import { enTools } from './en'
import type { ToolTexts } from './types'
import { zhTools } from './zh'

/** Both languages at once, for scripts and checks; the site loads the one it shows (`dictionary.ts`). */
export const TOOL_TEXTS: Record<Locale, ToolTexts> = { zh: zhTools, en: enTools }

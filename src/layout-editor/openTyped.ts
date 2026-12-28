import { restoreUploads } from '../lib/keptUploads'
import type { AxisPage } from '../page/types'
import { arrangeAlone } from './arrangeAlone'
import { typedPage, type TypedConfig } from './typedConfig'

/**
 * The page a configuration with type opens as, arranged by the layout engine as "Generate" would. Where the
 * engine has no room for these words, or the picture cannot be drawn, the plain setting stays.
 */
export async function arrangeTyped(typed: TypedConfig): Promise<AxisPage> {
  // A photo of its own draws once this browser has it back.
  await restoreUploads()
  const page = typedPage(typed)
  if (!page.layout?.picture) return page
  try {
    const made = (await arrangeAlone(page))?.at(1)
    return made && 'page' in made ? made.page : page
  } catch {
    return page
  }
}

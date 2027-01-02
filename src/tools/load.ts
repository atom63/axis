import { withLayoutOff } from './layout/plain'
import type { ToolDefinition } from './types'

type Loader = (typed: boolean) => Promise<ToolDefinition>

/** A tool with the two layers of `./index.ts`, the Gradient map inside the Type Layout; of the second only what is left of it while no type is laid. */
const layered = (load: () => Promise<ToolDefinition>): Loader => async (typed) => {
  const [tool, { withGradientMap }] = await Promise.all([load(), import('./gradient-map')])
  const mapped = withGradientMap(tool)
  return (typed ? undefined : withLayoutOff(mapped)) ?? (await import('./layout/layer')).withTypeLayout(mapped)
}

/** The code of each tool of `./index.ts`, by its id, so that a renderer loads only the tools it draws with. */
const LOADERS: Record<string, Loader> = {
  'glyph-fill': layered(async () => (await import('./glyph-fill')).glyphFillTool),
  'subject-mask': layered(async () => (await import('./subject-mask')).subjectMaskTool),
  'image-stretch': layered(async () => (await import('./image-stretch')).imageStretchTool),
  'photo-glyph': layered(async () => (await import('./photo-glyph')).photoGlyphTool),
  'photo-slice': layered(async () => (await import('./photo-slice')).photoSliceTool),
  contour: layered(async () => (await import('./contour')).contourTool),
  'sign-wall': layered(async () => (await import('./sign-wall')).signWallTool),
  'region-pattern': layered(async () => (await import('./region-pattern')).regionPatternTool),
  micrographics: layered(async () => (await import('./micrographics')).micrographicsTool),
  'photo-print': async () => {
    const [{ photoPrintTool }, { withGradientMap }] = await Promise.all([import('./photo-print'), import('./gradient-map')])
    return withGradientMap(photoPrintTool)
  },
  tape: async () => (await import('./pieces/tapeTool')).tapeTool,
  sticker: async () => (await import('./pieces/stickerTool')).stickerTool,
  'overlay-sheet': async () => (await import('./pieces/sheetTool')).sheetTool,
  object: async () => (await import('./pieces/objectTool')).objectTool,
  'type-rings': async () => (await import('./type-rings')).typeRingsTool,
  'cut-card': async () => (await import('./pieces/cardTool')).cardTool,
  'data-chart': async () => (await import('./data-chart')).dataChartTool,
  'ribbed-glass': async () => (await import('./pieces/glassTool')).glassTool,
  'photo-tiles': async () => (await import('./photo-tiles')).photoTilesTool,
  construction: async () => (await import('./pieces/constructTool')).constructTool,
  'pattern-ground': async () => (await import('./pattern-ground')).patternGroundTool,
  'paint-mark': async () => (await import('./pieces/paintTool')).paintTool,
  drawing: async () => (await import('./pieces/drawingTool')).drawingTool,
  'merged-outline': async () => (await import('./merged-outline')).mergedOutlineTool,
  'type-void': async () => (await import('./type-void')).typeVoidTool,
  'tracing-paper': async () => (await import('./pieces/traceTool')).traceTool,
  gradient: async () => (await import('./gradient')).gradientTool,
  texture: async () => (await import('./texture')).textureTool,
  'barrier-grid': async () => (await import('./barrier-grid')).barrierGridTool,
  'future-parts': async () => (await import('./future-parts')).futurePartsTool,
  'object-3d': async () => (await import('./object-3d')).object3dTool,
  'every-version': async () => (await import('./every-version')).everyVersionTool,
}

export const loadableTools = Object.keys(LOADERS)

/** The code of a tool could not be had. A browser may give the same answer again until the thread that asked starts anew. */
export class ToolCodeMissing extends Error {}

const loaded = new Map<string, Promise<ToolDefinition>>()

/** A tool with its code, loaded once; `typed` for a configuration that lays type over its picture. A load that failed is tried again by the next call. */
export function loadTool(toolId: string, typed = false): Promise<ToolDefinition> {
  const key = `${toolId} ${typed}`
  let pending = loaded.get(key)
  if (!pending) {
    const load = Object.hasOwn(LOADERS, toolId) ? LOADERS[toolId] : undefined
    if (!load) return Promise.reject(new Error(`Unknown tool ${toolId}`))
    pending = load(typed).catch((error: unknown) => {
      loaded.delete(key)
      throw new ToolCodeMissing(`The code of ${toolId} could not be loaded`, { cause: error })
    })
    loaded.set(key, pending)
  }
  return pending
}

/** Loads the code of the others too, one after the other: a site that is deployed anew no longer has the files this one names. */
export async function loadOtherTools() {
  for (const toolId of loadableTools) await loadTool(toolId, true).catch(() => undefined)
  // What a font is read with when it has to be loaded whole.
  await import('opentype.js').catch(() => undefined)
}

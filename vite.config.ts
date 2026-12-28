import atom63Styles from '@atom63/styles/vite'
import { buildManifest } from '@atom63/ui-react/inform/vite'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { axisAgent } from './cli/agent'
import { axisWorkspace } from './cli/workspace'
import { drawingVersion } from './scripts/drawing-version'
import { glyphStoreNames, glyphStores } from './scripts/glyph-stores'
import { openingPicture } from './scripts/opening-picture'
import { preloadRoutes } from './scripts/preload-routes'
import { toolDefinitions } from './scripts/tool-definitions'

// `npm run studio -- <folder>` sets AXIS_WORKSPACE; without it (dev, build, tests) there is no workspace.
const workspace = process.env.AXIS_WORKSPACE

// https://vite.dev/config/
export default defineConfig(({ command }) => {
  const stores = command === 'build' ? glyphStoreNames() : {}
  return {
  // Dev servers side by side (scripts/ci/run.ts) each prepare the packages in a folder of their own.
  cacheDir: process.env.VITE_CACHE,
  // The studio shows one theme (src/hooks/usePersonalization.ts), so the build leaves the other themes' CSS and
  // the components no page uses out.
  plugins: [react(), tailwindcss(), atom63Styles({ themes: ['modern'] }), preloadRoutes(), openingPicture(), glyphStores(stores), toolDefinitions(), buildManifest(), ...(workspace ? [axisAgent(workspace), axisWorkspace(workspace)] : [])],
  // The render worker loads each tool's code when it first draws with it. What many tools share comes with the worker
  // itself, so that a tool is one step away and not three.
  worker: { format: 'es', rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'shared', test: /\/src\//, minShareCount: 5 }] } } } },
  define: {
    ...(workspace ? {} : { 'import.meta.env.AXIS_WORKSPACE': 'false' }),
    'import.meta.env.AXIS_DRAWN': (command === 'serve' && process.env.AXIS_DRAWN) || 'undefined',
    // Only a build keeps drawings: while the code changes, each is drawn anew.
    'import.meta.env.AXIS_DRAWING': command === 'build' ? JSON.stringify(drawingVersion()) : 'undefined',
    // The dev server has no files of outlines: it loads whole fonts.
    'import.meta.env.AXIS_GLYPHS': command === 'build' ? JSON.stringify(stores) : 'undefined',
  },
}
})

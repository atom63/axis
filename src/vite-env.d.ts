interface ImportMetaEnv {
  /** True on the dev server `npm run studio` starts, which serves a folder of configurations; false everywhere else. */
  readonly AXIS_WORKSPACE: boolean
  /** The size the editor draws effects at, as a share of the page's own, in the browser checks only. */
  readonly AXIS_DRAWN?: number
  /** A hash of the code and files that draw, in a build only (`scripts/drawing-version.ts`). */
  readonly AXIS_DRAWING?: string
  /** The files of outlines by font file, in a build only (`scripts/glyph-stores.ts`). */
  readonly AXIS_GLYPHS?: Record<string, string>
  /** This build's id, which an open tab compares with the live one (`buildManifest` in `vite.config.ts`). */
  readonly A63_BUILD_ID: string
}

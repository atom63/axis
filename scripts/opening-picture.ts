import { resolve } from 'node:path'
import { rolldown } from 'rolldown'
import type { Plugin } from 'vite'

const CODE = resolve('src/lib/openingPicture.ts')
const START = '\0opening-picture'

/** `showOpeningPicture` with what it needs, as a script that runs by itself. */
async function script(): Promise<string> {
  const bundle = await rolldown({
    input: START,
    logLevel: 'silent',
    plugins: [
      {
        name: 'start',
        resolveId: (id) => (id === START ? id : undefined),
        load: (id) => (id === START ? `import { showOpeningPicture } from ${JSON.stringify(CODE)}\nshowOpeningPicture()` : undefined),
      },
    ],
  })
  const { output } = await bundle.generate({ format: 'iife', minify: true })
  await bundle.close()
  return output[0].code.trim().replaceAll('</', '<\\/')
}

/**
 * Puts it at the start of the document's body: the page someone opens is on screen as soon as the styles are, and the
 * app loads behind it.
 */
export function openingPicture(): Plugin {
  return {
    name: 'opening-picture',
    // The dev server's styles come with the app, too late for this.
    apply: 'build',
    transformIndexHtml: async () => [{ tag: 'script', children: await script(), injectTo: 'body-prepend' }],
  }
}

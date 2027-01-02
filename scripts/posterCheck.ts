import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { findTool } from '../src/tools'
import { loadAllSampleImages } from '../src/tools/image/store'
import { readToolAsset } from './toolAssets'

/*
 * What the checks of generated posters (verify-*-posters.ts) open with: where their pictures go, how they say that
 * something is wrong, the cut-out tool, and the page in Chromium that they measure ink on. The rules are their own.
 */

declare global {
  /** In the page `measured` opens: an SVG as an image that can be drawn. */
  function loadSvg(svg: string): Promise<HTMLImageElement>
}

const outArg = process.argv.indexOf('--out')
/** The folder after `--out`, for a picture of each poster with what was measured. */
export const outDir = outArg > 0 ? process.argv[outArg + 1] : undefined

let failed = false
export const fail = (message: string) => {
  console.log(`FAIL ${message}`)
  failed = true
}
export const anyFailed = () => failed

/** Writes a picture (a JPEG data URL) to the folder after `--out`, where one was asked for and there is one. */
export function saveImage(id: string, image?: string) {
  if (!outDir || !image) return
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, `${id}.jpg`), Buffer.from(image.split(',')[1], 'base64'))
}

/** The tool `id`, ready to run. */
export async function readyTool(id: string) {
  const tool = findTool(id)
  if (!tool) throw new Error(`no ${id} tool`)
  await tool.prepare?.(readToolAsset)
  return tool
}

/** The cut-out tool with every sample photo, and its plain preset. */
export async function cutoutTool() {
  const tool = await readyTool('subject-mask')
  await loadAllSampleImages(readToolAsset)
  return { tool, preset: tool.presets.find((p) => p.id === 'cutout') }
}

/** What `measure` finds, run with `given` on an empty page in Chromium. */
export async function measured<Given, Found>(given: Given, measure: (given: Given) => Promise<Found>): Promise<Found> {
  const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {})
  try {
    const tab = await browser.newPage()
    // tsx keeps function names with a `__name` helper that the page does not have.
    await tab.addInitScript(`globalThis.__name = (f) => f
globalThis.loadSvg = (svg) => new Promise((done, failed) => { const im = new Image(); im.onload = () => done(im); im.onerror = failed; im.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg))) })`)
    await tab.goto('about:blank')
    return (await tab.evaluate(measure as (given: unknown) => Promise<Found>, given)) as Found
  } finally {
    await browser.close()
  }
}

import { photoDataUrl } from '../page/photos'
import type { AxisPage } from '../page/types'
import { toBase64 } from '../layout-editor/photoFiles'
import { PHOTO_TOOL } from '../layout-editor/photoTool'
import { RATIO_SIZES } from '../tools/ratios'

/** How much of a page an object takes, across or down. */
const SHARE = 0.72

const START: AxisPage = { format: 'axis/2', canvas: '4:5', palette: 'ref-cream-blue', elements: [] }

/**
 * A page with the picture of an object in its middle, over what is on it already; the page carries the picture. It is
 * shown whole: it is clear round the object already, and cut out again it would lose its finest points.
 */
export async function pageWithObject(png: Blob, name: string, { width, height }: { width: number; height: number }, page: AxisPage = START): Promise<{ page: AxisPage; id: string }> {
  const sheet = RATIO_SIZES[page.canvas ?? '4:5']
  const scale = SHARE * Math.min(sheet.width / width, sheet.height / height)
  const [w, h] = [Math.round(width * scale), Math.round(height * scale)]
  const free = (base: string, taken: (id: string) => boolean) => {
    for (let n = 1; ; n += 1) if (!taken(n > 1 ? `${base}-${n}` : base)) return n > 1 ? `${base}-${n}` : base
  }
  const id = free('object', (one) => page.elements.some((element) => element.id === one))
  const photo = `${free(name, (one) => !!page.photos && Object.hasOwn(page.photos, `${one}.png`))}.png`
  return {
    id,
    page: {
      ...page,
      elements: [...page.elements, { id, tool: PHOTO_TOOL, preset: 'cutout', parameters: { 'mask.view': 'photo' }, inputs: { subject: { file: photo } }, frame: { x: Math.round((sheet.width - w) / 2), y: Math.round((sheet.height - h) / 2), w, h }, fit: 'cover' }],
      photos: { ...page.photos, [photo]: photoDataUrl({ type: 'image/png', base64: await toBase64(png) }) },
    },
  }
}

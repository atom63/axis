import type { AxisPage } from '../page/types'
import { photoDataUrl } from '../page/photos'
import { plainPhoto, toBase64 } from '../layout-editor/photoFiles'
import { PHOTO_TOOL } from '../layout-editor/photoTool'
import { photoPalettes } from '../tools/image/palettes'
import { RATIO_SIZES, type RatioId } from '../tools/ratios'
import { coverColors, nearestPalette } from './colors'

/** Long side of the picture the lists show of it, px. */
const SMALL = 480
const READ = 64

/** A finished picture as a page: it fills the page whose shape is nearest to its own. Rejects when the browser cannot read it. */
export async function picturePage(file: File): Promise<{ page: AxisPage; picture: string }> {
  const photo = await plainPhoto(file)
  const image = await createImageBitmap(photo, { imageOrientation: 'from-image' })
  const shape = Math.log(image.width / image.height)
  const off = (ratio: RatioId) => Math.abs(shape - Math.log(RATIO_SIZES[ratio].width / RATIO_SIZES[ratio].height))
  const canvas = (Object.keys(RATIO_SIZES) as RatioId[]).reduce((best, ratio) => (off(ratio) < off(best) ? ratio : best))
  const { width: w, height: h } = RATIO_SIZES[canvas]
  const drawn = (width: number, height: number) => {
    const small = Object.assign(document.createElement('canvas'), { width, height })
    const paint = small.getContext('2d', { willReadFrequently: true })!
    const scale = Math.max(width / image.width, height / image.height)
    paint.drawImage(image, (width - image.width * scale) / 2, (height - image.height * scale) / 2, image.width * scale, image.height * scale)
    return { small, paint }
  }
  const colors = coverColors(drawn(READ, READ).paint.getImageData(0, 0, READ, READ).data)
  const scale = SMALL / Math.max(w, h)
  const picture = drawn(Math.round(w * scale), Math.round(h * scale)).small.toDataURL('image/jpeg', 0.7)
  image.close()
  return {
    picture,
    page: {
      format: 'axis/2',
      canvas,
      // The labels and the back are set in it.
      palette: nearestPalette(colors, photoPalettes),
      elements: [{ id: 'picture', tool: PHOTO_TOOL, preset: 'cutout', parameters: { 'mask.view': 'photo' }, inputs: { subject: { file: file.name } }, frame: { x: 0, y: 0, w, h }, fit: 'cover' }],
      photos: { [file.name]: photoDataUrl({ type: photo.type as 'image/png', base64: await toBase64(photo) }) },
    },
  }
}

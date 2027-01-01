import { toast } from '@atom63/ui-react'
import { credited } from '../credit/credit'
import type { I18n } from '../i18n/context'
import { isAbort } from '../render/pool'
import { downloadBlob, downloadFile } from './export'

type Save = (blob: Blob, filename: string) => unknown

/** The one message that waits for a tap. */
const WAITING = 'to-photos'

/** What the Photos app takes. */
const PHOTOS = new Set(['image/png', 'video/mp4'])

/** An iPhone or an iPad, which calls itself a Mac. There a download goes to Files, and only the share sheet reaches Photos; elsewhere a downloaded picture is in the gallery already. */
const savesToFiles = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/** Hands what `make` saves to the person and says so with `done`: downloads, or on an iPhone the share sheet for pictures and videos, which can save them to Photos. */
export async function saveOut(make: (save: Save) => Promise<unknown>, t: I18n['t'], done: string) {
  const media: File[] = []
  let others = false
  await make(async (blob, filename) => {
    const type = blob.type.split(';')[0]
    if (savesToFiles() && PHOTOS.has(type)) {
      const file = new File([await credited(blob)], filename, { type })
      if (navigator.canShare?.({ files: [file] })) return void media.push(file)
    }
    others = true
    await downloadBlob(blob, filename)
  })
  if (!media.length) return void toast.success(done)

  const share = () => navigator.share({ files: media })
  // The sheet opens only soon after a tap, and a large picture takes longer than that: then it waits for another one.
  const ask = () =>
    toast.success(t(others ? 'export.ready.others' : 'export.ready'), {
      id: WAITING,
      duration: Infinity,
      action: {
        label: t('export.photos'),
        onClick: () => void share().catch((error: unknown) => !isAbort(error) && media.forEach((file) => downloadFile(file, file.name))),
      },
    })
  // Beside the browser's own question about a download the sheet would be lost.
  if (others) ask()
  else void share().then(() => toast.dismiss(WAITING), (error: unknown) => !isAbort(error) && ask())
}

import { Button, MediaTile } from '@atom63/ui-react'
import { Upload } from 'lucide-react'
import { useRef } from 'react'
import { useI18n } from '../i18n/context'
import { UPLOAD_ACCEPT } from '../lib/imageUpload'
import { SAMPLE_IMAGES } from '../tools/image/store'
import type { Uploads } from './PhotoPicker'

interface PhotoLibraryProps {
  uploads: Uploads
  /** The key of the photo in use. */
  current?: string
  /** What a pick does, over the photos. */
  note?: string
  onChoose: (key: string) => void
}

/** The photos there are, the uploads before the samples, and a button that adds one and chooses it. */
export function PhotoLibrary({ uploads, current, note, onChoose }: PhotoLibraryProps) {
  const { t, sample: sampleName } = useI18n()
  const picker = useRef<HTMLInputElement>(null)
  const photos = [...uploads.list, ...SAMPLE_IMAGES.map(({ key, label, thumb }) => ({ key, label: sampleName(key, label), href: `${import.meta.env.BASE_URL}${thumb}` }))]
  return (
    <>
      <Button variant="secondary" size="sm" loading={uploads.busy} onClick={() => picker.current?.click()}>
        <Upload aria-hidden />
        {t('page.library.upload')}
      </Button>
      {/* eslint-disable-next-line atom63/no-raw-control -- the browser's file picker; the button above opens it */}
      <input
        ref={picker}
        type="file"
        hidden
        accept={UPLOAD_ACCEPT}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void uploads.add(file).then((key) => key && onChoose(key))
        }}
      />
      {uploads.error ? (
        <p className="library-none" role="alert">
          {t('upload.failed', { error: uploads.error })}
        </p>
      ) : null}
      {note ? <p className="library-note">{note}</p> : null}
      <div className="library-grid">
        {photos.map(({ key, label, href }) => (
          <MediaTile key={key} size="sm" media={<img src={href} alt="" loading="lazy" draggable={false} />} label={label} pressed={key === current} onPressedChange={() => onChoose(key)} />
        ))}
      </div>
    </>
  )
}

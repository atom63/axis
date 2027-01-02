import type { Ref } from 'react'

/** The browser's file picker for a page file or a finished picture; whoever has the ref opens it. */
export function ImportInput({ ref, onFile }: { ref: Ref<HTMLInputElement>; onFile: (file: File) => void }) {
  return (
    // eslint-disable-next-line atom63/no-raw-control -- the browser's file picker; a button or a menu opens it
    <input
      ref={ref}
      type="file"
      hidden
      accept="application/json,.json,image/*"
      onChange={(event) => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) onFile(file)
      }}
    />
  )
}

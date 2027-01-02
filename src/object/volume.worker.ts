import { volumeOf, type Grown } from './volume'

addEventListener('message', ({ data: { id, grown } }: MessageEvent<{ id: number; grown: Grown }>) => {
  const volume = volumeOf(grown)
  ;(postMessage as (message: unknown, transfer: Transferable[]) => void)({ id, volume }, [volume.data.buffer])
})

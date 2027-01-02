import { useEffect, useRef, useState } from 'react'
import { volumeKey, type Grown, type Volume } from './volume'

/** Shapes kept at hand: one is some 20 MB. */
const KEPT = 4

/** Works a shape out beside the page, and keeps the last ones. The one before stays until the next is there; `late` says so. */
export function useVolume(grown: Grown) {
  const key = volumeKey(grown)
  const kept = useRef(new Map<string, Volume>())
  const [shown, setShown] = useState<{ key: string; volume: Volume }>()
  const [failed, setFailed] = useState<string>()
  const worker = useRef<Worker>(undefined)
  const wanted = useRef(grown)
  useEffect(() => {
    wanted.current = grown
  })
  useEffect(
    () => () => {
      worker.current?.terminate()
      worker.current = undefined
    },
    [],
  )
  useEffect(() => {
    // What the worker is at is no longer wanted.
    worker.current?.terminate()
    const ready = kept.current.get(key)
    if (ready) {
      // Kept longest from now on.
      kept.current.delete(key)
      kept.current.set(key, ready)
      setShown({ key, volume: ready })
      return
    }
    const mine = new Worker(new URL('./volume.worker.ts', import.meta.url), { type: 'module', name: 'axis-object' })
    worker.current = mine
    mine.onmessage = ({ data: { volume } }: MessageEvent<{ volume: Volume }>) => {
      kept.current.set(key, volume)
      if (kept.current.size > KEPT) kept.current.delete(kept.current.keys().next().value!)
      setShown({ key, volume })
      setFailed(undefined)
    }
    mine.onerror = () => setFailed(key)
    mine.postMessage({ id: 0, grown: wanted.current })
  }, [key])
  return { volume: shown?.volume, late: shown?.key !== key, failed: failed === key }
}

import { toast } from '@atom63/ui-react'
import { MOTION } from '../motion/tokens'

/** Says that something is on its way, unless it is there before that could be read. Gives back how to end it. */
export function slowToast(label: string): () => void {
  let id: ReturnType<typeof toast.loading> | undefined
  const timer = window.setTimeout(() => {
    id = toast.loading(label)
  }, MOTION.wait.after * 1000)
  return () => {
    window.clearTimeout(timer)
    if (id !== undefined) toast.dismiss(id)
    id = undefined
  }
}

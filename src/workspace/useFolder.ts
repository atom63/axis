import { useEffect, useState } from 'react'
import { listConfigs, onWorkspaceChange, type WorkspaceEntry } from './api'

interface Listing {
  root: string
  configs: WorkspaceEntry[]
}

/** The list as it was last had: opening another poster draws the page anew, and its list is there at once. */
let last: Listing | undefined

/** The configurations of the folder, newest first, as they change; the last list stays when one cannot be had. */
export function useFolder(): Listing | undefined {
  const [listing, setListing] = useState(last)
  useEffect(() => {
    let live = true
    let asked = 0
    const refresh = () => {
      const mine = ++asked
      listConfigs().then(
        (next) => {
          if (!live || mine !== asked) return
          last = next
          setListing(next)
        },
        () => undefined,
      )
    }
    refresh()
    const stop = onWorkspaceChange(({ path }) => {
      if (path.endsWith('.axis.json')) refresh()
    })
    return () => {
      live = false
      stop()
    }
  }, [])
  return listing
}

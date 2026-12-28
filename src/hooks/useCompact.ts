import { useMediaQuery } from './useMediaQuery'

/** Phone widths get the app-style shell; wider windows keep the desktop columns. The design system's Sidebar has room for its rail from the next pixel on. */
export const COMPACT_QUERY = '(max-width: 767px)'

/** True on a phone-width window; follows rotation and window resizes. */
export function useCompact() {
  return useMediaQuery(COMPACT_QUERY)
}

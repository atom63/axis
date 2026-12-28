import { ScrollArea } from '@atom63/ui-react'
import type { ReactNode } from 'react'

/**
 * A scroll area as tall as what is in it, up to the limit its class sets or the room its parent leaves (a popover's).
 * The design system's own fills its parent instead. The scrollbar lies over the content and shows while the pointer is there.
 */
export function FitScroll({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <ScrollArea orientation="vertical" className={className ? `fit-scroll ${className}` : 'fit-scroll'} viewportClassName="fit-scroll__viewport">
      {children}
    </ScrollArea>
  )
}

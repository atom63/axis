import { useMemo } from 'react'
import type { MessageKey } from '../i18n/messages/zh'
import { useI18n } from '../i18n/context'
import { object3dTool } from '../tools/object-3d'
import type { ThingKind } from '../tools/object-3d/kinds'

/** How many parts each thing has. */
export const PARTS: Record<ThingKind, number> = { cursor: 2, star: 3, pen: 3, spring: 2, bubble: 2, link: 2, die: 2, cherry: 3, lock: 3, bell: 3, bulb: 4, pin: 2 }

/** The names the editor's tool has for the same settings, and what the parts of each thing are called. */
export function useObjectNames() {
  const { tool, t } = useI18n()
  const { parameters } = tool(object3dTool)
  return useMemo(() => {
    const setting = (id: string) => parameters.find((parameter) => parameter.id === id)!
    return {
      label: (id: string) => setting(id).label,
      option: (id: string, option: string) => {
        const choice = setting(id)
        return (choice.kind === 'select' && choice.optionLabels?.[option]) || option
      },
      parts: (kind: ThingKind) => Array.from({ length: PARTS[kind] }, (_, at) => t(`object.part.${kind}.${at + 1}` as MessageKey)),
    }
  }, [parameters, t])
}

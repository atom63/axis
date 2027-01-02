import { useEffect, useState } from 'react'
import type { PaletteItem } from '../components/CommandPalette'
import { useI18n } from '../i18n/context'
import { LOCALE_SWITCH_LABELS } from '../i18n/locale'
import type { KeptPage } from '../lib/keptPages'
import { PAGE_SAMPLES } from '../lib/pageSamples'
import { LIBRARY_HREF, newPageHref, OBJECT_HREF, posterHref, MOCKUP_HREF, samplePageHref, toolHref } from '../lib/routes'
import { LIBRARY, posterTitle } from '../library'
import { TOOL_CATALOG } from '../tools/catalog'
import type { ToolDefinition } from '../tools/types'
import { workspaceEnabled } from '../workspace/api'

interface HomeCommands {
  /** The tool opened last in the local workspace. */
  lastToolId?: string
  kept: readonly KeptPage[]
  nameOf: (id: string) => string
  create: () => void
  show: (id: string) => void
  /** Opens the browser's file picker. */
  openFile: () => void
  /** The search is open: the tools' settings are looked up from then on. */
  open: boolean
}

const go = (href: string) => {
  window.location.assign(href)
}

/** What the search (⌘K) finds outside the editor: actions, the pages kept here, posters, tools and their settings. */
export function useHomeCommands({ lastToolId, kept, nameOf, create, show, openFile, open }: HomeCommands): PaletteItem[] {
  const { t, text, tool: localize, toolText, locale, setLocale } = useI18n()
  const editing = !workspaceEnabled
  const hrefOf = editing ? newPageHref : toolHref
  const [definitions, setDefinitions] = useState<readonly ToolDefinition[]>([])
  useEffect(() => {
    if (!open || definitions.length) return
    // Without them the search still finds everything but a tool's settings.
    void import('../tools').then(({ tools }) => setDefinitions(tools), () => undefined)
  }, [open, definitions])
  const lastTool = lastToolId ? toolText(lastToolId) : undefined
  return [
    ...(editing
      ? [
          { id: 'action:new', group: 'actions' as const, label: t('page.new'), run: create },
          { id: 'action:open', group: 'actions' as const, label: t('index.openFile'), run: openFile },
          ...kept.map(({ id }) => ({ id: `page:${id}`, group: 'actions' as const, label: nameOf(id), path: t('index.mine'), run: () => show(id) })),
          { id: 'action:library', group: 'actions' as const, label: t('library.title'), run: () => go(LIBRARY_HREF) },
          { id: 'action:object', group: 'actions' as const, label: t('object.title'), run: () => go(OBJECT_HREF) },
          { id: 'action:mockup', group: 'actions' as const, label: t('mockup.title'), run: () => go(MOCKUP_HREF) },
          ...PAGE_SAMPLES.map((sample) => ({ id: `sample:${sample}`, group: 'actions' as const, label: t(`index.sample.${sample}`), path: t('index.start'), run: () => go(samplePageHref(sample)) })),
        ]
      : []),
    ...(lastTool && lastToolId ? [{ id: 'action:continue', group: 'actions' as const, label: t('index.continue', { name: lastTool.name }), path: t('index.tools'), run: () => go(toolHref(lastToolId)) }] : []),
    ...(editing ? LIBRARY.map((poster) => ({ id: `poster:${poster.key}`, group: 'posters' as const, label: posterTitle(poster, locale), path: locale === 'zh' ? poster.set.zh : poster.set.name, keywords: `${poster.name} ${poster.zh ?? ''} ${poster.set.name} ${poster.set.zh}`, run: () => go(posterHref(poster.key)) })) : []),
    { id: 'action:language', group: 'actions', label: LOCALE_SWITCH_LABELS[locale === 'zh' ? 'en' : 'zh'], run: () => setLocale(locale === 'zh' ? 'en' : 'zh') },
    ...TOOL_CATALOG.flatMap(({ toolId }) => {
      const tool = toolText(toolId)
      return tool ? [{ id: `tool:${toolId}`, group: 'tools' as const, label: tool.name, path: text(`index.line.${toolId}`, tool.description), keywords: toolId, run: () => go(hrefOf(toolId)) }] : []
    }),
    ...definitions.map(localize).flatMap((tool) => tool.parameters.map((parameter) => ({ id: `param:${tool.id}:${parameter.id}`, group: 'parameters' as const, label: parameter.label, path: tool.name, keywords: parameter.id, run: () => go(hrefOf(tool.id)) }))),
  ]
}

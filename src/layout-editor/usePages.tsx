import { toast } from '@atom63/ui-react'
import { useState } from 'react'
import { useKeptPages } from '../hooks/useKeptPages'
import { useI18n } from '../i18n/context'
import { slowToast } from '../lib/slowToast'
import { keptPage, latestPage, newPageId, pagePicture, removePage, writePage, writePagePicture } from '../lib/keptPages'
import { dropSharpPicture } from '../lib/openingPicture'
import { pageHref } from '../lib/routes'
import type { AxisConfig } from '../config/types'
import type { AxisPage } from '../page/types'
import type { PageActions } from './pageActions'
import { RenameDialog } from './RenameDialog'
import { addPage, namePage, ownName, pageContent } from './pageStore'

/**
 * The pages this browser keeps, and what can be done with them, for the editor and the home page. `open` is
 * the page on the editor's canvas: it may not be kept yet, and a copy or a restored page opens in its place.
 * On the home page they join the list instead. `dialog` asks for a page's new name.
 */
export function usePages(open?: { id: string; page: AxisPage }) {
  const { t, toolText } = useI18n()
  const pages = useKeptPages()
  const [renaming, setRenaming] = useState<string>()

  const show = (id: string) => {
    window.location.assign(pageHref(id))
  }
  const contentOf = (id: string) => {
    if (id === open?.id) return open.page
    const kept = pages.find((item) => item.id === id)
    return kept && pageContent(kept)
  }
  const nameOf = (id: string) => {
    const content = contentOf(id)
    return pages.find((item) => item.id === id)?.name ?? (content && ownName(content, (toolId) => toolText(toolId)?.name)) ?? t('page.untitled')
  }
  const refuse = () => {
    toast.error(t('page.notKept'), { id: 'not-kept' })
  }

  /** Keeps something as a page of its own, with the picture it already has. Undefined when the browser would not keep it. */
  function keep(page: AxisPage, name?: string, picture?: string, was?: string[]) {
    const added = addPage(page, name, was)
    if (!added) refuse()
    else if (picture) writePagePicture(added, picture)
    return added
  }

  /** Keeps something as a page of its own and opens it; the open page stays as it is. */
  function openNew(page: AxisPage, name?: string, picture?: string, was?: string[], then = show) {
    const added = keep(page, name, picture, was)
    if (added) then(added)
    return !!added
  }

  const actions: PageActions = {
    create: () => show(newPageId()),
    show,
    rename: setRenaming,
    copy: (id) => {
      const content = contentOf(id)
      if (content) (open ? openNew : keep)(content, t('page.copyName', { name: nameOf(id) }), pagePicture(id), keptPage(id)?.was)
    },
    remove: (id) => {
      const kept = keptPage(id)
      const name = nameOf(id)
      const picture = pagePicture(id)
      removePage(id)
      dropSharpPicture(id)
      if (id === open?.id) show(latestPage()?.id ?? newPageId())
      if (!kept) return
      toast(t('page.deleted', { name }), {
        action: {
          label: t('page.undo'),
          onClick: () => {
            if (!writePage(id, { name: kept.name, made: kept.made, at: kept.at, ...(kept.was ? { was: kept.was } : {}), page: kept.page })) return
            if (picture) writePagePicture(id, picture)
            if (open) show(id)
          },
        },
      })
    },
  }

  /** Opens a page that carries its photos as a page of its own; `picture` shows it until it is drawn. A poster `remixed` is remembered for what it said. False when the browser would not keep it. */
  async function openPage(carried: AxisPage, name?: string, picture?: string, remixed = false, then = show) {
    const [{ keepPhotos, takePhotos }, { contentOf: said }] = await Promise.all([import('./photoFiles'), import('./copy')])
    const { page, photos, missing } = await takePhotos(carried)
    const added = keep(page, name, picture, remixed ? said(page) : undefined)
    if (!added) return false
    await keepPhotos(photos)
    if (missing.length) toast.warning(t('page.photosMissing', { photos: missing.join(', ') }))
    then(added)
    return true
  }

  /**
   * Opens a file as a page of its own. A tool's configuration without type is a picture: the editor takes it
   * onto its page (`onPicture`, false when it cannot be drawn), the home page opens a new page with it.
   */
  async function openFile(file: File, onPicture?: (config: AxisConfig) => boolean, then = show) {
    const ended = slowToast(t('page.opening'))
    try {
      await readFile(file, ended, onPicture, then)
    } finally {
      ended()
    }
  }

  async function readFile(file: File, ended: () => void, onPicture?: (config: AxisConfig) => boolean, then = show) {
    const reader = await Promise.all([import('./openFile'), import('./storage')]).catch(() => undefined)
    if (!reader) {
      toast.error(t('page.openFailed', { name: file.name }))
      return
    }
    const [{ readOpenedFile }, { configPage }] = reader
    const opened = await readOpenedFile(file)
    if (opened?.kind === 'page') {
      await openPage(opened.page, opened.name, undefined, false, then)
      return
    }
    if (opened?.kind === 'typed') {
      // It says more itself.
      ended()
      toast.loading(t('page.typed.opening'), { id: 'page-typed' })
      const arranged = await opened.arrange().catch(() => undefined)
      if (!arranged) {
        toast.error(t('page.openFailed', { name: file.name }), { id: 'page-typed' })
        return
      }
      if (!openNew(arranged, undefined, undefined, undefined, then)) {
        toast.dismiss('page-typed')
        return
      }
      if (opened.lostUpload) toast.warning(t('sidecar.lostUpload'))
      toast.info(t(opened.stilled ? 'page.typed.still' : 'page.typed.opened'), { id: 'page-typed' })
      return
    }
    if (opened && onPicture?.(opened.config)) {
      if (opened.lostUpload) toast.warning(t('sidecar.lostUpload'))
      return
    }
    const page = opened && !onPicture ? configPage(opened.config, opened.carried) : undefined
    if (!opened || !page) {
      toast.error(t('page.openFailed', { name: file.name }))
      return
    }
    if (!openNew(page, undefined, undefined, undefined, then)) return
    if (opened.lostUpload) toast.warning(t('sidecar.lostUpload'))
    if (opened.stilled) toast.info(t('page.stilled'))
  }

  /** Keeps a page file, or a finished picture as a page of its own, and says which page it is; the editor stays closed. */
  async function importFile(file: File, then: (id: string) => void) {
    // Some systems do not say what a file is.
    if (/json/.test(file.type) || /\.json$/i.test(file.name)) return openFile(file, undefined, then)
    const ended = slowToast(t('upload.reading'))
    try {
      const { page, picture } = await (await import('../mockup/picturePage')).picturePage(file)
      await openPage(page, file.name.replace(/\.[^.]+$/, ''), picture, false, then)
    } catch {
      toast.error(t('upload.unreadable'))
    } finally {
      ended()
    }
  }

  const dialog = (
    <RenameDialog
      name={renaming && nameOf(renaming)}
      onClose={() => setRenaming(undefined)}
      onName={(next) => {
        const content = renaming && contentOf(renaming)
        if (content && !namePage(renaming, next, content)) refuse()
      }}
    />
  )
  return { pages, nameOf, openNew, openFile, importFile, openPage, actions, dialog }
}

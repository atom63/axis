import {
  ScrollArea,
  Button,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from '@atom63/ui-react'
import { Box, BookImage, Files, FolderOpen, Images, MessageCircle, PanelLeft, Plus, Search, Shapes } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { useHomeCommands } from '../../hooks/useHomeCommands'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useRememberedFlag } from '../../hooks/useRememberedFlag'
import { useI18n } from '../../i18n/context'
import { pageContent } from '../../layout-editor/pageStore'
import type { usePages } from '../../layout-editor/usePages'
import { pagePicture } from '../../lib/keptPages'
import { modifierLabel } from '../../lib/keys'
import { FEEDBACK_HREF, GRAPHICS_HREF, HOME_HREF, LIBRARY_HREF, MINE_HREF, OBJECT_HREF, pageHref, MOCKUP_HREF } from '../../lib/routes'
import { AppLogoSymbol } from '../AppLogo'
import { OpenedPalette } from '../OpenedPalette'
import { Preferences } from '../Preferences'

export type FramePlace = 'library' | 'mine' | 'graphics' | 'object' | 'mockup'

/** Of the pages kept here, the ones the menu lists. */
const RECENT = 6
/** From here the menu has room for its words beside a wall of three. */
const WIDE = '(min-width: 64rem)'

interface StudioFrameProps {
  current: FramePlace
  pages: ReturnType<typeof usePages>
  children: ReactNode
}

function FoldButton() {
  const { t } = useI18n()
  const { state, toggleSidebar } = useSidebar()
  const label = t(state === 'expanded' ? 'nav.fold' : 'nav.unfold')
  return (
    <SidebarMenuItem>
      <SidebarMenuButton tooltip={label} aria-expanded={state === 'expanded'} onClick={toggleSidebar}>
        <PanelLeft aria-hidden />
        <span>{label}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

/**
 * The site's window: a menu on the window's own ground, and beside it one sheet with the place it names. The menu
 * folds to its icons, each of which stays where it is; the pages changed last stay in it wherever one is.
 */
export function StudioFrame({ current, pages: { pages, nameOf, openFile, actions, dialog }, children }: StudioFrameProps) {
  const { t } = useI18n()
  const wide = useMediaQuery(WIDE)
  // Each width keeps its own choice, from place to place and until the next visit.
  const wideMenu = useRememberedFlag('axis-studio:menu', true)
  const narrowMenu = useRememberedFlag('axis-studio:menu-narrow', false)
  const [open, setOpen] = wide ? wideMenu : narrowMenu
  const [searching, setSearching] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const kept = pages.filter(pageContent).sort((a, b) => b.at - a.at)
  const pickFile = () => picker.current?.click()
  const commands = useHomeCommands({ kept, nameOf, create: actions.create, show: actions.show, openFile: pickFile, open: searching })
  const places = [
    { id: 'library', label: t('library.title'), icon: Images, href: LIBRARY_HREF },
    { id: 'mine', label: t('index.mine'), icon: Files, href: MINE_HREF },
    { id: 'graphics', label: t('index.tools'), icon: Shapes, href: GRAPHICS_HREF },
    { id: 'object', label: t('object.title'), icon: Box, href: OBJECT_HREF },
    { id: 'mockup', label: t('mockup.title'), icon: BookImage, href: MOCKUP_HREF },
  ] as const
  return (
    <SidebarProvider open={open} onOpenChange={setOpen} className="studio-frame">
      <Sidebar variant="inset" collapsible="icon" aria-label={t('nav.sections')}>
        <SidebarHeader className="studio-frame__head">
          <Button variant="link" size="icon" aria-label={t('nav.home')} render={<a href={HOME_HREF} />}>
            <AppLogoSymbol size={24} />
          </Button>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton tooltip={t('page.new')} onClick={actions.create}>
                  <Plus aria-hidden />
                  <span>{t('page.new')}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton tooltip={t('search.label')} aria-keyshortcuts="Meta+K Control+K" onClick={() => setSearching(true)}>
                  <Search aria-hidden />
                  <span>{t('search.label')}</span>
                </SidebarMenuButton>
                <SidebarMenuBadge aria-hidden>
                  <span className="studio-frame__keys">{`${modifierLabel()}K`}</span>
                </SidebarMenuBadge>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
          <SidebarGroup>
            <SidebarMenu>
              {places.map(({ id, label, icon: Icon, href }) => (
                <SidebarMenuItem key={id}>
                  <SidebarMenuButton isActive={id === current} tooltip={label} render={<a href={href} aria-current={id === current ? 'page' : undefined} />}>
                    <Icon aria-hidden />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
          {kept.length ? (
            <SidebarGroup className="studio-frame__recent">
              <SidebarGroupLabel>
                <span className="text-footnote">{t('nav.recent')}</span>
              </SidebarGroupLabel>
              <SidebarMenu>
                {kept.slice(0, RECENT).map(({ id }) => {
                  const picture = pagePicture(id)
                  return (
                    <SidebarMenuItem key={id}>
                      <SidebarMenuButton size="lg" render={<a href={pageHref(id)} />}>
                        <span className="studio-frame__thumb">{picture ? <img src={picture} alt="" draggable={false} /> : null}</span>
                        <span>{nameOf(id)}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroup>
          ) : null}
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton tooltip={t('index.openFile')} onClick={pickFile}>
                <FolderOpen aria-hidden />
                <span>{t('index.openFile')}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <Preferences rows />
            <SidebarMenuItem>
              <SidebarMenuButton tooltip={t('nav.feedback')} render={<a href={FEEDBACK_HREF} target="_blank" rel="noreferrer" />}>
                <MessageCircle aria-hidden />
                <span>{t('nav.feedback')}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <FoldButton />
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="studio-frame__sheet">
        <ScrollArea orientation="vertical" className="studio-frame__scroll" viewportClassName="studio-frame__viewport">
          {children}
        </ScrollArea>
      </SidebarInset>
      {/* eslint-disable-next-line atom63/no-raw-control -- the browser's file picker; the menu opens it */}
      <input
        ref={picker}
        type="file"
        hidden
        accept="application/json,.json"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void openFile(file)
        }}
      />
      <OpenedPalette open={searching} onOpenChange={setSearching} items={commands} />
      {dialog}
    </SidebarProvider>
  )
}

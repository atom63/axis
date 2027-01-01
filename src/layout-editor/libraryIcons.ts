import { Blend, Files, Image, Layers, LayoutTemplate, Palette, PencilLine, Scroll, Shapes, SquareStack, Type, type LucideIcon } from 'lucide-react'
import type { LibraryTab } from './libraryTabs'

export const LIBRARY_ICONS: Record<LibraryTab, LucideIcon> = { pages: Files, copy: PencilLine, graphics: Shapes, text: Type, photos: Image, arrange: LayoutTemplate, palettes: Palette, effects: Blend, paper: Scroll, overlays: SquareStack, layers: Layers }

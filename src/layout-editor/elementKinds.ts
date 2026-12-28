import type { GraphicElement, ShapeElement, SheetElement, TextElement } from '../page/types'

/* What an element on a page is. Alone in its file: the lists of pages ask it without the editor. */

export type PageElement = GraphicElement | ShapeElement | TextElement | SheetElement

export const isText = (element: PageElement): element is TextElement => 'text' in element
export const isShape = (element: PageElement): element is ShapeElement => 'shape' in element
export const isGraphic = (element: PageElement): element is GraphicElement => 'tool' in element
export const isSheet = (element: PageElement): element is SheetElement => 'sheet' in element

import type { MockupKind } from '../kind'
import { book } from './book'
import { poster } from './poster'
import { record33 } from './record'

/** Every kind of mockup, in the order they are offered. */
export const MOCKUPS = [record33, poster, book] as const satisfies readonly MockupKind[]

export const mockupKind = (id: unknown): MockupKind | undefined => MOCKUPS.find((kind) => kind.id === id)

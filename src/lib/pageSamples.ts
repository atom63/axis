import type { Locale } from '../i18n/locale'

/** The pages to start from, by the id their address names. What is on them is in `layout-editor/samples.ts`. */
export const PAGE_SAMPLES = ['lamp', 'folded', 'sheets'] as const
export type PageSample = (typeof PAGE_SAMPLES)[number]

export const isPageSample = (id: unknown): id is PageSample => PAGE_SAMPLES.some((sample) => sample === id)

export const SAMPLE_WIDTH = 480
/** Where in its loop a sample's picture is taken: the folded sheet half open, where its folds can be seen. */
export const SAMPLE_AT: Partial<Record<PageSample, number>> = { folded: 0.3 }

/** A sample's picture on the home page, drawn by `npm run render:samples`. */
export const samplePicture = (id: PageSample, locale: Locale) => `pages/${id}-${locale}.webp`

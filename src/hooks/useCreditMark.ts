import { useRememberedFlag } from './useRememberedFlag'

/** Whether exports carry the credit mark in the corner of the picture; off until the person turns it on. */
export const useCreditMark = () => useRememberedFlag('axis-studio:credit-mark', false)

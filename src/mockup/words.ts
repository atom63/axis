import type { MessageKey } from '../i18n/messages/zh'

/** The key of what a kind of mockup, or something of its own, is called. `verify:mockup` holds every kind to having all of them. */
export const wordOf = (kind: string, path?: string) => `mockup.${kind}${path ? `.${path}` : ''}` as MessageKey

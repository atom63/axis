/** The small picture of a kind of mockup, or of one value of its choices; `npm run render:mockup-tiles` draws them. */
export const tileOf = (kind: string, value?: string) => `${import.meta.env.BASE_URL}mockups/${kind}${value ? `-${value}` : ''}.jpg`

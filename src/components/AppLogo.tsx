import { SYMBOL as SYMBOL_SMALL_PATH } from '../credit/mark'

/**
 * The ATOM63 symbol, painted in the current text colour like an icon. The drawing is a copy of
 * `symbol-black.svg` from the ATOM63 brand files: change it there, not here.
 * It is one path with a hole cut in it, so it needs `fillRule="evenodd"`.
 */
const SYMBOL_PATH = 'M47.781 0.659A4 4 0 0 1 52.219 0.659L79.827 19.064A4 4 0 0 1 80.936 20.173L99.341 47.781A4 4 0 0 1 99.341 52.219L80.936 79.827A4 4 0 0 1 79.827 80.936L52.219 99.341A4 4 0 0 1 47.781 99.341L20.173 80.936A4 4 0 0 1 19.064 79.827L0.659 52.219A4 4 0 0 1 0.659 47.781L19.064 20.173A4 4 0 0 1 20.173 19.064ZM12.5 50C12.5 39.6 27.2 32.1 39 30.25C39.7 30.13 40.3 29.55 40.6 28.8L49.023 8.651C49.349 7.88 50.651 7.88 50.977 8.651L59.4 28.8C59.7 29.55 60.3 30.13 61 30.25C72.3 31.6 83.1 35.8 85.4 42.4C86.65 46 83.2 47.45 79 47.45C72.8 47.45 67 45.95 62.8 44.75C58.51 43.52 55.775 40.925 54.75 37.1L50.55 21.413C50.33 20.87 49.67 20.87 49.45 21.413L45.25 37.1C44.111 41.35 41.35 44.111 37.1 45.25L21.413 49.45C20.98 49.604 20.87 49.78 20.87 50C20.87 50.22 20.98 50.396 21.413 50.55L37.1 54.75C41.35 55.889 44.111 58.65 45.25 62.9L49.45 78.588C49.67 79.13 50.33 79.13 50.55 78.588L54.75 62.9C55.775 59.075 58.51 56.48 62.8 55.25C67 54.05 72.8 52.55 79 52.55C83.2 52.55 86.65 54 85.4 57.6C83.1 64.2 72.3 68.4 61 69.75C60.3 69.87 59.7 70.45 59.4 71.2L50.977 91.349C50.651 92.12 49.349 92.12 49.023 91.349L40.6 71.2C40.3 70.45 39.7 69.87 39 69.75C27.2 67.9 12.5 60.4 12.5 50Z'

/** From this size in px the symbol uses the standard drawing; below it the one with wider white, which does not close up. */
const STANDARD_FROM = 32

/** The square ATOM63 symbol. */
export function AppLogoSymbol({ className, size = 24 }: { className?: string; size?: number }) {
  return (
    <svg className={className} aria-hidden="true" focusable="false" fill="none" height={size} width={size} viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <path d={size < STANDARD_FROM ? SYMBOL_SMALL_PATH : SYMBOL_PATH} fill="currentColor" fillRule="evenodd" />
    </svg>
  )
}

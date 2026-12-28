/**
 * The size the editor draws effects and folded sheets at, as a share of the page's own. It is smaller only in the browser
 * checks of a pull request, whose machines have no graphics card (`scripts/ci/run.ts`); a build never has it.
 */
export const DRAWN = import.meta.env.AXIS_DRAWN ?? 1

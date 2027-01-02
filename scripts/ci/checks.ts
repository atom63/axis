/*
 * Everything CI checks, in one list: `npm run check:all` runs it here, `check:core` what a pull request runs, `plan.ts` spreads it over GitHub's machines and
 * leaves out what already passed on the same files.
 *
 * Run by Node alone, before any package is installed: only types that can be stripped, no imports from `src`.
 */

export interface Check {
  /** The npm scripts it is made of, one after the other. The first one names it. */
  scripts: string[]
  /** How many processes share it (`scripts/shard.ts`), each doing its own cases. */
  shards?: number
  /** Not on a pull request, only at night. */
  night?: true
  /** On a pull request it does only its core, the cases that are not `night` (`scripts/shard.ts`), in so many processes. */
  core?: { shards?: number; seconds: number }
  /**
   * What it reads beside the code it imports: files or whole folders. The imports are followed from the script itself.
   * A file read and not named here fails the check (`guard.mjs`), as a change to it would go unnoticed;
   * one that only a browser or another program opens has to be named by hand.
   */
  reads?: string[]
  /** How many of a machine's four processors it keeps busy. A check that measures time takes all four. */
  slots?: 1 | 2 | 4
  /** About how long one process takes on GitHub's machines, to spread the work evenly. */
  seconds: number
}

/** The studio in a browser can reach all of the app, and Vite looks at every HTML page of the repository when it starts. */
const APP = ['scripts/layout-optical/generator.html', 'src', 'public', 'index.html', 'vite.config.ts', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json']
const ALL = ['.']
const PICTURES = ['public/samples', 'public/materials', 'public/objects', 'public/drawings', 'public/fonts']

export const CHECKS: Check[] = [
  { scripts: ['lint'], reads: ALL, seconds: 60 },
  { scripts: ['verify:leaks'], reads: ALL, seconds: 1 },
  { scripts: ['verify:ci'], reads: ALL, seconds: 1 },
  { scripts: ['verify:craft'], reads: ['src'], seconds: 1 },
  { scripts: ['verify:i18n'], reads: ['src'], seconds: 1 },
  // The workspace server serves what was built.
  { scripts: ['build', 'verify:workspace-server'], reads: [...APP, 'cli', 'scripts', 'tsconfig.cli.json'], seconds: 70 },
  { scripts: ['verify:determinism'], reads: PICTURES, seconds: 75 },
  { scripts: ['verify:tools'], shards: 6, core: { shards: 2, seconds: 125 }, reads: PICTURES, seconds: 290 },

  // It holds the solver to a time.
  { scripts: ['verify:layout-solver'], reads: [...PICTURES, 'scripts/fixtures'], slots: 4, seconds: 16 },
  { scripts: ['verify:layout-bench'], reads: [...PICTURES, 'scripts/fixtures'], seconds: 8 },
  { scripts: ['verify:layout-optical'], reads: [...PICTURES, 'scripts/layout-optical'], seconds: 4 },
  { scripts: ['verify:type-posters'], night: true, reads: PICTURES, seconds: 17 },
  { scripts: ['verify:picture-posters'], night: true, reads: PICTURES, seconds: 10 },
  { scripts: ['verify:cut-posters'], night: true, reads: PICTURES, seconds: 25 },
  { scripts: ['verify:over-posters'], night: true, reads: PICTURES, seconds: 16 },
  { scripts: ['verify:bleed-posters'], night: true, reads: PICTURES, seconds: 8 },
  { scripts: ['verify:turn-posters'], night: true, reads: PICTURES, seconds: 6 },
  { scripts: ['verify:corner-posters'], night: true, reads: PICTURES, seconds: 5 },
  { scripts: ['verify:surround-posters'], night: true, reads: PICTURES, seconds: 14 },
  { scripts: ['verify:layered-posters'], night: true, reads: PICTURES, seconds: 8 },
  { scripts: ['verify:properties'], shards: 5, core: { shards: 2, seconds: 110 }, reads: ['public', 'scripts/properties'], seconds: 215 },

  { scripts: ['verify:config'], reads: PICTURES, seconds: 2 },
  // Its shaders are drawn on every core there is.
  { scripts: ['verify:page'], shards: 6, core: { shards: 5, seconds: 80 }, reads: ['public'], slots: 2, seconds: 220 },
  { scripts: ['verify:library'], reads: ['public', 'src/library'], seconds: 2 },
  { scripts: ['verify:previews'], shards: 2, reads: ['public'], seconds: 95 },
  { scripts: ['verify:glyph-stores'], reads: ['public'], seconds: 40 },
  { scripts: ['verify:tool-definitions'], reads: ['public'], seconds: 5 },
  { scripts: ['verify:invariants'], reads: ['public', 'src'], seconds: 17 },
  { scripts: ['verify:separation'], reads: PICTURES, seconds: 9 },
  { scripts: ['verify:cli'], shards: 3, core: { shards: 3, seconds: 75 }, reads: ['public'], seconds: 150 },
  { scripts: ['verify:agent'], reads: [...APP, 'cli', 'bin', 'docs/AGENT.md', '.claude/skills'], seconds: 80 },
  { scripts: ['verify:demo-camera'], reads: ['demo.config.ts', 'src', 'scripts/demo'], seconds: 1 },

  { scripts: ['verify:ds-tokens'], reads: APP, seconds: 5 },
  { scripts: ['verify:library-canvas'], reads: APP, slots: 2, seconds: 130 },
  { scripts: ['verify:mockup'], shards: 2, reads: APP, slots: 2, seconds: 150 },
  { scripts: ['verify:object'], shards: 2, reads: APP, slots: 2, seconds: 145 },
  { scripts: ['verify:layout-ui'], shards: 8, core: { shards: 5, seconds: 115 }, reads: [...APP, 'cli'], slots: 2, seconds: 240 },
  { scripts: ['verify:flow-ui'], reads: APP, slots: 2, seconds: 75 },
  { scripts: ['verify:stale-chunk'], reads: [...APP, 'scripts'], slots: 2, seconds: 45 },
  { scripts: ['verify:open-again'], reads: [...APP, 'scripts'], slots: 2, seconds: 40 },
  { scripts: ['verify:opening-picture'], reads: [...APP, 'scripts'], slots: 2, seconds: 60 },
  // The tools' own pages, which only the local studio has.
  { scripts: ['verify:tool-ui'], night: true, shards: 3, reads: [...APP, 'cli'], slots: 4, seconds: 90 },
  // It holds the page to a number of frames a second.
  { scripts: ['verify:render-worker'], core: { seconds: 65 }, reads: APP, slots: 4, seconds: 200 },
  { scripts: ['verify:phone-ui'], reads: APP, slots: 2, seconds: 70 },
  { scripts: ['verify:workspace'], reads: [...APP, 'cli', 'bin'], slots: 2, seconds: 165 },
  { scripts: ['verify:agent-ui'], reads: [...APP, 'cli', 'bin', 'docs/AGENT.md', '.claude/skills'], slots: 2, seconds: 165 },
]

/** `core` runs on a pull request and on main, `all` at night and by hand. */
export type Depth = 'core' | 'all'

/** One process of a check: what is planned, run and remembered. */
export interface Unit {
  name: string
  check: Check
  depth: Depth
  seconds: number
  shard?: string
}

export function unitsOf(depth: Depth): Unit[] {
  return CHECKS.filter(({ night }) => depth === 'all' || !night).flatMap((check): Unit[] => {
    const name = check.scripts[0].replace('verify:', '')
    const { shards, seconds } = (depth === 'core' && check.core) || check
    const unit = { check, depth, seconds }
    if (!shards || shards === 1) return [{ name, ...unit }]
    return Array.from({ length: shards }, (_, i) => ({ name: `${name} ${i + 1}/${shards}`, shard: `${i + 1}/${shards}`, ...unit }))
  })
}

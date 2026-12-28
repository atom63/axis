/*
 * The outline of a character as a drawing uses it: at a size, with its bounds and as SVG path data. The same numbers
 * as opentype.js gives for the whole font (`npm run verify:glyph-stores`), without loading that library.
 */

export type OutlineCommand =
  | { type: 'M' | 'L'; x: number; y: number }
  | { type: 'Q'; x1: number; y1: number; x: number; y: number }
  | { type: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { type: 'Z' }

export interface OutlineShape {
  commands: OutlineCommand[]
  getBoundingBox: () => { x1: number; y1: number; x2: number; y2: number }
  toPathData: (decimals: number) => string
}

const KEYS = { M: ['x', 'y'], L: ['x', 'y'], Q: ['x1', 'y1', 'x', 'y'], C: ['x1', 'y1', 'x2', 'y2', 'x', 'y'], Z: [] } as const

/** The numbers of a command, x and y in turn. */
export const numbersOf = (command: { type: OutlineCommand['type'] }): number[] => KEYS[command.type].map((key) => (command as unknown as Record<string, number>)[key])

export const commandOf = (type: OutlineCommand['type'], numbers: number[]) => ({ type, ...Object.fromEntries(KEYS[type].map((key, index) => [key, numbers[index]])) }) as OutlineCommand

/** Where a cubic curve from `a` to `d` turns back, along one axis. */
function turns(a: number, b: number, c: number, d: number): number[] {
  const square = -3 * a + 9 * b - 9 * c + 3 * d
  const linear = 6 * a - 12 * b + 6 * c
  const constant = 3 * b - 3 * a
  const at: number[] = []
  if (square === 0) {
    if (linear !== 0) at.push(-constant / linear)
  } else {
    const under = Math.pow(linear, 2) - 4 * constant * square
    if (under >= 0) at.push((-linear + Math.sqrt(under)) / (2 * square), (-linear - Math.sqrt(under)) / (2 * square))
  }
  return at.filter((t) => t > 0 && t < 1).map((t) => Math.pow(1 - t, 3) * a + 3 * Math.pow(1 - t, 2) * t * b + 3 * (1 - t) * Math.pow(t, 2) * c + Math.pow(t, 3) * d)
}

function boundsOf(commands: OutlineCommand[]) {
  const xs: number[] = []
  const ys: number[] = []
  const curve = (all: number[], a: number, b: number, c: number, d: number) => all.push(a, d, ...turns(a, b, c, d))
  let [x, y, startX, startY] = [0, 0, 0, 0]
  for (const command of commands) {
    if (command.type === 'Z') {
      ;[x, y] = [startX, startY]
      continue
    }
    if (command.type === 'M') [startX, startY] = [command.x, command.y]
    if (command.type === 'C') {
      curve(xs, x, command.x1, command.x2, command.x)
      curve(ys, y, command.y1, command.y2, command.y)
    } else if (command.type === 'Q') {
      const [cx, cy] = [x + (2 / 3) * (command.x1 - x), y + (2 / 3) * (command.y1 - y)]
      curve(xs, x, cx, cx + (1 / 3) * (command.x - x), command.x)
      curve(ys, y, cy, cy + (1 / 3) * (command.y - y), command.y)
    } else {
      xs.push(command.x)
      ys.push(command.y)
    }
    ;[x, y] = [command.x, command.y]
  }
  if (!xs.length) return { x1: 0, y1: 0, x2: 0, y2: 0 }
  const least = (all: number[]) => all.reduce((a, b) => (b < a ? b : a))
  const most = (all: number[]) => all.reduce((a, b) => (b > a ? b : a))
  return { x1: least(xs), y1: least(ys), x2: most(xs), y2: most(ys) }
}

const pathData = (commands: OutlineCommand[], decimals: number) =>
  commands.map((command) => command.type + numbersOf(command).map((value, index) => (value >= 0 && index > 0 ? ' ' : '') + (Math.round(value) === value ? Math.round(value) : value.toFixed(decimals))).join('')).join('')

/** An outline in font units, y up, set at a size with its baseline's start at a point, y down. */
export function shapeAt(outline: OutlineCommand[], unitsPerEm: number, x: number, y: number, size: number): OutlineShape {
  const scale = (1 / unitsPerEm) * size
  const commands = outline.map((command) => commandOf(command.type, numbersOf(command).map((value, index) => (index % 2 ? y + -value * scale : x + value * scale))))
  return { commands, getBoundingBox: () => boundsOf(commands), toPathData: (decimals) => pathData(commands, decimals) }
}

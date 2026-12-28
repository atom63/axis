import { RATIO_SIZES } from '../tools/ratios'
import { mainGraphic, type Flow, type FlowNode, type Stage } from './flow'

/* Where the steps stand, in the flow's own px: a column for each, the words under the pictures, each column in the middle. */

export interface Placed {
  x: number
  y: number
  w: number
  /** Of the drawing; the name stands under it. */
  h: number
}

const COLUMN: Record<Stage, number> = { picture: 0, graphic: 1, text: 1, layout: 2, finished: 3 }
const WIDTH: Record<Stage, number> = { picture: 176, text: 208, graphic: 208, layout: 208, finished: 256 }
const APART = { x: 112, y: 40 }
const NAME = 32
export const WORDS_HEIGHT = 128

function heightOf({ versions }: Flow, node: FlowNode): number {
  if (node.stage === 'picture') return WIDTH.picture
  if (node.stage === 'text') return WORDS_HEIGHT
  const version = versions[node.versions[0]]
  const { width, height } = RATIO_SIZES[(node.stage === 'graphic' ? mainGraphic(version)?.canvas : undefined) ?? version.canvas ?? '4:5']
  return Math.round((WIDTH[node.stage] * height) / width)
}

export function placeNodes(flow: Flow): { at: Map<string, Placed>; width: number; height: number } {
  // Pictures over words, so that the words' wires do not cross the photo's.
  const order = (stage: Stage) => (stage === 'text' ? 1 : 0)
  const columns = [0, 1, 2, 3]
    .map((column) => flow.nodes.filter(({ stage }) => COLUMN[stage] === column).sort((a, b) => order(a.stage) - order(b.stage)).map((node) => ({ node, w: WIDTH[node.stage], h: heightOf(flow, node) })))
    .filter((column) => column.length)
  const heights = columns.map((column) => column.reduce((sum, { h }) => sum + h + NAME + APART.y, -APART.y))
  const height = Math.max(...heights)
  const at = new Map<string, Placed>()
  let x = 0
  for (const [index, column] of columns.entries()) {
    let y = (height - heights[index]) / 2
    for (const { node, w, h } of column) {
      at.set(node.key, { x, y, w, h })
      y += h + NAME + APART.y
    }
    x += Math.max(...column.map(({ w }) => w)) + APART.x
  }
  return { at, width: x - APART.x, height }
}

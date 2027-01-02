import { block, disc, fill, many, open, px, shut, stroke, within, type Sheet } from './draw'

/* Frames for a photo or words: clear inside, and cut to the size they are given. */

/** How large the fittings of a frame are, whatever its shape: a share of its short side, never more than a page can carry. */
const fitting = ({ w, h }: Sheet, share: number, most: number) => Math.min(Math.min(w, h) * share, most)

/** A heavy frame with a plate for the title and a corner cut off. */
export function plate(sheet: Sheet): string {
  const { w, h, line, dense, run } = sheet
  const bar = line * 2.4
  const cut = fitting(sheet, 0.2, 190)
  const tall = fitting(sheet, 0.17, 150)
  const wide = w * (0.34 + 0.2 * dense)
  const outer: [number, number][] = [[0, 0], [w, 0], [w, h - cut], [w - cut, h], [0, h]]
  const SLOPE = Math.SQRT2 - 1
  const inner: [number, number][] = [[bar, tall], [wide, tall], [wide + tall * 0.62, bar], [w - bar, bar], [w - bar, h - cut - bar * SLOPE], [w - cut - bar * SLOPE, h - bar], [bar, h - bar]]
  const off = bar * 1.6
  const wedge = Math.max(0, cut - off * Math.SQRT2)
  // Five slashes that pass through a slanted slot: one comes in as another goes out.
  const slant = (x: number, wide: number) => shut([[x + tall * 0.2, bar * 2.2], [x + tall * 0.2 + wide, bar * 2.2], [x + wide, bar * 2.2 + tall * 0.34], [x, bar * 2.2 + tall * 0.34]])
  const from = w - bar * 2.4 - tall * 1.7
  const slashes = Array.from({ length: 6 }, (_, i) => slant(from + tall * 0.3 * (i - 1 + run), tall * 0.12))
  return fill(shut(outer) + shut(inner), sheet) + fill(shut([[w, h], [w - wedge, h], [w, h - wedge]]), sheet) + within(slant(from, tall * 1.5), fill(slashes.join(''), sheet))
}

/** A window round at one end, with a rail along it. */
export function pod(sheet: Sheet): string {
  const { w, h, line, dense, run } = sheet
  const rail = fitting(sheet, 0.09, 60)
  const gap = rail * 0.55
  const pane = { x: line / 2, y: rail + gap, w: w - line, h: h - 2 * (rail + gap) }
  const round = (x: number, y: number, wide: number, tall: number) => {
    const r = Math.min(tall / 2, wide / 2)
    return `M${px(x)} ${px(y)}H${px(x + wide - r)}a${px(r)} ${px(r)} 0 0 1 ${px(r)} ${px(r)}V${px(y + tall - r)}a${px(r)} ${px(r)} 0 0 1 ${px(-r)} ${px(r)}H${px(x)}Z`
  }
  const inset = line * 2.6
  const count = many(8, 22, dense)
  const pitch = (w * 0.46) / count
  const slashes = Array.from({ length: count }, (_, i) => {
    const x = w * 0.54 + pitch * i
    const lit = (i + Math.floor(run * count)) % count < count * 0.35
    const d = shut([[x + rail * 0.35, line / 2], [x + rail * 0.35 + pitch * 0.45, line / 2], [x + pitch * 0.45, rail - line / 2], [x, rail - line / 2]])
    return lit ? fill(d, sheet) : stroke(d, sheet, 0.6)
  })
  const foot = h - rail
  return stroke(round(pane.x, pane.y, pane.w, pane.h), sheet, 1.6) + stroke(round(pane.x, pane.y + inset, pane.w - inset, pane.h - 2 * inset), sheet, 0.6) + within(block(0, 0, w, rail), slashes.join(''))
    + fill(block(0, 0, w * 0.5, rail * 0.34) + block(w * 0.5, foot + rail * 0.66, w * 0.5, rail * 0.34) + block(w - rail * 0.34, h - Math.min(h * 0.24, rail * 4), rail * 0.34, Math.min(h * 0.24, rail * 4) - rail * 0.34), sheet)
    + stroke(`M0 ${px(foot + line)}H${px(w * 0.42)}`, sheet, 0.8) + fill(disc(w * 0.42, foot + line, line * 2), sheet)
}

/** A form to fill in: cells of hairlines with a node wherever two meet. */
export function form(sheet: Sheet): string {
  const { w, h, line, dense, run, rng } = sheet
  const node = line * 2
  // Room for the spark, which is larger than the nodes it passes.
  const edge = node * 1.3
  const [x0, x1, y0, y1] = [edge, w - edge, edge, h - edge]
  const at = (t: number, from: number, to: number) => from + (to - from) * t
  const head = y0 + fitting(sheet, 0.1, 90)
  const middle = at(rng.float(0.44, 0.56), head, y1)
  const post = at(rng.float(0.42, 0.58), x0, x1)
  const side = at(rng.float(0.26, 0.36), x0, x1)
  const low = at(rng.float(0.4, 0.6), middle, y1)
  const rows = many(3, 8, dense)
  const lines = Array.from({ length: rows - 1 }, (_, i) => at((i + 1) / rows, middle, y1))
  const nodes: [number, number][] = [[x0, y0], [x1, y0], [x0, head], [x1, head], [post, head], [post, middle], [x0, middle], [x1, middle], [side, middle], [x0, low], [side, low], [x0, y1], [side, y1], [x1, y1]]
  const grid = [[[x0, head], [x1, head]], [[x0, middle], [x1, middle]], [[post, head], [post, middle]], [[side, middle], [side, y1]], [[x0, low], [side, low]]] as [number, number][][]
  // A spark goes once round the frame.
  const round = 2 * (x1 - x0 + y1 - y0)
  const along = run * round
  const spark: [number, number] = along < x1 - x0 ? [x0 + along, y0] : along < x1 - x0 + y1 - y0 ? [x1, y0 + along - (x1 - x0)] : along < 2 * (x1 - x0) + y1 - y0 ? [x1 - (along - (x1 - x0) - (y1 - y0)), y1] : [x0, y1 - (along - 2 * (x1 - x0) - (y1 - y0))]
  return stroke(shut([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) + grid.map(open).join(''), sheet) + stroke(lines.map((y) => open([[side, y], [x1, y]])).join(''), sheet, 0.6) + fill(nodes.map(([x, y]) => disc(x, y, node)).join(''), sheet) + (run ? fill(disc(...spark, edge), sheet) : '')
}

/** A window of a system that never was. */
export function desktop(sheet: Sheet): string {
  const { w, h, line, dense, run } = sheet
  const bar = fitting(sheet, 0.11, 72)
  const edge = line / 2
  const button = bar * 0.56
  const spot = (i: number) => w - edge - (bar - button) / 2 - button - i * button * 1.35
  const signs = [
    open([[spot(0) + button * 0.28, bar / 2 - button * 0.22], [spot(0) + button * 0.72, bar / 2 + button * 0.22]]) + open([[spot(0) + button * 0.72, bar / 2 - button * 0.22], [spot(0) + button * 0.28, bar / 2 + button * 0.22]]),
    disc(spot(1) + button / 2, bar / 2, button * 0.2),
    open([[spot(2) + button * 0.26, bar / 2 + button * 0.2], [spot(2) + button * 0.74, bar / 2 + button * 0.2]]),
  ]
  const stripes = Math.max(2, many(2, 6, dense))
  const from = bar * 0.5
  const to = spot(2) - bar * 0.4
  const ridges = Array.from({ length: stripes }, (_, i) => block(from, bar * (0.24 + (0.52 * (i + 0.25)) / stripes), Math.max(0, to - from), (bar * 0.26) / stripes))
  const rail = bar * 0.7
  const foot = h - rail
  const [side, room] = [w - rail, foot - bar - 2 * rail]
  const thumb = room * 0.3
  const slide = bar + rail + (room - thumb) * (0.5 - 0.5 * Math.cos(Math.PI * 2 * run))
  const arrow = (y: number, way: number) => shut([[side + rail * 0.3, y + rail * (0.5 + 0.14 * way)], [side + rail * 0.7, y + rail * (0.5 + 0.14 * way)], [side + rail * 0.5, y + rail * (0.5 - 0.18 * way)]])
  return stroke(shut([[edge, edge], [w - edge, edge], [w - edge, h - edge], [edge, h - edge]]), sheet, 1) + stroke(open([[0, bar], [w, bar]]) + open([[0, foot], [w, foot]]) + open([[side, bar], [side, h]]) + open([[side, bar + rail], [w, bar + rail]]) + open([[side, foot - rail], [w, foot - rail]]), sheet, 0.8)
    + fill(ridges.join(''), sheet) + stroke([0, 1, 2].map((i) => block(spot(i), (bar - button) / 2, button, button)).join('') + signs.join(''), sheet, 0.8)
    + (room > rail ? fill(block(side + rail * 0.22, slide + line, rail * 0.56, thumb - line * 2) + arrow(bar, 1) + arrow(foot - rail, -1), sheet) : '')
    + fill(Array.from({ length: 3 }, (_, i) => block(w * 0.02 + bar * 0.2 + i * rail * 0.5, foot + rail * 0.38, rail * 0.24, rail * 0.24)).join(''), sheet)
    + stroke([0.3, 0.55, 0.8].map((t) => open([[side + rail * t, h - rail * 0.18], [w - rail * 0.18, h - rail * (1 - t) - rail * 0]])).join(''), sheet, 0.5)
}

/** Two bent tubes that pass over and under each other, the same from both ends. */
export function girder(sheet: Sheet): string {
  const { w, h, line, dense, rng, run } = sheet
  const tube = Math.max(line * 3, h * 0.19)
  const [top, low] = [tube / 2, h - tube / 2]
  const slope = low - top
  // Between two crossings the tubes lie flat, for longer or shorter.
  const half = Math.max(1, Math.round((w / 2 - tube / 2) / (slope + h * (1.5 - 1.1 * dense))))
  const flats = Array.from({ length: half }, () => rng.float(0.3, 1.7))
  const room = w / 2 - tube / 2 - slope * (half - 0.5)
  const share = room / flats.reduce((a, b) => a + b, 0)
  const right: [number, number][] = [[w / 2, h / 2]]
  let [x, level] = [w / 2 + slope / 2, 0]
  flats.forEach((flat, i) => {
    right.push([x, level ? low : top])
    x += flat * share
    right.push([x, level ? low : top])
    if (i < half - 1) x += slope
    level = 1 - level
  })
  const left = right.toReversed().slice(0, -1).map(([a, b]): [number, number] => [w - a, h - b])
  const one = [...left, ...right]
  const paths = [open(one), open(one.map(([a, b]): [number, number] => [a, h - b]))]
  const ends = 'stroke-linecap="square" stroke-linejoin="miter" fill="none"'
  const drawn = (d: string, color: string, wide: number) => `<path d="${d}" ${ends} stroke="${color}" stroke-width="${px(wide)}" />`
  // Where they cross, one goes over: it cuts the other short and keeps its own two edges whole.
  const crossings = [w / 2, ...right.flatMap(([at], k) => (k % 2 === 0 && k > 0 && k < right.length - 1 ? [at + slope / 2, w - at - slope / 2] : []))].sort((a, b) => a - b)
  const over = crossings.map((at, i) => {
    const way = i % 2 ? 1 : -1
    const [dx, dy] = [Math.SQRT1_2, Math.SQRT1_2 * way]
    const bar = (reach: number, off: number) => open([-1, 1].map((end): [number, number] => [at + dx * reach * end - dy * off, h / 2 + dy * reach * end + dx * off]))
    const [gap, edge] = [tube / 2 + line * 1.5, (tube - line) / 2]
    return `<path d="${bar(gap, 0)}" stroke="#000" stroke-width="${px(tube + line * 3)}" /><path d="${bar(gap, edge)}${bar(gap, -edge)}" stroke="#fff" stroke-width="${px(line)}" />`
  })
  const tubes = (own: string) => drawn(own, '#fff', tube) + drawn(own, '#000', tube - line * 2)
  const t = 0.5 - 0.5 * Math.cos(Math.PI * 2 * run)
  const pin = right[right.length - 1]
  const reach = (pin[0] - right[right.length - 2][0]) * t
  const pins = [[pin[0] - reach, pin[1]], [w - pin[0] + reach, h - pin[1]], [pin[0] - reach, h - pin[1]], [w - pin[0] + reach, pin[1]]].map(([a, b]) => disc(a, b, tube * 0.17))
  return `<mask id="tube">${paths.map(tubes).join('')}${over.join('')}</mask><g mask="url(#tube)">${fill(block(0, 0, w, h), sheet)}</g>${fill(pins.join(''), sheet)}`
}

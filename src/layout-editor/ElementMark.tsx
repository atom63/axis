import { Image, StickyNote, Type } from 'lucide-react'
import type { ResolvedElement, ShapeColor } from '../page/types'
import type { ToolPalettePreset } from '../tools/types'

/** What an element is, drawn small: a shape as itself in its own colours, so that shapes of one name are told apart. */
export function ElementMark({ element, palette }: { element: ResolvedElement; palette: ToolPalettePreset }) {
  if (element.kind !== 'shape') {
    const Kind = element.kind === 'text' ? Type : element.kind === 'sheet' ? StickyNote : Image
    return <Kind className="element-mark" aria-hidden />
  }
  const { box, parts } = element.shape
  const colour = (of: ShapeColor | undefined) => (of ? (of in palette.roles ? palette.roles[of as keyof typeof palette.roles] : of) : 'none')
  // Half of a stroke lies outside the box of its path.
  const past = Math.max(0, ...parts.map(({ stroke, width }) => (stroke ? width / 2 : 0)))
  const [w, h] = [Math.max(box.w + 2 * past, 1), Math.max(box.h + 2 * past, 1)]
  return (
    <svg className="element-mark" data-shape="" viewBox={`${box.x - past} ${box.y - past} ${w} ${h}`} aria-hidden>
      {parts.map(({ d, fill, stroke, width, round, evenodd }, i) => (
        <g key={i} fillRule={evenodd ? 'evenodd' : undefined}>
          {/* The edge keeps a shape in the panel's own colour in sight. */}
          <path className="element-mark__edge" d={d} />
          <path d={d} fill={colour(fill ?? (stroke ? undefined : 'ink'))} stroke={colour(stroke)} strokeWidth={width} strokeLinecap={round ? 'round' : undefined} strokeLinejoin={round ? 'round' : undefined} />
        </g>
      ))}
    </svg>
  )
}

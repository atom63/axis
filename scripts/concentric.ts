import type { Page } from 'playwright'

/**
 * Corners that lie one in the other share a centre: the inner radius is the outer one less the gap between them.
 * What lies a whole item step (8 px) in, a pill and a circle have a shape of their own.
 */

/** Parts of the design system whose corners it sets itself: a tile's picture keeps a small corner of its own. */
const SET_BY_THE_SYSTEM = ['.a63-MediaTile-media in .a63-MediaTile-button']

/** Every place where a rounded box sits in the corner of another and the two arcs do not share a centre. */
export async function cornerDrift(page: Page): Promise<string[]> {
  // esbuild names inner functions with a helper the page does not have.
  await page.evaluate('globalThis.__name ??= (made) => made')
  const found = await page.evaluate(() => {
    type Box = { name: string; left: number; top: number; right: number; bottom: number; radii: number[]; clips: boolean }
    const CORNERS = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'] as const
    const nameOf = (element: Element) => {
      const own = [...element.classList].find((name) => /__|^studio|^a63/.test(name)) ?? element.getAttribute('data-slot') ?? element.classList[0]
      return own ? `.${own}` : element.tagName.toLowerCase()
    }
    const seen = (color: string) => color !== 'transparent' && !/(, 0\)|\/ 0\))$/.test(color)
    const box = (name: string, style: CSSStyleDeclaration, left: number, top: number, width: number, height: number, scale: number): Box => {
      const most = Math.min(width, height) / 2
      const radii = CORNERS.map((corner) => {
        const value = style[`border${corner}Radius`]
        return Math.min(most, value.includes('%') ? (parseFloat(value) / 100) * Math.min(width, height) : parseFloat(value) * scale)
      })
      return { name, left, top, right: left + width, bottom: top + height, radii, clips: style.overflow !== 'visible' }
    }
    const drawn = (style: CSSStyleDeclaration) =>
      seen(style.backgroundColor) || style.backgroundImage !== 'none' || style.boxShadow !== 'none' || CORNERS.some((_, at) => {
        const side = (['Top', 'Right', 'Bottom', 'Left'] as const)[at]
        return parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none' && seen(style[`border${side}Color`])
      })
    const found = new Map<string, string>()
    const compare = (inner: Box, outer: Box, clip?: Box) => {
      if (Math.min(inner.right - inner.left, inner.bottom - inner.top) < 6) return
      const gaps = { left: inner.left - outer.left, right: outer.right - inner.right, top: inner.top - outer.top, bottom: outer.bottom - inner.bottom }
      CORNERS.forEach((corner, at) => {
        const x = corner.endsWith('Left') ? gaps.left : gaps.right
        const y = corner.startsWith('Top') ? gaps.top : gaps.bottom
        const most = Math.min(inner.right - inner.left, inner.bottom - inner.top) / 2
        const [near, far] = [Math.min(x, y), Math.max(x, y)]
        const [r, R] = [inner.radii[at], outer.radii[at]]
        if (near < -0.6 || far >= R || far > 7.5 || r >= most - 0.5) return
        // What fills the frame that cuts it takes the frame's corner.
        if (clip) {
          const past = Math.max(corner.endsWith('Left') ? inner.left - clip.left : clip.right - inner.right, corner.startsWith('Top') ? inner.top - clip.top : clip.bottom - inner.bottom)
          if (past < 1.6 && r <= clip.radii[at]) return
        }
        const [low, high] = [Math.min(most, R - far), Math.min(most, R - near)]
        if (r > low - 1.1 && r < high + 1.1) return
        const key = `${inner.name} in ${outer.name}`
        if (!found.has(key)) found.set(key, `${key}: ${corner} radius ${r.toFixed(1)} in ${R.toFixed(1)}, gap ${x.toFixed(1)} x ${y.toFixed(1)}, wants ${low.toFixed(1)}–${high.toFixed(1)}`)
      })
    }
    const walk = (element: Element, outer?: Box, clip?: Box) => {
      if (element.matches('svg, .layout-canvas__art, script, style, [data-slot="scroll-area-scrollbar"], .a63-ScrollArea-scrollbar') || !element.checkVisibility()) return
      const style = getComputedStyle(element)
      const rect = element.getBoundingClientRect()
      const html = element as HTMLElement
      const scale = html.offsetWidth ? rect.width / html.offsetWidth : 1
      let next = outer
      let cut = clip
      if (rect.width > 1 && rect.height > 1) {
        const own = box(nameOf(element), style, rect.left, rect.top, rect.width, rect.height, scale)
        const media = element.matches('img, video, canvas')
        const rounded = own.radii.some((radius) => radius > 0.5)
        const draws = media || drawn(style) || (rounded && (own.clips || element.matches('button, a, input, [role]')))
        if (draws) {
          if (outer) compare(own, outer, clip)
          if (rounded) next = own
          if (rounded && own.clips) cut = own
        }
        for (const part of ['::before', '::after']) {
          const face = getComputedStyle(element, part)
          if (face.content === 'none' || face.position !== 'absolute' || style.position === 'static') continue
          const [l, t, r, b] = [face.left, face.top, face.right, face.bottom].map((value) => parseFloat(value) * scale)
          if ([l, t, r, b].some(Number.isNaN)) continue
          const [bl, bt, br, bb] = [style.borderLeftWidth, style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth].map((value) => parseFloat(value) * scale)
          const plate = box(`${own.name}${part}`, face, rect.left + bl + l, rect.top + bt + t, rect.width - bl - br - l - r, rect.height - bt - bb - t - b, scale)
          if (!drawn(face) && !plate.radii.some((radius) => radius > 0.5)) continue
          if (plate.right - plate.left < 2 || plate.bottom - plate.top < 2) continue
          // A plate that reaches past the element lies behind it: the element is what sits in it.
          if (l < -0.5 || t < -0.5) {
            next = drawn(style) ? own : plate
            if (next === own) compare(own, plate)
          } else if (next && drawn(face)) compare(plate, next, cut)
        }
      }
      for (const child of element.children) walk(child, next, cut)
    }
    walk(document.body)
    return [...found.values()]
  })
  return found.filter((line) => !SET_BY_THE_SYSTEM.some((pair) => line.startsWith(pair)))
}

/** Fails when a corner on the screen does not follow the one round it. */
export async function cornersShareCentre(page: Page, where: string) {
  const odd = await cornerDrift(page)
  if (odd.length) throw new Error(`${where}: corners that do not share a centre (scripts/concentric.ts):\n  ${odd.join('\n  ')}`)
}

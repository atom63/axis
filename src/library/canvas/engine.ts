import { MOTION } from '../../motion/tokens'
import { Pictures, type PictureFiles } from './pictures'
import { scatter, sequence, type Kin, type Place } from './scatter'
import { canvasShapes, EYE, newPose, POSTER_HEIGHT, type CanvasShape, type Pose, type Shape, type View } from './shapes'

/*
 * The library's canvas: every poster a sheet in space, drawn with WebGL. It knows nothing of the page around it; the
 * page tells it what the hand does and is told which poster is pointed at.
 */

const ACROSS = 8
const ALONG = 10
/** Four vectors a poster: middle and scale, turn, size and bend, then solidity, fog, whether it has its picture, light. */
const POSTER = new Float32Array(16)

const VERTEX = `#version 300 es
in vec2 at;
uniform vec4 poster[4];
uniform vec2 eye;
uniform vec2 lag;
out vec2 on;
out float light;
void main() {
  on = at;
  vec3 p = vec3(at * poster[2].xy * poster[0].w, 0.);
  p.z = -.5 * dot(poster[2].zw, p.xy * p.xy);
  vec3 n = normalize(vec3(poster[2].zw * p.xy, 1.));
  vec4 q = poster[1];
  p += 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p);
  n += 2. * cross(q.xyz, cross(q.xyz, n) + q.w * n);
  p += poster[0].xyz;
  // What is far from the middle follows the hand a little later.
  vec2 off = p.xy / max(.5, -p.z);
  p.xy += lag * min(dot(off, off), 1.5) * -p.z;
  light = abs(dot(n, normalize(p)));
  gl_Position = vec4(p.xy * eye, -p.z - .1, -p.z);
}`

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 on;
in float light;
uniform vec4 poster[4];
uniform sampler2D picture;
uniform vec3 ground;
uniform vec3 blank;
uniform vec3 ink;
uniform float time;
out vec4 color;
/** The dots of a print on a sheet that waits for its picture; they swell slowly and shrink as it comes. */
float dots(vec2 at, float there) {
  float cell = .05;
  vec2 q = mat2(.7071, -.7071, .7071, .7071) * at / cell;
  vec2 middle = (floor(q) + .5) * cell * mat2(.7071, -.7071, .7071, .7071);
  float swell = (sin(middle.x * 5. + middle.y * 3. - time * 2.1) + sin(middle.y * 6. - middle.x * 2. - time * 1.5 + 1.)) / 4. + .5;
  float r = (.06 + .5 * swell) * (1. - there);
  float off = length(fract(q) - .5);
  float soft = max(fwidth(q.x) + fwidth(q.y), 1e-4);
  return clamp((r - off) / soft + .5, 0., 1.) * step(.01, r);
}
void main() {
  vec2 size = poster[2].xy;
  float corner = .022;
  vec2 to = abs(on) * size - size * .5 + corner;
  float edge = length(max(to, 0.)) + min(max(to.x, to.y), 0.) - corner;
  float soft = max(fwidth(edge), 1e-5);
  float solid = clamp(.5 - edge / soft, 0., 1.) * poster[3].x;
  if (solid < .004) discard;
  vec3 c = mix(blank, texture(picture, vec2(on.x + .5, .5 - on.y)).rgb, max(poster[3].z, 0.));
  // Below zero its picture did not come: a plain sheet.
  if (poster[3].z >= 0. && poster[3].z < 1.) c = mix(c, ink, .3 * dots(on * size, poster[3].z));
  // A hairline, so a poster in the ground's colour has an edge.
  c = mix(c, ink, .12 * clamp(1.5 + edge / soft, 0., 1.));
  c *= mix(poster[3].w, 1., smoothstep(.1, .85, light));
  c = mix(c, ground, poster[3].y);
  color = vec4(c * solid, solid);
}`

export interface CanvasColors {
  ground: readonly number[]
  blank: readonly number[]
  ink: readonly number[]
}

/** A poster as it stands on the canvas now. */
export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

interface Sheet {
  place: Place
  size: { width: number; height: number }
  /** Where it is, where it was as its shape changed, and where the shape wants it. */
  now: Pose
  from: Pose
  aim: Pose
  /** How long after the change it leaves, from 0 to 1. */
  after: number
  /** How far it answers the pointer, and how far it has come to the front. */
  hover: number
  front: number
}

const blend = (from: number, to: number, at: number) => from + (to - from) * at
/** Nothing slower than this many frames a second is caught up with, so a pause does not make a jump. */
const LONGEST = 1 / 15
/** After this long without a hand on it the canvas moves by itself. */
const REST_AFTER = 2.5

export class PosterCanvas {
  /** Called when another poster is pointed at. */
  onHover?: (poster: number | undefined) => void
  /** Called after each frame. */
  onFrame?: () => void
  /** Whether posters in view still wait for their pictures, until all have had one once. */
  onBlank?: (blank: boolean) => void
  private blank = true
  private filled = false

  private readonly gl: WebGL2RenderingContext
  private readonly uniforms: Record<'poster' | 'eye' | 'lag' | 'ground' | 'blank' | 'ink' | 'time', WebGLUniformLocation | null>
  private readonly pictures: Pictures
  private readonly shapes: Record<CanvasShape, Shape>
  private readonly sheets: Sheet[]
  private readonly order: Sheet[]
  private shape: CanvasShape
  private changedAt = 0
  private readonly madeAt = performance.now() / 1000
  private readonly view: View
  private readonly aim: View
  private readonly before: View
  private lag = { x: 0, y: 0 }
  private width = 1
  private height = 1
  private scale = 1
  private resized = true
  private pointer?: { x: number; y: number }
  /** The keyboard leads: the poster closest to the middle is the one pointed at. */
  private keyed = false
  private hovered?: Sheet
  /** The one picked last: of all the copies of a poster, it is the one that comes to the front. */
  private picked?: Sheet
  private front?: Sheet
  /** How far the others have stepped back from the one in front, from 0 to 1. */
  private quiet = 0
  private held = false
  private touchedAt = 0
  private last = 0
  private frame = 0
  private running = false
  private still: boolean
  private readonly canvas: HTMLCanvasElement
  private colors: CanvasColors

  constructor(
    canvas: HTMLCanvasElement,
    files: readonly (PictureFiles & Kin)[],
    shape: CanvasShape,
    colors: CanvasColors,
    { still = false, small = false } = {},
  ) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('This browser has no WebGL 2')
    this.gl = gl
    this.canvas = canvas
    this.colors = colors
    this.still = still
    const program = link(gl)
    gl.useProgram(program)
    this.uniforms = Object.fromEntries(['poster', 'eye', 'lag', 'ground', 'blank', 'ink', 'time'].map((name) => [name, gl.getUniformLocation(program, name)])) as PosterCanvas['uniforms']
    sheetOfPaper(gl, program)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    this.pictures = new Pictures(gl, files, (small ? 90 : 260) * 2 ** 20)

    const { rows, places } = scatter(files)
    this.shapes = canvasShapes(places, rows)
    const next = sequence(3)
    this.sheets = places.map((place) => {
      const { width, height } = files[place.poster]
      // They come from a point far off.
      const from = { ...newPose(), x: (next() - 0.5) * 6, y: (next() - 0.5) * 6, z: -70, qz: next() - 0.5, alpha: 0, fog: 1 }
      const fits = Math.min(1, (height ? width / height : 1) / (1 / POSTER_HEIGHT))
      return { place, size: { width: fits, height: Math.min(POSTER_HEIGHT, height / width) }, now: { ...from }, from, aim: newPose(), after: 0, hover: 0, front: 0 }
    })
    this.order = [...this.sheets]
    this.shape = shape
    this.fit()
    this.view = this.shapes[shape].start(this.width / this.height)
    this.aim = { ...this.view }
    this.before = { ...this.view }
    this.stagger()
  }

  /** How many posters have their picture. */
  get ready() {
    return this.pictures.ready
  }

  start() {
    if (this.running) return
    this.running = true
    this.last = performance.now() / 1000
    if (!this.changedAt) this.changedAt = this.touchedAt = this.last
    const draw = () => {
      if (!this.running) return
      this.frame = requestAnimationFrame(draw)
      this.draw(performance.now() / 1000)
    }
    this.frame = requestAnimationFrame(draw)
  }

  stop() {
    this.running = false
    cancelAnimationFrame(this.frame)
  }

  dispose() {
    this.stop()
    this.pictures.dispose()
  }

  /** Without its own movement, for people who ask for less of it. */
  calm(still: boolean) {
    this.still = still
  }

  recolor(colors: CanvasColors) {
    this.colors = colors
  }

  /** The window has another size. The next frame takes it, as a canvas is empty from then until it is drawn. */
  resize() {
    this.resized = true
  }

  private fit() {
    const { canvas } = this
    this.resized = false
    this.width = Math.max(1, canvas.clientWidth)
    this.height = Math.max(1, canvas.clientHeight)
    this.scale = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(this.width * this.scale)
    canvas.height = Math.round(this.height * this.scale)
  }

  /** The posters fly into another shape. */
  change(shape: CanvasShape) {
    if (shape === this.shape) return
    this.shape = shape
    for (const sheet of this.sheets) Object.assign(sheet.from, sheet.now)
    Object.assign(this.aim, this.shapes[shape].start(this.width / this.height))
    Object.assign(this.view, this.aim)
    Object.assign(this.before, this.aim)
    this.changedAt = this.touchedAt = performance.now() / 1000
    this.lag = { x: 0, y: 0 }
    this.stagger()
  }

  /** The hand moved by this many pixels, holding the canvas. */
  drag(dx: number, dy: number) {
    this.move(this.shapes[this.shape].drag(this.aim), dx, dy)
  }

  scroll(dx: number, dy: number) {
    this.move(this.shapes[this.shape].scroll(this.aim), dx, dy)
  }

  /** Comes closer or goes back; around a point of the canvas, else its middle. */
  zoom(by: number, at?: { x: number; y: number }) {
    const half = this.height / 2
    this.shapes[this.shape].zoom(this.aim, by, at ? (at.x - this.width / 2) / half : 0, at ? (half - at.y) / half : 0)
    this.touch()
  }

  /** An arrow key: one poster along. The one in the middle is then the one pointed at. */
  step(x: number, y: number) {
    const { step } = this.shapes[this.shape]
    this.aim.x += x * step.x
    this.aim.y += y * step.y
    this.aim.z += y * step.z
    this.keyed = true
    this.touch()
  }

  hold(held: boolean) {
    this.held = held
    this.touch()
  }

  /** Where the pointer is, undefined when it is not over the canvas. */
  point(at: { x: number; y: number } | undefined) {
    this.pointer = at
    this.keyed = false
    if (at) this.touchedAt = performance.now() / 1000
  }

  /** Picks the poster at a point of the canvas, or without one the poster in the middle. */
  pick(at?: { x: number; y: number }) {
    this.picked = at ? this.sheetAt(at.x, at.y) : this.middle()
    return this.picked?.place.poster
  }

  /** Brings a poster to the front, facing the eye: the copy picked, or else the one that is seen best. Undefined puts it back. */
  bring(poster: number | undefined) {
    if (poster === this.front?.place.poster) return
    this.touch()
    if (poster === undefined) {
      this.front = undefined
      return
    }
    this.front = this.picked?.place.poster === poster ? this.picked : this.middle(poster)
  }

  /** Where the poster in front will stand, in pixels of the canvas. */
  frontRect(): Rect | undefined {
    if (!this.front) return undefined
    const { size } = this.front
    const unit = this.height / (2 * EYE * this.frontDistance(size))
    const [width, height] = [size.width * unit, size.height * unit]
    return { left: (this.width - width) / 2, top: (this.height - height) / 2, width, height }
  }

  /** Where the poster pointed at is. */
  hoveredRect(): Rect | undefined {
    if (!this.hovered || this.front) return undefined
    const corners = this.corners(this.hovered)
    const left = Math.min(...corners.map(({ x }) => x))
    const top = Math.min(...corners.map(({ y }) => y))
    return { left, top, width: Math.max(...corners.map(({ x }) => x)) - left, height: Math.max(...corners.map(({ y }) => y)) - top }
  }

  private frontDistance({ width, height }: Sheet['size']) {
    return Math.max(height / (0.72 * 2 * EYE), width / (0.84 * 2 * EYE * (this.width / this.height)))
  }

  private touch() {
    this.touchedAt = performance.now() / 1000
  }

  private move(by: View, dx: number, dy: number) {
    const [x, y] = [dx / this.height, dy / this.height]
    this.aim.x += x * by.x
    this.aim.y += y * by.y
    this.aim.z += y * by.z
    this.touch()
  }

  /** Who leaves first as the shape changes: those that end up in the middle. */
  private stagger() {
    const { aim } = this
    const shape = this.shapes[this.shape]
    shape.clamp(aim, this.width / this.height)
    this.sheets.forEach((sheet, at) => {
      shape.pose(at, aim, sheet.aim)
      const off = Math.hypot(sheet.aim.x, sheet.aim.y) / Math.max(1, -sheet.aim.z)
      sheet.after = Math.min(1, off / 1.2)
    })
  }

  private draw(now: number) {
    if (this.resized) this.fit()
    const passed = Math.min(LONGEST, now - this.last)
    this.last = now
    this.travel(now, passed)
    this.place(now, passed)
    this.pointAt()
    this.paint(now)
    this.onFrame?.()
  }

  private travel(now: number, passed: number) {
    const { view, aim, before } = this
    const shape = this.shapes[this.shape]
    if (!this.still && !this.held && !this.front && !this.keyed) {
      const resting = Math.min(1, Math.max(0, (now - this.touchedAt - REST_AFTER) / 1.5))
      aim.x += shape.rest.x * passed * resting
      aim.y += shape.rest.y * passed * resting
      aim.z += shape.rest.z * passed * resting
    }
    shape.clamp(aim, this.width / this.height)
    // The canvas follows the hand at once while it holds it, and glides out when it lets go.
    const follow = 1 - Math.exp(-passed * (this.still ? 60 : this.held ? 18 : 7))
    Object.assign(before, view)
    view.x += (aim.x - view.x) * follow
    view.y += (aim.y - view.y) * follow
    view.z += (aim.z - view.z) * follow
    if (this.still) return
    // How fast the picture goes over the window, in heights a second.
    const by = shape.drag(view)
    const speed = (moved: number, whole: number) => (whole ? Math.max(-3, Math.min(3, moved / whole / Math.max(passed, 1e-3))) : 0)
    const settle = 1 - Math.exp(-passed * 10)
    this.lag.x += (-0.05 * speed(view.x - before.x, by.x) - this.lag.x) * settle
    this.lag.y += (0.05 * speed(view.y - before.y, by.y) - this.lag.y) * settle
  }

  private place(now: number, passed: number) {
    const { ease, shape: flight, spread, lift } = MOTION.canvas
    const shape = this.shapes[this.shape]
    const since = now - this.changedAt
    const flying = !this.still && since < flight + spread
    const answer = 1 - Math.exp(-passed * 14)
    const come = (at: number, forward: boolean) => (this.still ? Number(forward) : Math.min(1, Math.max(0, at + ((forward ? 1 : -1) * passed) / lift)))
    this.quiet = come(this.quiet, !!this.front)
    this.sheets.forEach((sheet, at) => {
      const { now: pose, aim, from } = sheet
      shape.pose(at, this.view, aim)
      if (flying) {
        const gone = ease.at((since - sheet.after * spread) / flight)
        between(from, aim, gone, pose)
        // Changing places they give each other room.
        pose.z -= Math.sin(Math.PI * gone) * 2.5
      } else Object.assign(pose, aim)
      sheet.hover += ((sheet === this.hovered && !this.front ? 1 : 0) - sheet.hover) * (this.still ? 1 : answer)
      if (sheet.hover > 0.002) {
        // Straight towards the eye, so it grows without leaving the pointer.
        const nearer = 1 - 0.09 * sheet.hover
        pose.x *= nearer
        pose.y *= nearer
        pose.z *= nearer
        pose.fog *= 1 - sheet.hover
      }
      const front = sheet === this.front
      sheet.front = come(sheet.front, front)
      if (sheet.front > 0) {
        const there = thereAndBack(sheet.front, front)
        const { x, y } = pose
        const z = Math.min(pose.z, -0.1)
        const near = -this.frontDistance(sheet.size)
        between(pose, { ...newPose(), z: near }, there, pose)
        // Even as it is seen: its size in the window goes with one over the distance.
        pose.z = 1 / blend(1 / z, 1 / near, there)
        pose.x = blend(x / z, 0, there) * pose.z
        pose.y = blend(y / z, 0, there) * pose.z
      }
    })
  }

  private pointAt() {
    const pointed = this.keyed ? this.middle() : this.pointer && this.sheetAt(this.pointer.x, this.pointer.y)
    const hovered = this.held || this.front ? undefined : pointed
    if (hovered === this.hovered || this.front) return
    this.hovered = hovered
    this.onHover?.(hovered?.place.poster)
  }

  /** The poster closest to the middle of the window and to the eye; of all, or of the copies of one. */
  private middle(poster?: number) {
    const off = ({ now }: Sheet) => (now.z > -1.6 || now.alpha < 0.5 || now.fog > 0.5 ? 1e6 : 0) + Math.hypot(now.x, now.y) / Math.max(0.1, -now.z) + 0.05 * Math.abs(now.z)
    const among = poster === undefined ? this.sheets : this.sheets.filter(({ place }) => place.poster === poster)
    return among.reduce((best, sheet) => (off(sheet) < off(best) ? sheet : best))
  }

  private corners({ now, size }: Sheet) {
    const { qx, qy, qz, qw } = now
    const across = [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy + qw * qz), 2 * (qx * qz - qw * qy)]
    const up = [2 * (qx * qy - qw * qz), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qw * qx)]
    return [
      [-0.5, 0.5],
      [0.5, 0.5],
      [0.5, -0.5],
      [-0.5, -0.5],
    ].map(([u, v]) => {
      const [a, b] = [u * size.width, v * size.height]
      const z = Math.min(-0.1, now.z + a * across[2] + b * up[2])
      const scale = this.height / 2 / (EYE * -z)
      return { x: this.width / 2 + (now.x + a * across[0] + b * up[0]) * scale, y: this.height / 2 - (now.y + a * across[1] + b * up[1]) * scale }
    })
  }

  private sheetAt(x: number, y: number) {
    for (let at = this.order.length - 1; at >= 0; at--) {
      const sheet = this.order[at]
      if (sheet.now.z > -0.6 || sheet.now.alpha < 0.5 || sheet.now.fog > 0.85) continue
      const corners = this.corners(sheet)
      const sides = corners.map((corner, side) => {
        const next = corners[(side + 1) % 4]
        return (next.x - corner.x) * (y - corner.y) - (next.y - corner.y) * (x - corner.x) > 0
      })
      if (sides.every((side) => side === sides[0])) return sheet
    }
    return undefined
  }

  private paint(now: number) {
    const { gl, uniforms, colors, order, canvas } = this
    const aspect = this.width / this.height
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(colors.ground[0], colors.ground[1], colors.ground[2], 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform2f(uniforms.eye, 1 / (EYE * aspect), 1 / EYE)
    gl.uniform2f(uniforms.lag, this.lag.x, this.lag.y)
    gl.uniform3fv(uniforms.ground, colors.ground)
    gl.uniform3fv(uniforms.blank, colors.blank)
    gl.uniform3fv(uniforms.ink, colors.ink)
    gl.uniform1f(uniforms.time, this.still ? 0 : now - this.madeAt)
    const depth = (sheet: Sheet) => (sheet.front > 0 ? 1e6 : 0) - Math.hypot(sheet.now.x, sheet.now.y, sheet.now.z)
    order.sort((a, b) => depth(a) - depth(b))
    const quiet = 0.6 * thereAndBack(this.quiet, !!this.front)
    for (const sheet of order) {
      const { now: pose, size } = sheet
      // Behind the eye, out of the window, or all in the ground's colour.
      if (pose.z > 0.8 || pose.alpha < 0.01) continue
      const away = Math.max(0.3, -pose.z)
      const reach = (away + 1) * EYE + 1.2
      if (Math.abs(pose.x) > reach * aspect + 1.2 || Math.abs(pose.y) > reach + 0.6) continue
      const fog = sheet.front > 0 ? pose.fog : pose.fog + (1 - pose.fog) * quiet
      if (fog > 0.985) continue
      const picture = this.pictures.see(sheet.place.poster, ((size.height * this.height) / (2 * EYE * away)) * this.scale, now)
      POSTER.set([pose.x, pose.y, pose.z, 1, pose.qx, pose.qy, pose.qz, pose.qw, size.width, size.height, pose.bendX, pose.bendY])
      POSTER.set([pose.alpha, fog, picture.texture ? Math.min(1, (now - picture.since) / MOTION.canvas.lift) : picture.retryAt ? -1 : 0, 0.72], 12)
      gl.uniform4fv(uniforms.poster, POSTER)
      gl.bindTexture(gl.TEXTURE_2D, picture.texture ?? null)
      gl.drawElements(gl.TRIANGLES, ACROSS * ALONG * 6, gl.UNSIGNED_SHORT, 0)
    }
    this.pictures.update(now)
    if (!this.filled) {
      const missing = this.pictures.missing(now) > 0
      if (missing !== this.blank) this.onBlank?.((this.blank = missing))
      // Posters come into view one after the other while they fly in.
      this.filled = !missing && (this.still || now - this.changedAt > MOTION.canvas.shape + MOTION.canvas.spread)
    }
  }
}

/** The same curve to the front and back from it. */
const thereAndBack = (at: number, forward: boolean) => (forward ? MOTION.canvas.ease.at(at) : 1 - MOTION.canvas.ease.at(1 - at))

/** The pose on the way from one to another; the turn goes the short way round. */
function between(from: Pose, to: Pose, at: number, into: Pose) {
  const side = from.qx * to.qx + from.qy * to.qy + from.qz * to.qz + from.qw * to.qw < 0 ? -1 : 1
  const turn = [blend(from.qx, side * to.qx, at), blend(from.qy, side * to.qy, at), blend(from.qz, side * to.qz, at), blend(from.qw, side * to.qw, at)]
  const length = Math.hypot(...turn) || 1
  into.qx = turn[0] / length
  into.qy = turn[1] / length
  into.qz = turn[2] / length
  into.qw = turn[3] / length
  for (const key of ['x', 'y', 'z', 'bendX', 'bendY', 'fog', 'alpha'] as const) into[key] = blend(from[key], to[key], at)
}

function link(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) ?? 'The canvas did not start')
  return program
}

/** One sheet of paper, in small squares so that it can bend. */
function sheetOfPaper(gl: WebGL2RenderingContext, program: WebGLProgram) {
  const points: number[] = []
  const squares: number[] = []
  for (let y = 0; y <= ALONG; y++) for (let x = 0; x <= ACROSS; x++) points.push(x / ACROSS - 0.5, y / ALONG - 0.5)
  for (let y = 0; y < ALONG; y++)
    for (let x = 0; x < ACROSS; x++) {
      const at = y * (ACROSS + 1) + x
      squares.push(at, at + 1, at + ACROSS + 1, at + 1, at + ACROSS + 2, at + ACROSS + 1)
    }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(squares), gl.STATIC_DRAW)
  const at = gl.getAttribLocation(program, 'at')
  gl.enableVertexAttribArray(at)
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
}

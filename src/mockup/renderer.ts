import type { Lying, Scene } from './scenes'
import { DEVELOP, PRESS, TRACE, VERTEX } from './shader'

export const SIDES = ['front', 'back', 'a', 'b'] as const
export type SideId = (typeof SIDES)[number]

type Rgb = [number, number, number]

/** What the vinyl is pressed from, by the shader's number. */
export const PRESSINGS = ['black', 'solid', 'clear', 'burst', 'splatter', 'smoke'] as const
export type Pressing = (typeof PRESSINGS)[number]

/** Px across the picture of the vinyl. */
const VINYL = 1536
/** The most px traced in one call: a longer one could have the system take the graphics card away. */
const STRIP = 4e5
const GRAIN = 0.022

/** `#rrggbb` as light. */
export const linear = (hex: string): Rgb => [1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2) as Rgb

interface Program {
  program: WebGLProgram
  at: (name: string) => WebGLUniformLocation | null
}

/** From the world into the thing's own room, as GLSL reads a matrix: turned about z, and over about y. */
function into({ turn, over }: Lying): number[] {
  const a = (turn * Math.PI) / 180
  const [c, s, o] = [Math.cos(a), Math.sin(a), over ? -1 : 1]
  return [c * o, -s, 0, s * o, c, 0, 0, 0, o]
}

function makeProgram(gl: WebGL2RenderingContext, fragment: string): Program {
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'The shader does not link')
  const found = new Map<string, WebGLUniformLocation | null>()
  return {
    program,
    at: (name) => {
      if (!found.has(name)) found.set(name, gl.getUniformLocation(program, name))
      return found.get(name)!
    },
  }
}

function setPressing(gl: WebGL2RenderingContext, { program, at }: Program, size: number, pressing: Pressing, colors: readonly string[], swatch: boolean) {
  gl.viewport(0, 0, size, size)
  gl.useProgram(program)
  gl.uniform1i(at('uKind'), PRESSINGS.indexOf(pressing))
  gl.uniform1f(at('uSize'), size)
  gl.uniform1i(at('uSwatch'), swatch ? 1 : 0)
  colors.forEach((color, index) => gl.uniform3fv(at(`uC${index + 1}`), linear(color)))
  gl.drawArrays(gl.TRIANGLES, 0, 3)
}

const SWATCH = 160
let swatches: { gl: WebGL2RenderingContext; press: Program } | undefined

/** A small picture of a disc pressed like this, as a data URL; undefined where the browser cannot draw it. */
export function pressingSwatch(pressing: Pressing, colors: readonly [string, string, string]): string | undefined {
  try {
    if (!swatches || swatches.gl.isContextLost()) {
      const gl = Object.assign(document.createElement('canvas'), { width: SWATCH, height: SWATCH }).getContext('webgl2', { preserveDrawingBuffer: true })
      if (!gl) return undefined
      gl.bindVertexArray(gl.createVertexArray())
      swatches = { gl, press: makeProgram(gl, PRESS) }
    }
    setPressing(swatches.gl, swatches.press, SWATCH, pressing, colors, true)
    return (swatches.gl.canvas as HTMLCanvasElement).toDataURL()
  } catch {
    return undefined
  }
}

/** Traces one scene on a canvas: `step` adds a sample to every pixel, `show` puts the sum on the canvas. */
export class RecordRenderer {
  readonly canvas: HTMLCanvasElement
  private readonly gl: WebGL2RenderingContext
  private readonly trace: Program
  private readonly press: Program
  private readonly develop: Program
  private readonly target: WebGLFramebuffer
  private readonly images: Partial<Record<SideId | 'vinyl', WebGLTexture>> = {}
  private sums: WebGLTexture[] = []
  /** Samples a pixel so far. */
  count = 0

  /** Throws where the browser cannot draw it. */
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    if (!gl?.getExtension('EXT_color_buffer_float')) throw new Error('No WebGL 2 with float targets')
    this.gl = gl
    this.trace = this.program(TRACE)
    this.press = this.program(PRESS)
    this.develop = this.program(DEVELOP)
    this.target = gl.createFramebuffer()
    gl.bindVertexArray(gl.createVertexArray())
  }

  private program(fragment: string) {
    return makeProgram(this.gl, fragment)
  }

  get hasPrints() {
    return !!this.images.vinyl && SIDES.every((side) => this.images[side])
  }

  size(width: number, height: number) {
    const { gl, canvas } = this
    if (this.sums.length && canvas.width === width && canvas.height === height) return
    canvas.width = width
    canvas.height = height
    this.sums.forEach((sum) => gl.deleteTexture(sum))
    this.sums = [0, 1].map(() => {
      const sum = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, sum)
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      return sum
    })
    this.count = 0
  }

  /** The print on a side of the sleeve, or a label. */
  print(side: SideId, picture: HTMLCanvasElement) {
    const { gl, images } = this
    if (images[side]) gl.deleteTexture(images[side])
    const texture = (images[side] = gl.createTexture())
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, picture)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    this.count = 0
  }

  vinyl(pressing: Pressing, colors: readonly [string, string, string]) {
    const { gl, images, press } = this
    if (images.vinyl) gl.deleteTexture(images.vinyl)
    const texture = (images.vinyl = gl.createTexture())
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(VINYL)) + 1, gl.RGBA16F, VINYL, VINYL)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    setPressing(gl, press, VINYL, pressing, colors, false)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    this.count = 0
  }

  /** Starts the picture again, for a scene that has changed. */
  reset() {
    this.count = 0
  }

  /** One more sample for every pixel. */
  step({ sleeves, discs, camera, light, ground }: Scene, seed = 0) {
    const { gl, trace: { program, at }, canvas: { width, height }, images } = this
    gl.useProgram(program)
    const [from, to] = this.count % 2 ? [this.sums[1], this.sums[0]] : this.sums
    ;[[from, 'uPrev'], [images.front, 'uFront'], [images.back, 'uBack'], [images.a, 'uA'], [images.b, 'uB'], [images.vinyl, 'uVinyl']].forEach(([texture, name], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, texture as WebGLTexture)
      gl.uniform1i(at(name as string), unit)
    })
    gl.activeTexture(gl.TEXTURE0)
    const [el, az] = [camera.el, camera.az].map((angle) => (angle * Math.PI) / 180)
    const [x, y, z] = camera.at
    gl.uniform2f(at('uRes'), width, height)
    gl.uniform1i(at('uFrame'), this.count)
    gl.uniform1i(at('uSeed'), seed)
    gl.uniform3f(at('uEye'), x + camera.dist * Math.cos(el) * Math.sin(az), y - camera.dist * Math.cos(el) * Math.cos(az), z + camera.dist * Math.sin(el))
    gl.uniform3f(at('uAt'), x, y, z)
    // Straight from above nothing says where up is but the way it is turned.
    gl.uniform3fv(at('uUp'), camera.el > 89 ? [-Math.sin(az), Math.cos(az), 0] : [0, 0, 1])
    gl.uniform1f(at('uFov'), camera.fov)
    gl.uniform1f(at('uLens'), camera.lens ?? 0)
    gl.uniform1f(at('uFocus'), camera.dist)
    const things = [['S', sleeves], ['D', discs]] as const
    for (const [name, lying] of things) {
      gl.uniform1i(at(`uN${name}`), lying.length)
      gl.uniformMatrix3fv(at(`u${name}R`), false, lying.flatMap(into))
      gl.uniform3fv(at(`u${name}P`), lying.flatMap(({ pos }) => pos))
    }
    const [sunAz, sunEl] = [light.az, light.el].map((angle) => (angle * Math.PI) / 180)
    gl.uniform3fv(at('uGround'), ground)
    gl.uniform1f(at('uGroundRough'), 0.4)
    gl.uniform3f(at('uSun'), Math.cos(sunEl) * Math.sin(sunAz), Math.cos(sunEl) * Math.cos(sunAz), Math.sin(sunEl))
    gl.uniform3fv(at('uSunC'), light.sun)
    gl.uniform1f(at('uSunR'), light.size)
    gl.uniform3fv(at('uSky'), light.sky)
    gl.uniform3fv(at('uBoxC'), light.panel)
    gl.uniform4fv(at('uBox'), light.box)
    gl.uniform1i(at('uGobo'), light.cast)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0)
    gl.viewport(0, 0, width, height)
    const rows = Math.max(1, Math.floor(STRIP / width))
    gl.enable(gl.SCISSOR_TEST)
    for (let row = 0; row < height; row += rows) {
      gl.scissor(0, row, width, rows)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.flush()
    }
    gl.disable(gl.SCISSOR_TEST)
    this.count += 1
  }

  /** Waits until the graphics card has done what it was asked. */
  finish() {
    const { gl } = this
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4))
  }

  show() {
    const { gl, develop: { program, at }, canvas: { width, height } } = this
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    gl.useProgram(program)
    gl.bindTexture(gl.TEXTURE_2D, this.sums[this.count % 2])
    gl.uniform1i(at('uT'), 0)
    gl.uniform1f(at('uExp'), 1)
    gl.uniform1f(at('uGrain'), GRAIN)
    gl.uniform1i(at('uSeed'), 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /** Gives back what it holds on the graphics card, and the card itself once the canvas is off the page. */
  dispose() {
    const { gl, canvas } = this
    for (const texture of [...this.sums, ...Object.values(this.images)]) gl.deleteTexture(texture)
    for (const { program } of [this.trace, this.press, this.develop]) gl.deleteProgram(program)
    gl.deleteFramebuffer(this.target)
    window.setTimeout(() => {
      if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext()
    })
  }

  /** Whether the system took the graphics card away. */
  get lost() {
    return this.gl.isContextLost()
  }
}

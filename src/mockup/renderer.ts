import type { MockupKind } from './kind'
import { into, type Scene } from './scene'
import { DEVELOP, THINGS, traceOf, VERTEX } from './shader'

type Rgb = [number, number, number]

/** The most px traced in one call: a longer one could have the system take the graphics card away. */
const STRIP = 4e5
const GRAIN = 0.022

/** `#rrggbb` as light. */
export const linear = (hex: string): Rgb => [1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2) as Rgb

interface Program {
  program: WebGLProgram
  at: (name: string) => WebGLUniformLocation | null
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

interface Plate {
  /** Which of the values of its choice. */
  kind: number
  colors: readonly string[]
}

function drawPlate(gl: WebGL2RenderingContext, { program, at }: Program, size: number, { kind, colors }: Plate, swatch: boolean) {
  gl.viewport(0, 0, size, size)
  gl.useProgram(program)
  gl.uniform1i(at('uKind'), kind)
  gl.uniform1f(at('uSize'), size)
  gl.uniform1i(at('uSwatch'), swatch ? 1 : 0)
  colors.forEach((color, index) => gl.uniform3fv(at(`uC${index + 1}`), linear(color)))
  gl.drawArrays(gl.TRIANGLES, 0, 3)
}

const SWATCH = 160
let swatches: { kind: string; gl: WebGL2RenderingContext; plate: Program } | undefined

/** A small picture of a kind's plate in these colours, as a data URL; undefined where the browser cannot draw it. */
export function plateSwatch({ id, plate }: MockupKind, kind: number, colors: readonly [string, string, string]): string | undefined {
  if (!plate) return undefined
  try {
    if (!swatches || swatches.kind !== id || swatches.gl.isContextLost()) {
      const gl = Object.assign(document.createElement('canvas'), { width: SWATCH, height: SWATCH }).getContext('webgl2', { preserveDrawingBuffer: true })
      if (!gl) return undefined
      gl.bindVertexArray(gl.createVertexArray())
      swatches = { kind: id, gl, plate: makeProgram(gl, plate.glsl) }
    }
    drawPlate(swatches.gl, swatches.plate, SWATCH, { kind, colors }, true)
    return (swatches.gl.canvas as HTMLCanvasElement).toDataURL()
  } catch {
    return undefined
  }
}

/** Traces a scene of one kind of mockup on a canvas: `step` adds a sample to every pixel, `show` puts the sum on the canvas. */
export class MockupRenderer {
  readonly canvas: HTMLCanvasElement
  private readonly gl: WebGL2RenderingContext
  private readonly trace: Program
  private readonly plates?: Program
  private readonly kind: MockupKind
  private readonly develop: Program
  private readonly target: WebGLFramebuffer
  private readonly images: Map<string, WebGLTexture> = new Map()
  private plateTexture?: WebGLTexture
  private sums: WebGLTexture[] = []
  /** Samples a pixel so far. */
  count = 0

  /** Throws where the browser cannot draw it. */
  constructor(canvas: HTMLCanvasElement, kind: MockupKind) {
    this.canvas = canvas
    this.kind = kind
    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    if (!gl?.getExtension('EXT_color_buffer_float')) throw new Error('No WebGL 2 with float targets')
    this.gl = gl
    this.trace = makeProgram(gl, traceOf(kind))
    if (kind.plate) this.plates = makeProgram(gl, kind.plate.glsl)
    this.develop = makeProgram(gl, DEVELOP)
    this.target = gl.createFramebuffer()
    gl.bindVertexArray(gl.createVertexArray())
  }

  get hasPrints() {
    return (!this.plates || !!this.plateTexture) && this.kind.sides.every(({ id }) => this.images.has(id))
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

  /** What is printed on a side. */
  print(side: string, picture: HTMLCanvasElement) {
    const { gl, images } = this
    gl.deleteTexture(images.get(side) ?? null)
    const texture = gl.createTexture()
    images.set(side, texture)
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

  /** Its plate, for what was chosen; nothing for a kind without one. */
  plate(drawn: Plate) {
    const { gl, plates, kind } = this
    if (!plates || !kind.plate) return
    const { size } = kind.plate
    gl.deleteTexture(this.plateTexture ?? null)
    const texture = (this.plateTexture = gl.createTexture())
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(size)) + 1, gl.RGBA16F, size, size)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    drawPlate(gl, plates, size, drawn, false)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    this.count = 0
  }

  /** Starts the picture again, for a scene that has changed. */
  reset() {
    this.count = 0
  }

  /** One more sample for every pixel. */
  step({ things, numbers, camera, light, ground, wall, floor }: Scene, seed = 0) {
    const { gl, trace: { program, at }, canvas: { width, height }, images } = this
    gl.useProgram(program)
    const [from, to] = this.count % 2 ? [this.sums[1], this.sums[0]] : this.sums
    const read: [string, WebGLTexture | undefined][] = [['uPrev', from], ['uPlate', this.plateTexture], ...this.kind.sides.map(({ id }): [string, WebGLTexture | undefined] => [`s_${id}`, images.get(id)])]
    read.forEach(([name, texture], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, texture ?? null)
      gl.uniform1i(at(name), unit)
    })
    gl.activeTexture(gl.TEXTURE0)
    gl.uniform2f(at('uRes'), width, height)
    gl.uniform1i(at('uFrame'), this.count)
    gl.uniform1i(at('uSeed'), seed)
    gl.uniform3fv(at('uEye'), camera.at.map((part, axis) => part + camera.toEye[axis] * camera.dist))
    gl.uniform3fv(at('uAt'), camera.at)
    gl.uniform3fv(at('uUp'), camera.up)
    gl.uniform1f(at('uFov'), camera.fov)
    gl.uniform1f(at('uLens'), camera.lens)
    gl.uniform1f(at('uFocus'), camera.dist)
    if (things.length > THINGS) throw new Error(`A scene has room for ${THINGS} things`)
    gl.uniform1i(at('uN'), things.length)
    gl.uniformMatrix3fv(at('uR'), true, things.flatMap(into))
    gl.uniform3fv(at('uP'), things.flatMap(({ pos }) => pos))
    gl.uniform4fv(at('uK'), things.flatMap(({ shape, numbers: own = [] }) => [shape, own[0] ?? 0, own[1] ?? 0, own[2] ?? 0]))
    gl.uniform4fv(at('uD'), numbers)
    gl.uniform1i(at('uWall'), wall)
    gl.uniform1f(at('uFloor'), floor ?? 0)
    const [sunAz, sunEl] = [light.az, light.el].map((angle) => (angle * Math.PI) / 180)
    gl.uniform3fv(at('uGround'), ground)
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
    for (const texture of [...this.sums, ...this.images.values()]) gl.deleteTexture(texture)
    gl.deleteTexture(this.plateTexture ?? null)
    for (const { program } of [this.trace, this.develop]) gl.deleteProgram(program)
    if (this.plates) gl.deleteProgram(this.plates.program)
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

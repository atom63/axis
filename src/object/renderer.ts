import type { Look as Metal } from '../tools/object-3d/draw'
import { LIGHTS, type Stuff } from '../tools/object-3d/finishes'
import { isThing, type SolidKind } from '../tools/object-3d/kinds'
import type { ObjectLook } from './look'
import { DEVELOP, METALS, THINGS, VERTEX } from './shader'
import type { Volume } from './volume'

type V3 = [number, number, number]

/** How far off the eye is, as in the editor's tool: an object is about 2 across. */
const CAMERA = 6
/** The most px traced in one call: a longer one could have the system take the graphics card away. */
const STRIP = 1.5e5
/** Px along a side of the tiles a picture is traced in: the sums of a large one would not fit on a phone's card. */
const TILE = 1024
/** How far light is followed: far enough for a clear object, and less while it moves. */
const DEEP = 14
const SHALLOW = 7

/** The shader's numbers for the materials. */
const STUFF: Record<Stuff, number> = { gloss: 0, rubber: 1, glaze: 2, resin: 3, metal: 4, satin: 5, cord: 6, terrazzo: 7, stripe: 8, oil: 9 }
/** Its numbers for a metal and for the studio round it. */
const METAL: Record<Metal, [metal: number, room: number]> = { chrome: [0, 0], soft: [0, 1], acid: [0, 2], black: [1, 0], gold: [2, 0], oil: [3, 0], colour: [4, 0] }

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as V3
const linear = (hex: string) => channels(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as V3
const unit = (v: V3) => v.map((part) => part / Math.hypot(...v)) as V3
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const radians = (degrees: number) => (degrees * Math.PI) / 180

/** From the object to the viewer, in rows: turned, then tilted, then leant. */
function standing({ turn, tilt, lean }: ObjectLook): [V3, V3, V3] {
  const [a, b, c] = [turn, tilt, lean].map(radians)
  const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)]
  const x: V3 = [ca, 0, sa]
  const y: V3 = [sb * sa, cb, -sb * ca]
  return [x.map((v, k) => cc * v - sc * y[k]) as V3, x.map((v, k) => sc * v + cc * y[k]) as V3, [-cb * sa, sb, cb * ca]]
}

/** A turn of the page's loop that is not held back in a tab out of sight, where a timer waits a second and a large picture would take an hour. */
function soon(then: (value: unknown) => void) {
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = (event) => {
    port1.close()
    then(event)
  }
  port2.postMessage(0)
}

/** What a picture shows of the plane through the object's middle: where its own middle is, and half its size. */
type Crop = [x: number, y: number, halfWide: number, halfTall: number]

interface Program {
  program: WebGLProgram
  at: (name: string) => WebGLUniformLocation | null
}

/** A picture as it grows: the sums of its samples. */
interface Sheet {
  width: number
  height: number
  sums: WebGLTexture[]
  count: number
}

/** Where a sheet lies in a whole picture. */
interface Part {
  all: [number, number]
  place: [number, number]
  crop: Crop
}

export interface Shown {
  kind: SolidKind
  look: ObjectLook
}

/** Samples a pixel in a picture: as many as the time allows between the two. */
const PICTURE = { things: { most: 200, least: 48 }, metals: { most: 48, least: 16 }, seconds: 45 }

/** Traces one object on a clear ground: `step` adds a sample to every pixel, `show` puts the sum on the canvas. */
export class ObjectRenderer {
  readonly canvas: HTMLCanvasElement
  private readonly gl: WebGL2RenderingContext
  private readonly made = new Map<string, Program>()
  private readonly target: WebGLFramebuffer
  private sheet?: Sheet
  private grid?: WebGLTexture
  private volume?: Volume

  /** Throws where the browser cannot draw it. */
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    if (!gl?.getExtension('EXT_color_buffer_float')) throw new Error('No WebGL 2 with float targets')
    this.gl = gl
    this.target = gl.createFramebuffer()
    gl.bindVertexArray(gl.createVertexArray())
    this.program(DEVELOP)
  }

  /** Each is made when it is first needed: the one for things takes a while. */
  private program(fragment: string): Program {
    const ready = this.made.get(fragment)
    if (ready) return ready
    const { gl } = this
    const program = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) || 'The shader does not link')
    const found = new Map<string, WebGLUniformLocation | null>()
    const mine: Program = {
      program,
      at: (name) => {
        if (!found.has(name)) found.set(name, gl.getUniformLocation(program, name))
        return found.get(name)!
      },
    }
    this.made.set(fragment, mine)
    return mine
  }

  private newSheet(width: number, height: number): Sheet {
    const { gl } = this
    const sums = [0, 1].map(() => {
      const sum = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, sum)
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      return sum
    })
    return { width, height, sums, count: 0 }
  }

  private drop(sheet: Sheet | undefined) {
    sheet?.sums.forEach((sum) => this.gl.deleteTexture(sum))
  }

  /** Samples a pixel on the canvas so far. */
  get count() {
    return this.sheet?.count ?? 0
  }

  size(width: number, height: number) {
    const { canvas, sheet } = this
    if (sheet?.width === width && sheet.height === height) return
    canvas.width = width
    canvas.height = height
    this.drop(sheet)
    this.sheet = this.newSheet(width, height)
  }

  load(volume: Volume) {
    if (this.volume === volume) return
    const { gl } = this
    if (this.grid) gl.deleteTexture(this.grid)
    this.volume = volume
    this.grid = gl.createTexture()
    const one = volume.parts === 1 && volume.data.length === volume.dim[0] * volume.dim[1] * volume.dim[2]
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_3D, this.grid)
    gl.texStorage3D(gl.TEXTURE_3D, 1, one ? gl.R16F : gl.RGBA16F, ...volume.dim)
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, ...volume.dim, one ? gl.RED : gl.RGBA, gl.FLOAT, volume.data)
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, side, gl.CLAMP_TO_EDGE)
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, filter, gl.LINEAR)
    this.reset()
  }

  /** Starts the picture on the canvas again, for an object that has changed. */
  reset() {
    if (this.sheet) this.sheet.count = 0
  }

  private add(sheet: Sheet, { kind, look }: Shown, { all, place, crop }: Part, deep = DEEP) {
    const { gl, volume, grid } = this
    if (!volume || !grid) return
    const things = isThing(kind)
    const { program, at } = this.program(things ? THINGS : METALS)
    gl.useProgram(program)
    const [from, to] = sheet.count % 2 ? [sheet.sums[1], sheet.sums[0]] : sheet.sums
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_3D, grid)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, from)
    gl.uniform1i(at('uPrev'), 0)
    gl.uniform1i(at('uField'), 1)
    gl.uniform3fv(at('uFrom'), volume.from)
    gl.uniform3fv(at('uDim'), volume.dim)
    gl.uniform1f(at('uCell'), volume.cell)
    gl.uniform4fv(at('uAbsent'), things ? [0, 0, 0, 0] : [0, 9, 9, 9])
    gl.uniform2fv(at('uAll'), all)
    gl.uniform2fv(at('uPlace'), place)
    gl.uniform4fv(at('uCrop'), crop)
    gl.uniform1i(at('uFrame'), sheet.count)
    gl.uniform1f(at('uFar'), CAMERA)
    const rows = standing(look)
    gl.uniformMatrix3fv(at('uRot'), true, rows.flat())
    if (things) this.dress(at, look, rows, deep)
    else {
      const [metal, room] = METAL[look.metal]
      gl.uniform1f(at('uBand'), volume.band)
      gl.uniform1f(at('uKeen'), volume.keen)
      gl.uniform1f(at('uSpin'), radians(look.lamp))
      gl.uniform1i(at('uMetal'), metal)
      gl.uniform1i(at('uRoom'), room)
      gl.uniform3fv(at('uTint'), channels(look.tint))
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0)
    gl.viewport(0, 0, sheet.width, sheet.height)
    const tall = Math.max(1, Math.floor(STRIP / sheet.width))
    gl.enable(gl.SCISSOR_TEST)
    for (let row = 0; row < sheet.height; row += tall) {
      gl.scissor(0, row, sheet.width, tall)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.flush()
    }
    gl.disable(gl.SCISSOR_TEST)
    sheet.count += 1
  }

  /** The materials, the colours and the lamps of a thing. */
  private dress(at: Program['at'], { stuffs, five, light, lamp }: ObjectLook, rows: [V3, V3, V3], deep: number) {
    const { gl } = this
    const colours = five.map(linear)
    gl.uniform1i(at('uDeep'), deep)
    gl.uniform1iv(at('uKind'), stuffs.map((stuff) => STUFF[stuff]))
    gl.uniform3fv(at('uCol'), [0, 1, 2, 3].flatMap((part) => colours[part]))
    gl.uniform3fv(at('uMate'), [1, 2, 3, 4].flatMap((part) => colours[part]))
    gl.uniform3fv(at('uThird'), colours[2])
    const { top, low, fill, lamps } = LIGHTS[light]
    const above = linear(top).map((v) => v * fill)
    gl.uniform3fv(at('uTop'), above)
    gl.uniform3fv(at('uLow'), linear(low).map((v) => v * fill))
    gl.uniform3fv(at('uBack'), above.map((v) => v * (0.75 / fill)))
    // The lamps hang round the viewer's picture; the light is worked out where the object stands.
    const own = (v: V3) => [0, 1, 2].map((k) => rows[0][k] * v[0] + rows[1][k] * v[1] + rows[2][k] * v[2]) as V3
    const [cos, sin] = [Math.cos(radians(lamp)), Math.sin(radians(lamp))]
    const hung = lamps.map(({ at: [x, y, z] }) => {
      const to = unit([x * cos + z * sin, y, z * cos - x * sin])
      const side = unit(cross([0, 1, 0.001], to))
      return [to, side, cross(to, side)].map(own)
    })
    gl.uniform1i(at('uLamps'), lamps.length)
    for (const [k, name] of ['uLD', 'uLR', 'uLU'].entries()) gl.uniform3fv(at(name), hung.flatMap((axes) => axes[k]))
    gl.uniform3fv(at('uLC'), lamps.flatMap(({ colour, power }) => linear(colour).map((v) => v * power)))
    gl.uniform2fv(at('uLS'), lamps.flatMap(({ w, h }) => [w, h]))
    gl.uniform3fv(at('uUp'), own([0, 1, 0]))
    gl.uniform3fv(at('uFront'), rows[2])
  }

  /** Half of what the canvas shows along its shorter side: the whole object, however it is turned. */
  private half() {
    const { reach } = this.volume!
    return (reach * CAMERA * 1.04) / Math.sqrt(CAMERA ** 2 - reach ** 2)
  }

  /** One more sample for every pixel on the canvas; `moving` while a hand turns it. */
  step(shown: Shown, moving = false) {
    const { sheet } = this
    if (!sheet || !this.volume) return
    const { width, height } = sheet
    const per = this.half() / Math.min(width, height)
    this.add(sheet, shown, { all: [width, height], place: [0, 0], crop: [0, 0, width * per, height * per] }, moving ? SHALLOW : DEEP)
  }

  private develop({ sums, count, width, height }: Sheet, kind: SolidKind, straight: boolean) {
    const { gl } = this
    const { program, at } = this.program(DEVELOP)
    gl.viewport(0, 0, width, height)
    gl.useProgram(program)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, sums[count % 2])
    gl.uniform1i(at('uT'), 0)
    gl.uniform1f(at('uCount'), Math.max(1, count))
    gl.uniform1i(at('uStraight'), straight ? 1 : 0)
    gl.uniform1i(at('uPlain'), isThing(kind) ? 0 : 1)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  show(kind: SolidKind) {
    if (!this.sheet) return
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null)
    this.develop(this.sheet, kind, false)
  }

  /** Waits until the graphics card has done what it was asked, and leaves the page free meanwhile. */
  async finish() {
    const { gl } = this
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (!done) return
    gl.flush()
    while (!gl.isContextLost() && gl.clientWaitSync(done, 0, 0) === gl.TIMEOUT_EXPIRED) await new Promise((next) => (document.hidden ? soon(next) : setTimeout(next, 1)))
    gl.deleteSync(done)
  }

  /** A sheet as straight RGBA, its lowest row first. */
  private read(sheet: Sheet, kind: SolidKind) {
    const { gl } = this
    const { width, height } = sheet
    const texture = gl.createTexture()
    const frame = gl.createFramebuffer()
    const bytes = new Uint8Array(width * height * 4)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height)
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    this.develop(sheet, kind, true)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
    gl.deleteFramebuffer(frame)
    gl.deleteTexture(texture)
    return bytes
  }

  /** Where the object is, so that no pixel of a picture is spent on the empty part round it. */
  private found(shown: Shown): Crop {
    const SIDE = 384
    const half = this.half()
    const sheet = this.newSheet(SIDE, SIDE)
    for (let pass = 0; pass < 2; pass += 1) this.add(sheet, shown, { all: [SIDE, SIDE], place: [0, 0], crop: [0, 0, half, half] }, 1)
    const bytes = this.read(sheet, shown.kind)
    this.drop(sheet)
    let [left, low, right, high] = [SIDE, SIDE, -1, -1]
    for (let y = 0, i = 3; y < SIDE; y += 1) for (let x = 0; x < SIDE; x += 1, i += 4) if (bytes[i]) {
      left = Math.min(left, x)
      right = Math.max(right, x)
      low = Math.min(low, y)
      high = Math.max(high, y)
    }
    if (right < 0) return [0, 0, half, half]
    // A hair of room, for a point too fine to be seen at this size.
    const at = (px: number) => (px / SIDE) * 2 * half - half
    const [x0, x1, y0, y1] = [at(left - 1.5), at(right + 2.5), at(low - 1.5), at(high + 2.5)]
    return [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2]
  }

  /** The object cut out at its own edges on a clear ground, `long` px along its longer side. Rejects when `signal` stops it. */
  async picture(shown: Shown, long: number, onProgress: (share: number) => void, signal: AbortSignal): Promise<ImageData> {
    const check = () => {
      signal.throwIfAborted()
      if (this.lost) throw new Error('The browser took the graphics card away; try again.')
    }
    const crop = this.found(shown)
    const [, , wide, tall] = crop
    const scale = long / Math.max(wide, tall)
    const all: [number, number] = [Math.max(1, Math.round(wide * scale)), Math.max(1, Math.round(tall * scale))]
    const out = new ImageData(...all)

    // How long a sample takes, measured in the middle, where there is most to trace.
    const SMALL = 256
    const trial = this.newSheet(Math.min(SMALL, all[0]), Math.min(SMALL, all[1]))
    const middle: Part = { all, place: [Math.floor((all[0] - trial.width) / 2), Math.floor((all[1] - trial.height) / 2)], crop }
    this.add(trial, shown, middle)
    await this.finish()
    const began = performance.now()
    for (let pass = 0; pass < 3; pass += 1) this.add(trial, shown, middle)
    await this.finish()
    const each = ((performance.now() - began) / 3000) * ((all[0] * all[1]) / (trial.width * trial.height))
    this.drop(trial)
    const { most, least } = PICTURE[isThing(shown.kind) ? 'things' : 'metals']
    const samples = Math.round(Math.min(most, Math.max(least, PICTURE.seconds / Math.max(each, 1e-4))))

    const total = Math.ceil(all[0] / TILE) * Math.ceil(all[1] / TILE) * samples
    let done = 0
    for (let y = 0; y < all[1]; y += TILE) for (let x = 0; x < all[0]; x += TILE) {
      const tile = this.newSheet(Math.min(TILE, all[0] - x), Math.min(TILE, all[1] - y))
      try {
        for (let sample = 0; sample < samples; sample += 1) {
          check()
          this.add(tile, shown, { all, place: [x, y], crop })
          await this.finish()
          done += 1
          onProgress(done / total)
        }
        check()
        const bytes = this.read(tile, shown.kind)
        for (let row = 0; row < tile.height; row += 1) out.data.set(bytes.subarray(row * tile.width * 4, (row + 1) * tile.width * 4), ((all[1] - 1 - y - row) * all[0] + x) * 4)
      } finally {
        this.drop(tile)
      }
    }
    return out
  }

  /** Whether the system took the graphics card away. */
  get lost() {
    return this.gl.isContextLost()
  }

  /** Gives back the card once the canvas is off the page. */
  dispose() {
    const { gl, canvas } = this
    this.drop(this.sheet)
    this.sheet = undefined
    if (this.grid) gl.deleteTexture(this.grid)
    window.setTimeout(() => {
      if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext()
    })
  }
}

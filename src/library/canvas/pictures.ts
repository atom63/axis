/*
 * The posters' pictures as textures. Each has one at a time, as large as it is seen: the closest come first, a larger
 * one takes the place of a smaller, and what has not been seen for longest makes room.
 */

export interface PictureFiles {
  /** The picture, and the small one for a tile. */
  picture: string
  tile: string
  width: number
  height: number
}

/** Heights of the sizes, in pixels; the last comes from the picture itself, the others from its tile. */
const SIZES = [200, 600, 1350]
const AT_ONCE = 10
/** A picture that did not load is asked for again after this long, in seconds. */
const RETRY = 8

interface Picture {
  texture?: WebGLTexture
  /** Which of `SIZES` it has, -1 for none yet. */
  size: number
  bytes: number
  wanted: number
  /** How large it is on the screen, for what comes first. */
  seen: number
  seenAt: number
  busy: boolean
  retryAt: number
  /** When it was first there, for how it comes in. */
  since: number
}

export class Pictures {
  private readonly pictures: Picture[]
  private readonly tiles = new Map<number, Blob>()
  private readonly aborter = new AbortController()
  private readonly anisotropy: EXT_texture_filter_anisotropic | null
  private bytes = 0
  private busy = 0

  private readonly gl: WebGL2RenderingContext
  private readonly files: readonly PictureFiles[]
  private readonly budget: number

  /** `budget` is how many bytes the textures may take. */
  constructor(gl: WebGL2RenderingContext, files: readonly PictureFiles[], budget: number) {
    this.gl = gl
    this.files = files
    this.budget = budget
    this.anisotropy = gl.getExtension('EXT_texture_filter_anisotropic')
    this.pictures = files.map(() => ({ size: -1, bytes: 0, wanted: 0, seen: 0, seenAt: -1, busy: false, retryAt: 0, since: 0 }))
  }

  /** The poster's texture, when it has one, and when it came; `height` is how many pixels high it is on the screen now. */
  see(poster: number, height: number, now: number): Picture {
    const picture = this.pictures[poster]
    if (picture.seenAt !== now) picture.seen = 0
    picture.seenAt = now
    picture.seen = Math.max(picture.seen, height)
    return picture
  }

  /** After a frame: loads what is missing, and makes room. */
  update(now: number) {
    const shown: number[] = []
    this.pictures.forEach((picture, poster) => {
      if (picture.seenAt !== now) return
      // Up to a little larger than the texture is not seen.
      const wanted = SIZES.findIndex((height) => height * 1.2 >= picture.seen)
      picture.wanted = wanted < 0 ? SIZES.length - 1 : wanted
      const tooLarge = picture.wanted < picture.size && this.bytes > this.budget
      if (!picture.busy && now > picture.retryAt && (picture.wanted > picture.size || tooLarge)) shown.push(poster)
    })
    const first = (poster: number) => this.pictures[poster].seen + (this.pictures[poster].texture ? 0 : 1e5)
    shown.sort((a, b) => first(b) - first(a))
    for (const poster of shown) {
      if (this.busy >= AT_ONCE) break
      void this.load(poster, this.pictures[poster].wanted, now)
    }
    if (this.bytes <= this.budget) return
    const old = this.pictures.filter(({ texture, seenAt }) => texture && seenAt < now).sort((a, b) => a.seenAt - b.seenAt)
    for (const picture of old) {
      if (this.bytes <= this.budget) break
      this.drop(picture)
    }
  }

  /** How many posters have a picture. */
  get ready() {
    return this.pictures.filter(({ texture }) => texture).length
  }

  /** How many posters in view have none yet; one that failed is not waited for. */
  missing(now: number) {
    return this.pictures.filter(({ texture, seenAt, retryAt }) => seenAt === now && !texture && !retryAt).length
  }

  dispose() {
    this.aborter.abort()
    this.pictures.forEach((picture) => this.drop(picture))
  }

  private drop(picture: Picture) {
    if (picture.texture) this.gl.deleteTexture(picture.texture)
    this.bytes -= picture.bytes
    picture.texture = undefined
    picture.bytes = 0
    picture.size = -1
  }

  private async load(poster: number, size: number, now: number) {
    const picture = this.pictures[poster]
    picture.busy = true
    this.busy++
    try {
      const bitmap = await this.decode(poster, size)
      if (!this.aborter.signal.aborted) {
        this.drop(picture)
        this.upload(picture, bitmap)
        picture.size = size
        if (!picture.since) picture.since = performance.now() / 1000
      }
      bitmap.close()
    } catch {
      // The poster stays a blank sheet until the next try.
      picture.retryAt = now + RETRY
    } finally {
      picture.busy = false
      this.busy--
    }
  }

  private async decode(poster: number, size: number) {
    const { picture, tile, width, height } = this.files[poster]
    const full = size === SIZES.length - 1
    let blob = full ? undefined : this.tiles.get(poster)
    if (!blob) {
      const response = await fetch(full ? picture : tile, { signal: this.aborter.signal })
      if (!response.ok) throw new Error(`${response.status}`)
      blob = await response.blob()
      if (!full) this.tiles.set(poster, blob)
    }
    const resizeHeight = SIZES[size]
    return createImageBitmap(blob, { premultiplyAlpha: 'none', resizeHeight, resizeWidth: Math.round((resizeHeight * width) / height), resizeQuality: 'medium' })
  }

  private upload(picture: Picture, bitmap: ImageBitmap) {
    const { gl, anisotropy } = this
    picture.texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, picture.texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, 4)
    picture.bytes = bitmap.width * bitmap.height * 4 * (4 / 3)
    this.bytes += picture.bytes
  }
}

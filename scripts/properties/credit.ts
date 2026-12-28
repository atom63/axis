import { ArrayBufferTarget, Muxer } from 'mp4-muxer'
import { ArrayBufferTarget as WebmTarget, Muxer as WebmMuxer } from 'webm-muxer'
import { CREDIT, creditMp4, creditPng, creditSvg, creditWebm, creditWebp, SITE } from '../../src/credit/credit'
import { withMark } from '../../src/credit/mark'
import { assert, fc, holds, type Property } from './harness'

const text = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1')
const same = (a: Uint8Array, b: Uint8Array) => Buffer.from(a).equals(Buffer.from(b))
const sizes = fc.array(fc.integer({ min: 40, max: 3000 }), { minLength: 1, maxLength: 60 })
/** A frame no other frame looks like: its number in every fourth byte. */
const frameOf = (size: number, index: number) => Uint8Array.from({ length: size }, (_, at) => (at % 4 ? (at * 7 + index) & 255 : index))

/** The places in the file its `stco` table names. */
function chunkPlaces(file: Uint8Array) {
  const data = Buffer.from(file)
  const at = data.indexOf('stco') + 4
  return Array.from({ length: data.readUInt32BE(at + 4) }, (_, entry) => data.readUInt32BE(at + 8 + entry * 4))
}

export const properties: Property[] = [
  {
    name: 'credit: an MP4 still finds every frame after the credit went in before them',
    fix: '(companion) the credit in the metadata of exports',
    check: () =>
      holds(sizes, 40, (frames) => {
        const target = new ArrayBufferTarget()
        const muxer = new Muxer({ target, video: { codec: 'avc', width: 64, height: 64, frameRate: 30 }, fastStart: 'in-memory' })
        frames.forEach((size, index) => muxer.addVideoChunkRaw(frameOf(size, index), index % 30 ? 'delta' : 'key', index * 33_333, 33_333, index ? undefined : { decoderConfig: { codec: 'avc1.640028', codedWidth: 64, codedHeight: 64, description: new Uint8Array(8) } }))
        muxer.finalize()
        const before = new Uint8Array(target.buffer)
        const after = creditMp4(before)
        const [old, now] = [chunkPlaces(before), chunkPlaces(after)]
        const by = after.length - before.length
        assert(by > 0 && Buffer.from(after).includes(CREDIT), 'the credit is not in the file')
        assert(old.length === now.length && old.every((place, index) => now[index] === place + by), 'a table names another place')
        assert(old.every((place, index) => same(before.subarray(place, place + 40), after.subarray(now[index], now[index] + 40))), 'a frame is not where the table says')
      }),
  },
  {
    name: 'credit: a WebM keeps its length and every byte but the name of its program',
    fix: '(companion) the credit in the metadata of exports',
    check: () =>
      holds(sizes, 40, (frames) => {
        const target = new WebmTarget()
        const muxer = new WebmMuxer({ target, video: { codec: 'V_VP9', width: 64, height: 64, frameRate: 30 } })
        frames.forEach((size, index) => muxer.addVideoChunkRaw(frameOf(size, index), index % 30 ? 'delta' : 'key', index * 33_333))
        muxer.finalize()
        const before = new Uint8Array(target.buffer)
        const after = creditWebm(before)
        assert(text(after).includes(SITE), 'the credit is not in the file')
        const changed = [...before.keys()].filter((at) => before[at] !== after[at])
        assert(before.length === after.length && changed.at(-1)! - changed[0] < 38, 'more than the name changed')
      }),
  },
  {
    name: 'credit: PNG and WebP files keep their picture data as it was',
    fix: '(companion) the credit in the metadata of exports',
    check: () =>
      holds(fc.tuple(fc.uint8Array({ minLength: 1, maxLength: 400 }), fc.integer({ min: 1, max: 5000 }), fc.integer({ min: 1, max: 5000 })), 100, ([data, width, height]) => {
        const head = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
        const png = Buffer.concat([head, Buffer.alloc(17, 3), data])
        const credited = creditPng(png)
        assert(same(credited.subarray(0, 33), png.subarray(0, 33)) && same(credited.subarray(-data.length), data), 'the PNG lost something')
        assert(Buffer.from(credited).includes(CREDIT), 'the credit is not in the PNG')

        const even = data.length % 2 ? data.subarray(1) : data
        const size = Buffer.alloc(4)
        const chunk = (name: string, body: Uint8Array) => {
          size.writeUInt32LE(body.length)
          return Buffer.concat([Buffer.from(name), size, body])
        }
        const body = chunk('VP8 ', even)
        const webp = Buffer.concat([chunk('RIFF', Buffer.concat([Buffer.from('WEBP'), body]))])
        const out = Buffer.from(creditWebp(webp, width, height))
        assert(out.readUInt32LE(4) === out.length - 8 && out.includes(body) && out.includes(SITE), 'the WebP lost something')
        assert(out.readUIntLE(24, 3) === width - 1 && out.readUIntLE(27, 3) === height - 1 && out[20] === 4, 'the WebP says another size')
      }),
  },
  {
    name: 'credit: a drawing gets one credit, first in its outer element, and the mark stays inside the picture',
    fix: '(companion) the credit in the metadata of exports',
    check: () =>
      holds(fc.tuple(fc.integer({ min: 400, max: 4000 }), fc.integer({ min: 400, max: 4000 }), fc.constantFrom('', ' aria-label="a > b"')), 100, ([width, height, attribute]) => {
        const body = '<svg x="1"><path d="M0 0"/></svg>'
        const svg = `<svg width="${width}" height="${height}"${attribute}>${body}</svg>\n`
        const once = creditSvg(svg)
        assert(once === svg.replace(body, `<metadata>${CREDIT}</metadata>${body}`) && creditSvg(once) === once, 'the credit stands in the wrong place or twice')
        const [, x, y, scale] = withMark(svg, width, height).match(/translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)"><rect width="[\d.]+" height="44"/)!.map(Number)
        const margin = 96 * (Math.min(width, height) / 1600)
        assert(x > 0 && y + 44 * scale < height && height - y <= margin, 'the mark leaves the margin')
      }),
  },
]

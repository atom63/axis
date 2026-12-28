/*
 * The credit every exported file carries in its metadata. It says which program made the file, never who made or owns the
 * picture: that is the person who exported it. The pixels and the drawing stay as they were.
 */

export const SITE = 'https://tools.atom63.io'
const PROGRAM = `ATOM63 Tools (${SITE})`
export const CREDIT = `Made with ATOM63 Tools · ${SITE}`

const XMP = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:CreatorTool="${PROGRAM}"/></rdf:RDF></x:xmpmeta>`

type Bytes = Uint8Array<ArrayBuffer>

const utf8 = (text: string) => new TextEncoder().encode(text)
/** One byte a letter, for the names of chunks and boxes; `©` is a single byte there. */
const ascii = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0))
const nameAt = (bytes: Uint8Array, at: number) => String.fromCharCode(...bytes.subarray(at, at + 4))
const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

function join(...parts: Uint8Array[]): Bytes {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) {
    all.set(part, at)
    at += part.length
  }
  return all
}

function uint32(value: number, littleEndian = false) {
  const bytes = new Uint8Array(4)
  view(bytes).setUint32(0, value, littleEndian)
  return bytes
}

export function creditSvg(svg: string): string {
  if (svg.includes(CREDIT)) return svg
  return svg.replace(/<svg\b(?:"[^"]*"|'[^']*'|[^>"'])*>/, (tag) => `${tag}<metadata>${CREDIT}</metadata>`)
}

function crc32(bytes: Uint8Array) {
  let crc = ~0
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return ~crc >>> 0
}

function pngChunk(name: string, data: Uint8Array) {
  const body = join(ascii(name), data)
  return join(uint32(data.length), body, uint32(crc32(body)))
}

/** The signature and the header chunk, which is always the first and 13 bytes long. */
const PNG_HEAD = 8 + 25

function creditPng(bytes: Uint8Array): Bytes {
  const text = (key: string, value: string) => pngChunk('iTXt', join(ascii(`${key}\0\0\0\0\0`), utf8(value)))
  return join(bytes.subarray(0, PNG_HEAD), text('Software', PROGRAM), text('Comment', CREDIT), text('XML:com.adobe.xmp', XMP), bytes.subarray(PNG_HEAD))
}

function mp4Box(name: string, ...parts: Uint8Array[]) {
  const body = join(...parts)
  return join(uint32(body.length + 8), ascii(name), body)
}

/** The boxes between two places: where each starts and how long it is. */
function* mp4Boxes(bytes: Uint8Array, from: number, to: number) {
  for (let at = from; at + 8 <= to; ) {
    const short = view(bytes).getUint32(at)
    const size = short === 1 ? Number(view(bytes).getBigUint64(at + 8)) : short || to - at
    if (size < 8) return
    yield { name: nameAt(bytes, at + 4), at, size }
    at += size
  }
}

const HOLDERS = new Set(['trak', 'mdia', 'minf', 'stbl'])

/** Moves the places in the file that the tables of a `moov` name by `by` bytes. */
function moveChunks(moov: Uint8Array, from: number, to: number, by: number) {
  const data = view(moov)
  for (const { name, at, size } of mp4Boxes(moov, from, to)) {
    if (HOLDERS.has(name)) moveChunks(moov, at + 8, at + size, by)
    const count = name === 'stco' || name === 'co64' ? data.getUint32(at + 12) : 0
    for (let entry = 0; entry < count; entry += 1) {
      if (name === 'stco') data.setUint32(at + 16 + entry * 4, data.getUint32(at + 16 + entry * 4) + by)
      else data.setBigUint64(at + 16 + entry * 8, data.getBigUint64(at + 16 + entry * 8) + BigInt(by))
    }
  }
}

function creditMp4(bytes: Uint8Array): Bytes {
  const moov = [...mp4Boxes(bytes, 0, bytes.length)].find(({ name }) => name === 'moov')
  if (!moov) return join(bytes)
  const said = (name: string, value: string) => mp4Box(name, mp4Box('data', uint32(1), uint32(0), utf8(value)))
  const handler = mp4Box('hdlr', uint32(0), uint32(0), ascii('mdirappl'), new Uint8Array(9))
  const udta = mp4Box('udta', mp4Box('meta', uint32(0), handler, mp4Box('ilst', said('©too', PROGRAM), said('©cmt', CREDIT))))
  const end = moov.at + moov.size
  const head = bytes.slice(moov.at, end)
  view(head).setUint32(0, moov.size + udta.length)
  // The frames lie behind the tables, so they move along.
  moveChunks(head, 8, head.length, udta.length)
  return join(bytes.subarray(0, moov.at), head, udta, bytes.subarray(end))
}

/** WebM names the program that wrote it in a field of its own; the name goes into the room the muxer's took. */
function creditWebm(bytes: Uint8Array): Bytes {
  const own = join(bytes)
  // The field is in the head of the file, its size in one byte.
  const at = own.findIndex((byte, index) => index < 4096 && byte === 0x57 && own[index + 1] === 0x41 && own[index + 2] > 0x80)
  const room = at < 0 ? 0 : own[at + 2] - 0x80
  const name = utf8(PROGRAM).length <= room ? utf8(PROGRAM) : utf8(SITE)
  if (name.length <= room) own.fill(0, at + 3, at + 3 + room).set(name, at + 3)
  return own
}

function creditWebp(bytes: Uint8Array, width: number, height: number): Bytes {
  const xmp = utf8(XMP)
  const chunk = join(ascii('XMP '), uint32(xmp.length, true), xmp, new Uint8Array(xmp.length % 2))
  let body = bytes.subarray(12)
  if (nameAt(body, 0) === 'VP8X') {
    body = body.slice()
    body[8] |= 4
  } else {
    const size = (px: number) => uint32(px - 1, true).subarray(0, 3)
    // A lossless picture says itself whether it is see-through.
    const alpha = nameAt(body, 0) === 'VP8L' && body[12] & 0x10 ? 0x10 : 0
    body = join(ascii('VP8X'), uint32(10, true), Uint8Array.of(4 | alpha, 0, 0, 0), size(width), size(height), body)
  }
  return join(ascii('RIFF'), uint32(4 + body.length + chunk.length, true), ascii('WEBP'), body, chunk)
}

/** The file with the credit in its metadata; a type that has no place for one comes back as it is. */
export async function credited(file: Blob): Promise<Blob> {
  const type = file.type.split(';')[0]
  if (type === 'image/svg+xml') return new Blob([creditSvg(await file.text())], { type: file.type })
  const credit = { 'image/png': creditPng, 'video/mp4': creditMp4, 'video/webm': creditWebm }[type]
  return credit ? new Blob([credit(new Uint8Array(await file.arrayBuffer()))], { type: file.type }) : file
}

export { creditMp4, creditPng, creditWebm, creditWebp }

/**
 * RGBA pixels as the zlib stream of a PNG, each row less the one above it (filter 2). A general packer looks at every
 * byte; these pictures are mostly runs of equal pixels, so this one looks at whole pixels and is several times faster
 * for about the same size.
 */

/** Tokens a block, less those of the row that fills it: each block has codes of its own. */
const BLOCK = 1 << 15
const HASH_BITS = 15
/** The furthest back a match may lie, and the longest one in whole pixels (it is 258 bytes at most). */
const WINDOW = 32768
const LONGEST = 64

const table = (count: number, group: number, first: number) => {
  const base = new Uint16Array(count)
  const extra = new Uint8Array(count)
  let at = first
  for (let i = 0; i < count; i += 1) {
    extra[i] = Math.max(0, Math.floor(i / group) - 1)
    base[i] = at
    at += 1 << extra[i]
  }
  return { base, extra }
}
const LENGTHS = table(29, 4, 3)
// The longest has a code of its own.
LENGTHS.base[28] = 258
LENGTHS.extra[28] = 0
const DISTANCES = table(30, 2, 1)
/** The code of a length (by length) and of a distance (by distance less 1, as they are for the first 256, then by 128). */
const lengthCode = new Uint8Array(259)
for (let code = 0; code < 29; code += 1) for (let i = LENGTHS.base[code]; i < 259 && i < LENGTHS.base[code] + (1 << LENGTHS.extra[code]); i += 1) lengthCode[i] = code
const distanceCode = new Uint8Array(512)
for (let code = 0; code < 30; code += 1) for (let i = DISTANCES.base[code] - 1; i < DISTANCES.base[code] - 1 + (1 << DISTANCES.extra[code]); i += 1) distanceCode[i < 256 ? i : 256 + (i >> 7)] = code
const codeOfDistance = (distance: number) => (distance <= 256 ? distanceCode[distance - 1] : distanceCode[256 + ((distance - 1) >> 7)])

/** How long the code of each symbol is, `most` bits at most (Huffman). At least two symbols get one. */
function codeLengths(counts: Uint32Array, most: number): Uint8Array {
  const lengths = new Uint8Array(counts.length)
  const used = [...counts.keys()].filter((symbol) => counts[symbol])
  for (let symbol = 0; used.length < 2; symbol += 1) if (!used.includes(symbol)) used.push(symbol)
  used.sort((a, b) => counts[a] - counts[b] || a - b)
  const n = used.length
  // Leaves first, then the pairs they make: both come in rising order, so the two least are at the front of one or the other.
  const weight = used.map((symbol) => counts[symbol])
  const parent = new Uint16Array(2 * n - 1)
  let [leaf, pair] = [0, n]
  for (let made = n; made < 2 * n - 1; made += 1) {
    let sum = 0
    for (let side = 0; side < 2; side += 1) {
      const least = leaf < n && (pair >= made || weight[leaf] <= weight[pair]) ? leaf++ : pair++
      parent[least] = made
      sum += weight[least]
    }
    weight.push(sum)
  }
  const depth = new Uint16Array(2 * n - 1)
  const share = new Uint32Array(most + 1)
  for (let node = 2 * n - 3; node >= 0; node -= 1) {
    depth[node] = depth[parent[node]] + 1
    if (node < n) share[Math.min(most, depth[node])] += 1
  }
  // Codes cut to `most` bits take more room than there is: others are made longer until all fit.
  let room = 0
  for (let bits = 1; bits <= most; bits += 1) room += share[bits] << (most - bits)
  for (; room > 1 << most; room -= 1) {
    share[most] -= 1
    let bits = most - 1
    while (!share[bits]) bits -= 1
    share[bits] -= 1
    share[bits + 1] += 2
  }
  // The rarest symbols come first and get the longest codes.
  let next = 0
  for (let bits = most; bits > 0; bits -= 1) for (let k = 0; k < share[bits]; k += 1) lengths[used[next++]] = bits
  return lengths
}

/** The codes for these lengths, with their bits turned round as the format writes them. */
function codesOf(lengths: Uint8Array): Uint16Array {
  const next = new Uint32Array(17)
  for (const bits of lengths) if (bits) next[bits + 1] += 1
  for (let bits = 1; bits < 17; bits += 1) next[bits] = (next[bits] + next[bits - 1]) << 1
  return Uint16Array.from(lengths, (bits) => {
    if (!bits) return 0
    let [code, turned] = [next[bits]++, 0]
    for (let i = 0; i < bits; i += 1, code >>= 1) turned = (turned << 1) | (code & 1)
    return turned
  })
}

class Writer {
  out = new Uint8Array(1 << 18)
  length = 0
  private held = 0
  private bits = 0

  room(bytes: number) {
    if (this.length + bytes <= this.out.length) return
    const more = new Uint8Array(Math.max(this.out.length * 2, this.length + bytes))
    more.set(this.out)
    this.out = more
  }

  /** Up to 16 bits, the lowest first. */
  put(value: number, bits: number) {
    this.held |= value << this.bits
    this.bits += bits
    while (this.bits >= 8) {
      this.out[this.length++] = this.held
      this.held >>>= 8
      this.bits -= 8
    }
  }

  end() {
    if (this.bits) this.put(0, 8 - this.bits)
  }
}

/** The order in which the format lists the lengths of the codes for lengths. */
const LISTED = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]

/** One block: a byte is its own token; a match is its length and distance over a high bit. */
function writeBlock(to: Writer, tokens: Uint32Array, count: number, last: boolean) {
  const [signs, places] = [new Uint32Array(286), new Uint32Array(30)]
  signs[256] = 1
  for (let i = 0; i < count; i += 1) {
    const token = tokens[i]
    if (token < 256) signs[token] += 1
    else {
      signs[257 + lengthCode[(token >>> 16) & 511]] += 1
      places[codeOfDistance((token & 0xffff) + 1)] += 1
    }
  }
  const [signLengths, placeLengths] = [codeLengths(signs, 15), codeLengths(places, 15)]
  const [signCodes, placeCodes] = [codesOf(signLengths), codesOf(placeLengths)]
  // Both lists of lengths are written as one, runs of a length and of nothing in short.
  const shared = new Uint8Array(316)
  shared.set(signLengths)
  shared.set(placeLengths, 286)
  const listed: [sign: number, extra: number, bits: number][] = []
  for (let i = 0; i < 316; ) {
    let run = 1
    while (i + run < 316 && shared[i + run] === shared[i] && run < 138) run += 1
    if (!shared[i] && run >= 11) listed.push([18, run - 11, 7])
    else if (!shared[i] && run >= 3) listed.push([17, run - 3, 3])
    else {
      listed.push([shared[i], 0, 0])
      run = Math.min(run - 1, 6)
      if (shared[i] && run >= 3) listed.push([16, run - 3, 2])
      else run = 0
      run += 1
    }
    i += run
  }
  const kinds = new Uint32Array(19)
  for (const [sign] of listed) kinds[sign] += 1
  const kindLengths = codeLengths(kinds, 7)
  const kindCodes = codesOf(kindLengths)

  to.room(count * 6 + 1024)
  to.put(last ? 1 : 0, 1)
  to.put(2, 2)
  to.put(286 - 257, 5)
  to.put(30 - 1, 5)
  to.put(19 - 4, 4)
  for (const sign of LISTED) to.put(kindLengths[sign], 3)
  for (const [sign, extra, bits] of listed) {
    to.put(kindCodes[sign], kindLengths[sign])
    to.put(extra, bits)
  }
  for (let i = 0; i < count; i += 1) {
    const token = tokens[i]
    if (token < 256) {
      to.put(signCodes[token], signLengths[token])
      continue
    }
    const length = (token >>> 16) & 511
    const distance = (token & 0xffff) + 1
    const long = lengthCode[length]
    const far = codeOfDistance(distance)
    to.put(signCodes[257 + long], signLengths[257 + long])
    to.put(length - LENGTHS.base[long], LENGTHS.extra[long])
    to.put(placeCodes[far], placeLengths[far])
    to.put(distance - DISTANCES.base[far], DISTANCES.extra[far])
  }
  to.put(signCodes[256], signLengths[256])
}

/** `data` holds width × height pixels of four bytes. */
export function packPixels(data: Uint8Array, width: number, height: number): Uint8Array {
  const pixels = data.byteOffset % 4 ? new Uint32Array(new Uint8Array(data).buffer) : new Uint32Array(data.buffer, data.byteOffset, width * height)
  const to = new Writer()
  to.put(0x78, 8)
  to.put(0x9c, 8)
  const tokens = new Uint32Array(BLOCK + width * 4 + 1)
  let count = 0
  const flat = new Uint32Array(width * height)
  /** Where a pair of pixels, and one pixel's colour, was last seen, one on. */
  const seen = new Int32Array(1 << HASH_BITS)
  const lone = new Int32Array(1 << HASH_BITS)
  let [sum, sums] = [1, 0]
  for (let y = 0; y < height; y += 1) {
    const start = y * width
    const end = start + width
    // The bytes of four at once, each less the one above.
    if (y) for (let at = start; at < end; at += 1) {
      const a = pixels[at]
      const b = pixels[at - width]
      flat[at] = a === b ? 0 : ((a | 0x80808080) - (b & 0x7f7f7f7f)) ^ ((a ^ ~b) & 0x80808080)
    } else flat.set(pixels.subarray(0, width))
    if (count >= BLOCK) {
      writeBlock(to, tokens, count, false)
      count = 0
    }
    tokens[count++] = 2
    sum += 2
    sums += sum
    let at = start
    while (at < end) {
      const value = flat[at]
      let length = 0
      let distance = 0
      // As the pixel before it.
      if (at > start && flat[at - 1] === value) {
        let next = at + 1
        while (next < end && flat[next] === value) next += 1
        length = next - at
        distance = 4
      }
      if (length < 8 && at + 1 < end) {
        const hash = (Math.imul(value, 0x9e3779b1) ^ Math.imul(flat[at + 1], 0x85ebca6b)) >>> (32 - HASH_BITS)
        const from = seen[hash] - 1
        seen[hash] = at + 1
        if (from >= 0 && flat[from] === value) {
          const above = y - Math.floor(from / width)
          const away = (at - from) * 4 + above
          if (away <= WINDOW) {
            const stop = Math.min(LONGEST, end - at, width - (from % width))
            let same = 1
            while (same < stop && flat[from + same] === flat[at + same]) same += 1
            if (same > length + 1) [length, distance] = [same, away]
          }
        }
      }
      if (distance === 4) {
        // A run may be cut at any byte, so it goes in pieces of the longest match there is.
        let bytes = length * 4
        for (; bytes > 260; bytes -= 258) tokens[count++] = 0x80000000 | (258 << 16) | 3
        for (; bytes; bytes = bytes > 258 ? bytes - 128 : 0) tokens[count++] = 0x80000000 | (Math.min(bytes, bytes > 258 ? 128 : 258) << 16) | 3
      } else if (length) tokens[count++] = 0x80000000 | ((length * 4) << 16) | (distance - 1)
      else {
        // The same colour in another strength.
        const color = value & 0xffffff
        const hash = Math.imul(color, 0x9e3779b1) >>> (32 - HASH_BITS)
        const from = lone[hash] - 1
        const away = (at - from) * 4 + y - Math.floor(from / width)
        if (color && from >= 0 && away <= WINDOW && (flat[from] & 0xffffff) === color) tokens[count++] = 0x80000000 | (3 << 16) | (away - 1)
        else {
          tokens[count++] = value & 255
          tokens[count++] = (value >>> 8) & 255
          tokens[count++] = (value >>> 16) & 255
        }
        lone[hash] = at + 1
        tokens[count++] = value >>> 24
        length = 1
      }
      // The check sum of the stream.
      if (value === 0 && distance === 4) sums += sum * length * 4
      else for (let k = at; k < at + length; k += 1) {
        const own = flat[k]
        sum += own & 255
        sums += sum
        sum += (own >>> 8) & 255
        sums += sum
        sum += (own >>> 16) & 255
        sums += sum
        sum += own >>> 24
        sums += sum
      }
      sum %= 65521
      sums %= 65521
      at += length
    }
  }
  writeBlock(to, tokens, count, true)
  to.end()
  to.room(4)
  for (const half of [sums, sum]) {
    to.put(half >>> 8, 8)
    to.put(half & 255, 8)
  }
  return to.out.slice(0, to.length)
}

/** The baked light as a file, half as large as its numbers. Neighbours are nearly the same, so each number is written as the little that it differs from what the ones beside and above it promise.
 *  Brightness goes in steps of a 96th of an octave and colour in 192 parts, which is half a percent off on the whole and never more than an eye could tell on a wall. */
import { LIGHT_MARK } from './mesh.ts'

const HEAD = 32, FINE = 96, DARK = 16, PARTS = 192

/** What the texel to the left, the one above and the one between them promise for this one. */
const promise = (w: number, n: number, d: number) => { const lo = w < n ? w : n, hi = w < n ? n : w, p = w + n - d; return p < lo ? lo : p > hi ? hi : p }
const before = (a: Uint16Array | Uint8Array, i: number, x: number, y: number, w: number) => (y ? (x ? promise(a[i - 1], a[i - w], a[i - w - 1]) : a[i - w]) : x ? a[i - 1] : 0)

type Head = { w: number; h: number; cells: number; many: number }
const headOf = (h: Uint32Array): Head => ({ w: h[2], h: h[3], cells: h[4] * h[5] * h[6], many: h[7] })
/** Bytes of the whole when it is written out: eight numbers, the light map (RGB9_E5), which way it leans, the probes, then the light of each prop, how much sky it sees and its key. */
const plainSize = ({ w, h, cells, many }: Head) => HEAD + w * h * 8 + cells * 48 + many * 56
const smallSize = ({ w, h, cells, many }: Head) => HEAD + w * h * 8 + cells * 24 + many * 56

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer)
/** A number in 16 bits. Light is never below nothing, but its slopes are. */
function half(v: number) {
  f32[0] = v; const b = u32[0], s = (b >>> 16) & 0x8000, e = ((b >>> 23) & 255) - 112, m = b & 0x7fffff
  if (e <= 0) return e < -10 ? s : s | (((m | 0x800000) >> (14 - e)) + 1 >> 1)
  return e > 30 ? s | 0x7bff : Math.min(s | 0x7bff, (s | (e << 10) | (m >> 13)) + ((m >> 12) & 1))
}
const whole = (h: number) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return s * (e ? (1 + m / 1024) * 2 ** (e - 15) : m * 2 ** -24) }

/** From the numbers of the baker, as `unpackLight` gives them back, to what goes into the file. */
export function packLight(plain: Uint8Array): Uint8Array<ArrayBuffer> {
  const from = plain.slice().buffer, head = new Uint32Array(from, 0, 8), H = headOf(head), { w, h, cells, many } = H, n = w * h, out = new Uint8Array(smallSize(H))
  out.set(new Uint8Array(from, 0, HEAD)); new Uint32Array(out.buffer, 0, 1)[0] = LIGHT_MARK
  const light = new Uint32Array(from, HEAD, n), lum = new Uint16Array(n), red = new Uint8Array(n), blue = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const v = light[i], r = v & 511, g = (v >>> 9) & 511, b = (v >>> 18) & 511, all = r + g + b; if (!all) continue
    lum[i] = Math.max(1, Math.round((Math.log2((r + 2 * g + b) / 4) + (v >>> 27) - 24 + DARK) * FINE) + 1); red[i] = Math.round((r / all) * PARTS); blue[i] = Math.round((b / all) * PARTS)
  }
  let at = HEAD
  const write = (a: Uint16Array | Uint8Array, wide = a.BYTES_PER_ELEMENT > 1) => { for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const d = a[i] - before(a, i, x, y, w); out[at + i] = d; if (wide) out[at + n + i] = d >> 8 } at += wide ? n * 2 : n }
  write(lum); write(red); write(blue)
  // The direction needs no more than 7 bits, and how much sky there is neither.
  const lean = new Uint8Array(from, HEAD + n * 4, n * 4), one = new Uint8Array(n); for (let c = 0; c < 4; c++) { for (let i = 0; i < n; i++) one[i] = (lean[i * 4 + c] + 1) >> 1; write(one) }
  const probes = new Float32Array(from, HEAD + n * 8, cells * 12)
  for (let c = 0, o = 0; c < 12; c++) for (let i = 0, was = 0; i < cells; i++, o++) { const v = half(probes[i * 12 + c]), d = v - was; was = v; out[at + o] = d; out[at + cells * 12 + o] = d >> 8 }
  out.set(new Uint8Array(from, HEAD + n * 8 + cells * 48, many * 56), at + cells * 24)
  return out
}

/** `promise` undone for a whole sheet, spelled out for each width of number: this runs through twenty million of them while somebody waits for a map. */
function undo8(a: Uint8Array, d: Uint8Array, w: number, h: number) {
  for (let y = 0, i = 0; y < h; y++) {
    let left = (a[i] = (d[i] + (y ? a[i - w] : 0)) & 255), over = y ? a[i - w] : 0; i++
    if (y) for (const end = i + w - 1; i < end; i++) { const up = a[i - w], p = left + up - over; left = a[i] = (d[i] + (left < up ? (p < left ? left : p > up ? up : p) : p < up ? up : p > left ? left : p)) & 255; over = up }
    else for (; i < w; i++) left = a[i] = (d[i] + left) & 255
  }
}
function undo16(a: Uint16Array, lo: Uint8Array, hi: Uint8Array, w: number, h: number) {
  for (let y = 0, i = 0; y < h; y++) {
    let left = (a[i] = ((lo[i] | (hi[i] << 8)) + (y ? a[i - w] : 0)) & 65535), over = y ? a[i - w] : 0; i++
    if (y) for (const end = i + w - 1; i < end; i++) { const up = a[i - w], p = left + up - over; left = a[i] = ((lo[i] | (hi[i] << 8)) + (left < up ? (p < left ? left : p > up ? up : p) : p < up ? up : p > left ? left : p)) & 65535; over = up }
    else for (; i < w; i++) left = a[i] = ((lo[i] | (hi[i] << 8)) + left) & 65535
  }
}

/** Back to plain numbers: a mark, the key of the walls, width, height, three counts of probes, how many props, and then what `plainSize` says. Null when the file is something else. */
export function unpackLight(small: Uint8Array): Uint8Array<ArrayBuffer> | null {
  const head = new Uint32Array(small.slice(0, HEAD).buffer), H = headOf(head), { w, h, cells } = H, n = w * h
  if (head[0] !== LIGHT_MARK || small.length !== smallSize(H)) return null
  const out = new Uint8Array(plainSize(H)); out.set(small.subarray(0, HEAD)); let at = HEAD
  const read = <T extends Uint16Array | Uint8Array>(a: T): T => { if (a instanceof Uint16Array) { undo16(a, small.subarray(at, at + n), small.subarray(at + n, at + n * 2), w, h); at += n * 2 } else { undo8(a, small.subarray(at, at + n), w, h); at += n } return a }
  const lum = read(new Uint16Array(n)), red = read(new Uint8Array(n)), blue = read(new Uint8Array(n)), light = new Uint32Array(out.buffer, HEAD, n)
  // A power of two for every step within an octave.
  const steps = Float64Array.from({ length: FINE }, (_, i) => 2 ** (i / FINE))
  for (let i = 0; i < n; i++) {
    if (!lum[i]) continue
    const step = lum[i] - 1, oct = Math.floor(step / FINE), r = red[i], b = blue[i], g = PARTS - r - b, k = (steps[step - oct * FINE] * 4) / (r + 2 * g + b), most = Math.max(r, g, b) * k
    // `most` lies between 1 and 4: as many octaves as that leaves nine bits for the brightest of the three.
    let e = oct - DARK + 24 + (most >= 2 ? 1 : 0) + (most >= 4 ? 1 : 0) - 8; if (e < 0) e = 0; else if (e > 31) e = 31
    let up = 2 ** (oct - DARK + 24 - e) * k; if (most / k * up >= 511.5) { e++; up /= 2 }
    light[i] = (Math.min(511, Math.round(r * up)) | (Math.min(511, Math.round(g * up)) << 9) | (Math.min(511, Math.round(b * up)) << 18) | (e << 27)) >>> 0
  }
  const lean = new Uint8Array(out.buffer, HEAD + n * 4, n * 4), one = new Uint8Array(n); for (let c = 0; c < 4; c++) { read(one); for (let i = 0; i < n; i++) { const v = one[i] * 2; lean[i * 4 + c] = v > 255 ? 255 : v } }
  const probes = new Float32Array(out.buffer, HEAD + n * 8, cells * 12)
  for (let c = 0, o = 0; c < 12; c++) for (let i = 0, was = 0; i < cells; i++, o++) { was = (was + (small[at + o] | (small[at + cells * 12 + o] << 8))) & 65535; probes[i * 12 + c] = whole(was) }
  out.set(small.subarray(at + cells * 24), HEAD + n * 8 + cells * 48)
  return out
}

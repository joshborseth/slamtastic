/** A picture made of numbers, for the tools that draw without a page: rectangles, dots, lines, a small alphabet, and a PNG at the end. */
import { deflateSync } from 'node:zlib'

type Color = readonly [number, number, number]
/** Three wide, five high, row after row from the top, a bit for each. */
const LETTERS = Object.fromEntries([
  ['A', '010101111101101'], ['B', '110101110101110'], ['C', '011100100100011'], ['D', '110101101101110'], ['E', '111100110100111'], ['F', '111100110100100'], ['G', '011100101101011'], ['H', '101101111101101'], ['I', '111010010010111'], ['J', '001001001101010'],
  ['K', '101101110101101'], ['L', '100100100100111'], ['M', '101111111101101'], ['N', '110101101101101'], ['O', '010101101101010'], ['P', '110101110100100'], ['Q', '010101101111011'], ['R', '110101110101101'], ['S', '011100010001110'], ['T', '111010010010010'],
  ['U', '101101101101111'], ['V', '101101101101010'], ['W', '101101111111101'], ['X', '101101010101101'], ['Y', '101101010010010'], ['Z', '111001010100111'],
  ['0', '111101101101111'], ['1', '010110010010111'], ['2', '110001010100111'], ['3', '110001010001110'], ['4', '101101111001001'], ['5', '111100110001110'], ['6', '011100111101111'], ['7', '111001010010010'], ['8', '111101111101111'], ['9', '111101111001110'],
  ['.', '000000000000010'], [',', '000000000010100'], [':', '000010000010000'], ['-', '000000111000000'], ['+', '000010111010000'], ['/', '001001010100100'], ['%', '101001010100101'], ['(', '010100100100010'], [')', '010001001001010'], ['&', '010101010101011'], ['=', '000111000111000'], ["'", '010010000000000'],
])

export class Paint {
  readonly px: Uint8Array
  constructor(readonly w: number, readonly h: number, back: Color = [16, 18, 22]) { this.px = new Uint8Array(w * h * 3); for (let i = 0; i < this.px.length; i++) this.px[i] = back[i % 3] }
  dot(x: number, y: number, [r, g, b]: Color, a = 1) {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return
    const o = (y * this.w + x) * 3, p = this.px; p[o] += (r - p[o]) * a; p[o + 1] += (g - p[o + 1]) * a; p[o + 2] += (b - p[o + 2]) * a
  }
  box(x: number, y: number, w: number, h: number, c: Color, a = 1) { for (let j = Math.round(y); j < Math.round(y + h); j++) for (let i = Math.round(x); i < Math.round(x + w); i++) this.dot(i, j, c, a) }
  frame(x: number, y: number, w: number, h: number, c: Color, thick = 2, a = 1) { this.box(x, y, w, thick, c, a); this.box(x, y + h - thick, w, thick, c, a); this.box(x, y + thick, thick, h - 2 * thick, c, a); this.box(x + w - thick, y + thick, thick, h - 2 * thick, c, a) }
  disc(x: number, y: number, r: number, c: Color, a = 1) { for (let j = -Math.ceil(r); j <= r; j++) for (let i = -Math.ceil(r); i <= r; i++) if (i * i + j * j <= r * r) this.dot(x + i, y + j, c, a) }
  line(x0: number, y0: number, x1: number, y1: number, c: Color, a = 1) { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)); for (let k = 0; k <= n; k++) this.dot(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, c, a) }
  /** Returns how wide it came out. */
  text(s: string, x: number, y: number, c: Color = [230, 232, 236], size = 2, shade = false) {
    [...s.toUpperCase()].forEach((l, n) => { const bits = LETTERS[l]; if (bits) for (let k = 0; k < 15; k++) if (bits[k] === '1') { const i = x + (n * 4 + (k % 3)) * size, j = y + ((k / 3) | 0) * size; if (shade) this.box(i - 1, j - 1, size + 2, size + 2, [0, 0, 0], 0.55); this.box(i, j, size, size, c) } })
    if (shade) this.text(s, x, y, c, size)
    return s.length * 4 * size
  }
  png() {
    const rows = new Uint8Array(this.h * (this.w * 3 + 1)), out: Uint8Array[] = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)]
    for (let y = 0; y < this.h; y++) rows.set(this.px.subarray(y * this.w * 3, (y + 1) * this.w * 3), y * (this.w * 3 + 1) + 1)
    const part = (name: string, data: Uint8Array) => { const b = new Uint8Array(data.length + 12), d = new DataView(b.buffer); d.setUint32(0, data.length); b.set(new TextEncoder().encode(name), 4); b.set(data, 8); d.setUint32(data.length + 8, Bun.hash.crc32(b.subarray(4, data.length + 8))); out.push(b) }
    const head = new DataView(new ArrayBuffer(13)); head.setUint32(0, this.w); head.setUint32(4, this.h); head.setUint8(8, 8); head.setUint8(9, 2)
    part('IHDR', new Uint8Array(head.buffer)); part('IDAT', deflateSync(rows)); part('IEND', new Uint8Array(0))
    return Buffer.concat(out)
  }
}

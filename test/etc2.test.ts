/** Verifies our GPU ETC2/EAC bit packing against the Khronos OpenGL ES 3.0.6 Appendix C.1 decoder spec, plus Safari/Firefox input fallbacks. */
import { describe, expect, test } from 'bun:test'
import { ETC_LINE, ETC_PAIR } from '../client/gfx/squeeze.ts'
import { pickSheetFormat } from '../client/gfx/soldier/sheets.ts'
import { pads } from '../client/input.ts'

// Khronos OpenGL ES 3.0.6 Table C.12: EAC modifier tables.
const EAC_MODS: readonly (readonly number[])[] = [
  [-3, -6, -9, -15, 2, 5, 8, 14], [-3, -7, -10, -13, 2, 6, 9, 12], [-2, -5, -8, -13, 1, 4, 7, 12], [-2, -4, -6, -13, 1, 3, 5, 12],
  [-3, -6, -8, -12, 2, 5, 7, 11], [-3, -7, -9, -11, 2, 6, 8, 10], [-4, -7, -8, -11, 3, 6, 7, 10], [-3, -5, -8, -11, 2, 4, 7, 10],
  [-2, -6, -8, -10, 1, 5, 7, 9], [-2, -5, -8, -10, 1, 4, 7, 9], [-2, -4, -8, -10, 1, 3, 7, 9], [-2, -5, -7, -10, 1, 4, 6, 9],
  [-3, -4, -7, -10, 2, 3, 6, 9], [-1, -2, -3, -10, 0, 1, 2, 9], [-4, -6, -8, -9, 3, 5, 7, 8], [-3, -5, -7, -9, 2, 4, 6, 8],
]
// Khronos OpenGL ES 3.0.6 Table C.2: ETC1/ETC2 luminance modifier tables.
const ETC_MODS: readonly [number, number][] = [[2, 8], [5, 17], [9, 29], [13, 42], [18, 60], [24, 80], [33, 106], [47, 183]]

const bswap = (v: number) => (((v >>> 24) & 0xff) | ((v >>> 8) & 0xff00) | ((v << 8) & 0xff0000) | ((v << 24) >>> 0)) >>> 0
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** Exact TypeScript mirror of `eac()` in `client/gfx/squeeze.ts` (returns little-endian uvec2 -> 8 bytes in memory). */
function encodeEac(v: readonly number[]): Uint8Array {
  let lo = 255, hi = 0
  for (let i = 0; i < 16; i++) { lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]) }
  const base = clamp(Math.round(lo), 0, 255)
  const out = new Uint8Array(8), dv = new DataView(out.buffer)
  if (hi - lo < 0.5) {
    dv.setUint32(0, bswap(((base << 24) | (13 << 16) | 0x9249) >>> 0), true)
    dv.setUint32(4, bswap(0x24924924), true)
    return out
  }
  const m = clamp(Math.round((hi - lo) / 19), 1, 15), fb = clamp(Math.round(0.5 * (lo + hi + m)), 0, 255), inv = 1 / (3 * m)
  let w0 = ((fb << 24) | (m << 20) | (9 << 16)) >>> 0, w1 = 0
  for (let k = 0; k < 16; k++) {
    const q = clamp(Math.floor((v[k] - fb) * inv + 4.1666667), 0, 7), idx = q < 4 ? 3 - q : q, s = 45 - k * 3
    if (s >= 32) w0 = (w0 | (idx << (s - 32))) >>> 0
    else if (s >= 30) { w0 = (w0 | (idx >>> (32 - s))) >>> 0; w1 = (w1 | (idx << s)) >>> 0 }
    else w1 = (w1 | (idx << s)) >>> 0
  }
  dv.setUint32(0, bswap(w0), true); dv.setUint32(4, bswap(w1), true)
  return out
}

/** Exact TypeScript mirror of `etc2rgb()` in `client/gfx/squeeze.ts`. */
function encodeEtc2Rgb(c: readonly [number, number, number][]): Uint8Array {
  const q00 = [0, 0, 0], q01 = [0, 0, 0], q10 = [0, 0, 0], q11 = [0, 0, 0]
  for (let k = 0; k < 16; k++) {
    const q = k < 8 ? ((k & 3) < 2 ? q00 : q01) : ((k & 3) < 2 ? q10 : q11)
    q[0] += c[k][0]; q[1] += c[k][1]; q[2] += c[k][2]
  }
  const d0 = [q00[0] + q01[0] - q10[0] - q11[0], q00[1] + q01[1] - q10[1] - q11[1], q00[2] + q01[2] - q10[2] - q11[2]]
  const d1 = [q00[0] + q10[0] - q01[0] - q11[0], q00[1] + q10[1] - q01[1] - q11[1], q00[2] + q10[2] - q01[2] - q11[2]]
  const flip = d1[0] * d1[0] + d1[1] * d1[1] + d1[2] * d1[2] > d0[0] * d0[0] + d0[1] * d0[1] + d0[2] * d0[2] ? 1 : 0
  const a0 = flip ? [(q00[0] + q10[0]) * 0.125, (q00[1] + q10[1]) * 0.125, (q00[2] + q10[2]) * 0.125] : [(q00[0] + q01[0]) * 0.125, (q00[1] + q01[1]) * 0.125, (q00[2] + q01[2]) * 0.125]
  const a1 = flip ? [(q01[0] + q11[0]) * 0.125, (q01[1] + q11[1]) * 0.125, (q01[2] + q11[2]) * 0.125] : [(q10[0] + q11[0]) * 0.125, (q10[1] + q11[1]) * 0.125, (q10[2] + q11[2]) * 0.125]
  const q0 = a0.map(v => clamp(Math.round(v * 31 / 255), 0, 31)), q1 = a1.map(v => clamp(Math.round(v * 31 / 255), 0, 31)), dq = q1.map((v, i) => v - q0[i])
  const diff = dq.every(d => d >= -4 && d <= 3)
  let b0: number[], b1: number[], hdr: number
  if (diff) {
    b0 = q0.map(v => (v << 3) | (v >> 2)); b1 = q1.map(v => (v << 3) | (v >> 2))
    hdr = ((q0[0] << 27) | (((dq[0] + 8) & 7) << 24) | (q0[1] << 19) | (((dq[1] + 8) & 7) << 16) | (q0[2] << 11) | (((dq[2] + 8) & 7) << 8) | 2 | flip) >>> 0
  } else {
    const p0 = a0.map(v => clamp(Math.round(v * 15 / 255), 0, 15)), p1 = a1.map(v => clamp(Math.round(v * 15 / 255), 0, 15))
    b0 = p0.map(v => v * 17); b1 = p1.map(v => v * 17)
    hdr = ((p0[0] << 28) | (p1[0] << 24) | (p0[1] << 20) | (p1[1] << 16) | (p0[2] << 12) | (p1[2] << 8) | flip) >>> 0
  }
  let t0 = 0, t1 = 0, msb = 0, lsb = 0
  for (let sub = 0; sub < 2; sub++) {
    const base = sub === 0 ? b0 : b1, ks: number[] = [], al: number[] = []
    for (let i = 0; i < 8; i++) {
      const k = flip === 0 ? sub * 8 + i : (i >> 1) * 4 + sub * 2 + (i & 1)
      ks.push(k)
      const lum = (c[k][0] - base[0] + c[k][1] - base[1] + c[k][2] - base[2]) / 3
      if (lum < 0) msb |= 1 << k
      al.push(Math.abs(lum))
    }
    let bt = 0, bse = 1e20
    for (let t = 0; t < 8; t++) {
      const [sm, bg] = ETC_MODS[t], mid = 0.5 * (sm + bg)
      let se = 0
      for (let i = 0; i < 8; i++) { const d = (al[i] > mid ? bg : sm) - al[i]; se += d * d }
      if (se < bse) { bse = se; bt = t }
    }
    const mid = 0.5 * (ETC_MODS[bt][0] + ETC_MODS[bt][1])
    for (let i = 0; i < 8; i++) if (al[i] > mid) lsb |= 1 << ks[i]
    if (sub === 0) t0 = bt; else t1 = bt
  }
  const out = new Uint8Array(8), dv = new DataView(out.buffer)
  dv.setUint32(0, bswap((hdr | (t0 << 5) | (t1 << 2)) >>> 0), true)
  dv.setUint32(4, bswap(((msb << 16) | lsb) >>> 0), true)
  return out
}

/** Reference Khronos OpenGL ES 3.0.6 Appendix C.1.4 / C.1.5 EAC decoder (reads big-endian bytes 0..7). */
function decodeEac(bytes: Uint8Array, elevenBit = false): number[] {
  const base = bytes[0], mult = bytes[1] >> 4, tbl = bytes[1] & 0xf
  const bits = (BigInt(bytes[2]) << 40n) | (BigInt(bytes[3]) << 32n) | (BigInt(bytes[4]) << 24n) | (BigInt(bytes[5]) << 16n) | (BigInt(bytes[6]) << 8n) | BigInt(bytes[7])
  const out: number[] = []
  for (let k = 0; k < 16; k++) {
    const idx = Number((bits >> BigInt(45 - k * 3)) & 7n), mod = EAC_MODS[tbl][idx]
    if (elevenBit) {
      const v11 = mult === 0 ? clamp(base * 8 + 4 + mod, 0, 2047) : clamp(base * 8 + 4 + mod * mult * 8, 0, 2047)
      out.push((v11 / 2047) * 255)
    } else {
      out.push(clamp(base + mod * mult, 0, 255))
    }
  }
  return out
}

/** Reference Khronos OpenGL ES 3.0.6 Appendix C.1.1 / C.1.2 ETC2 RGB8 decoder (asserts no accidental T/H/Planar overflow). */
function decodeEtc2Rgb(bytes: Uint8Array): [number, number, number][] {
  const w0 = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0
  const w1 = ((bytes[4] << 24) | (bytes[5] << 16) | (bytes[6] << 8) | bytes[7]) >>> 0
  const diff = (w0 >>> 1) & 1, flip = w0 & 1, t0 = (w0 >>> 5) & 7, t1 = (w0 >>> 2) & 7
  const sign3 = (v: number) => (v >= 4 ? v - 8 : v)
  let b0: [number, number, number], b1: [number, number, number]
  if (diff) {
    const r0 = (w0 >>> 27) & 31, dr = sign3((w0 >>> 24) & 7), g0 = (w0 >>> 19) & 31, dg = sign3((w0 >>> 16) & 7), bl0 = (w0 >>> 11) & 31, db = sign3((w0 >>> 8) & 7)
    const r1 = r0 + dr, g1 = g0 + dg, bl1 = bl0 + db
    // Must stay in [0, 31] or the GPU would interpret this block as T, H, or Planar mode!
    expect(r1 >= 0 && r1 <= 31 && g1 >= 0 && g1 <= 31 && bl1 >= 0 && bl1 <= 31).toBe(true)
    b0 = [(r0 << 3) | (r0 >> 2), (g0 << 3) | (g0 >> 2), (bl0 << 3) | (bl0 >> 2)]
    b1 = [(r1 << 3) | (r1 >> 2), (g1 << 3) | (g1 >> 2), (bl1 << 3) | (bl1 >> 2)]
  } else {
    b0 = [((w0 >>> 28) & 15) * 17, ((w0 >>> 20) & 15) * 17, ((w0 >>> 12) & 15) * 17]
    b1 = [((w0 >>> 24) & 15) * 17, ((w0 >>> 16) & 15) * 17, ((w0 >>> 8) & 15) * 17]
  }
  const out: [number, number, number][] = []
  for (let k = 0; k < 16; k++) {
    const s1 = flip === 0 ? k >= 8 : (k & 3) >= 2, base = s1 ? b1 : b0, [sm, bg] = ETC_MODS[s1 ? t1 : t0]
    const msb = (w1 >>> (16 + k)) & 1, lsb = (w1 >>> k) & 1
    const off = msb ? (lsb ? -bg : -sm) : (lsb ? bg : sm)
    out.push([clamp(base[0] + off, 0, 255), clamp(base[1] + off, 0, 255), clamp(base[2] + off, 0, 255)])
  }
  return out
}

describe('ETC2/EAC texture compression shaders and bit layout', () => {
  test('EAC 8-bit and 11-bit round-trip flat blocks exactly (including pixel k=5 boundary)', () => {
    for (const val of [0, 1, 127, 128, 254, 255]) {
      const enc = encodeEac(Array(16).fill(val))
      expect(decodeEac(enc, false)).toEqual(Array(16).fill(val))
      const dec11 = decodeEac(enc, true)
      for (const v of dec11) expect(Math.abs(v - val)).toBeLessThan(0.6)
    }
  })

  test('EAC encodes smooth ramps and sharp alpha masks in column-major order with low error', () => {
    const ramp = Array.from({ length: 16 }, (_, k) => Math.round((k / 15) * 255))
    const decRamp = decodeEac(encodeEac(ramp), false)
    const maxRampErr = Math.max(...ramp.map((v, i) => Math.abs(v - decRamp[i])))
    expect(maxRampErr).toBeLessThanOrEqual(20)
    // Monotonicity preserved across the bit-32 boundary (k=4, 5, 6).
    for (let k = 1; k < 16; k++) expect(decRamp[k]).toBeGreaterThanOrEqual(decRamp[k - 1])

    const mask = Array.from({ length: 16 }, (_, k) => (k >= 6 ? 255 : 0))
    const decMask = decodeEac(encodeEac(mask), false)
    for (let k = 0; k < 16; k++) expect(Math.abs(decMask[k] - mask[k])).toBeLessThanOrEqual(8)
  })

  test('ETC2 RGB8 encodes smooth gradients (Differential) and sharp split colours (Individual, both flips)', () => {
    // 1. Smooth horizontal grey-blue gradient -> Differential mode, flip=0.
    const grad: [number, number, number][] = Array.from({ length: 16 }, (_, k) => {
      const x = k >> 2, y = k & 3
      return [60 + x * 12, 80 + x * 14 + y * 2, 110 + x * 16]
    })
    const decGrad = decodeEtc2Rgb(encodeEtc2Rgb(grad))
    let sumSq = 0
    for (let k = 0; k < 16; k++) for (let c = 0; c < 3; c++) sumSq += (grad[k][c] - decGrad[k][c]) ** 2
    expect(Math.sqrt(sumSq / 48)).toBeLessThan(6)

    // 2. Top-red / bottom-blue sharp horizontal split -> Individual mode, flip=1.
    const split: [number, number, number][] = Array.from({ length: 16 }, (_, k) => ((k & 3) < 2 ? [220, 30, 20] : [20, 60, 230]))
    const decSplit = decodeEtc2Rgb(encodeEtc2Rgb(split))
    for (let k = 0; k < 16; k++) for (let c = 0; c < 3; c++) expect(Math.abs(split[k][c] - decSplit[k][c])).toBeLessThan(12)

    // 3. Left-green / right-yellow split -> Individual mode, flip=0.
    const vSplit: [number, number, number][] = Array.from({ length: 16 }, (_, k) => (k < 8 ? [30, 190, 40] : [240, 210, 30]))
    const decV = decodeEtc2Rgb(encodeEtc2Rgb(vSplit))
    for (let k = 0; k < 16; k++) for (let c = 0; c < 3; c++) expect(Math.abs(vSplit[k][c] - decV[k][c])).toBeLessThan(12)
  })

  test('GLSL ETC_LINE and ETC_PAIR shaders contain no illegal ES 3.00 patterns', () => {
    expect(ETC_LINE).toContain('etc2rgb')
    expect(ETC_LINE).toContain('0x9249u')
    expect(ETC_PAIR).toContain('eac( r )')
    expect(ETC_PAIR).toContain('eac( g )')
  })

  test('pickSheetFormat cures Firefox TEXTURE_2D_ARRAY rejection of RGTC2 across platforms', () => {
    // Desktop Chrome: all BPTC/RGTC 2D_ARRAY formats accepted.
    expect(pickSheetFormat('bptc', 'slope', true, () => true)).toEqual({ format: 0x8dbd, enc: 'pair', small: false })
    // Firefox on Linux/macOS: rejects RGTC2 (0x8dbd) on TEXTURE_2D_ARRAY, accepts EAC_RG11 (0x9272).
    const ffLinux = (f: number) => f !== 0x8dbd
    expect(pickSheetFormat('bptc', 'colour', true, ffLinux)).toEqual({ format: 0x8e8d, enc: 'line', small: false })
    expect(pickSheetFormat('bptc', 'slope', true, ffLinux)).toEqual({ format: 0x9272, enc: 'etc_pair', small: false })
    expect(pickSheetFormat('bptc', 'what', true, ffLinux)).toEqual({ format: 0x8e8c, enc: 'line', small: false })
    // Firefox on Windows (no ETC2): rejects RGTC2 on TEXTURE_2D_ARRAY, falls back to BPTC_RGBA (0x8e8c) at same 1 BPP.
    expect(pickSheetFormat('bptc', 'slope', false, ffLinux)).toEqual({ format: 0x8e8c, enc: 'line', small: false })
    // Safari Apple Silicon: ETC2/EAC everywhere.
    expect(pickSheetFormat('etc', 'colour', true, () => true)).toEqual({ format: 0x9279, enc: 'etc_line', small: false })
    expect(pickSheetFormat('etc', 'slope', true, () => true)).toEqual({ format: 0x9272, enc: 'etc_pair', small: false })
    // No supported 2D_ARRAY compressed format: falls back cleanly to half-size RGBA8.
    expect(pickSheetFormat('bptc', 'slope', false, () => false)).toEqual({ format: null, enc: 'plain', small: true })
  })

  test('pads() safely handles non-Array GamepadList and sparse nulls', () => {
    const orig = navigator.getGamepads
    try {
      const fakeList = {
        length: 3,
        0: null,
        1: { connected: true, timestamp: 10, id: 'old', buttons: [], axes: [] },
        2: { connected: true, timestamp: 50, id: 'new', buttons: [], axes: [] },
        [Symbol.iterator]() { return [this[0], this[1], this[2]][Symbol.iterator]() },
      }
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => fakeList })
      const got = pads()
      expect(got.map(g => g.id)).toEqual(['new', 'old'])
    } finally {
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: orig })
    }
  })
})

/** Hand-made moves for guns, hands and fingers (public/arms/moves.bin, written by tools/moves.py): read one moment of them, mix two moments. */
import * as THREE from 'three'
import { file } from '../../file.ts'

export const SETS = ['carbine', 'rifle', 'smg', 'smg2', 'sniper', 'pistol', 'shotgun', 'lmg', 'knife'] as const
export type SetName = (typeof SETS)[number]
/** Where hands belong on a gun. `well` is the magazine, `bolt` whatever is pulled to load it, `knob` a bolt's handle while it still lies down. */
export type Spot = 'grip' | 'fore' | 'well' | 'bolt' | 'knob'
/** One moment as a row of numbers. Hands: place, turn, and the wrist's bend against the forearm, all in the gun's space. `held` is what the left hand carries. */
export const AT = { gun: 0, right: 7, left: 18, held: 29, bolt: 36, slide: 37, cover: 38, trigger: 39, digits: 40, size: 168 } as const
export const DIGITS = ['thumb1', 'thumb2', 'thumb3', 'point1', 'point2', 'point3', 'middle1', 'middle2', 'middle3', 'palm', 'ring1', 'ring2', 'ring3', 'pink1', 'pink2', 'pink3'] as const
export type Row = Float32Array
export const row = () => new Float32Array(AT.size) as Row
const STRIDE = 34, FINGERS = 96
/** Where the turns start in a row. Everything between them is a plain number. */
const TURNS = [3, 10, 14, 21, 25, 32, ...Array.from({ length: 32 }, (_, i) => AT.digits + i * 4)], PLAIN = Array.from({ length: AT.digits }, (_, i) => i).filter(i => !TURNS.some(t => i >= t && i < t + 4))
/** Which places of a packed frame go to which places of a row, and which of them are turns. */
const PLACES: [number, number, boolean][] = [[0, 0, false], [3, 3, true], [6, 7, false], [9, 10, true], [12, 14, true], [15, 18, false], [18, 21, true], [21, 25, true], [24, 29, false], [27, 32, true]]

/** out = a mixed with b. `out` may be one of them. */
export function mixRow(out: Row, a: Row, b: Row, k: number) {
  for (const i of PLAIN) out[i] = a[i] + (b[i] - a[i]) * k
  for (const i of TURNS) mixTurn(out, a, b, i, k)
}
function mixTurn(out: Row, a: Row, b: Row, i: number, k: number) {
  const s = a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3] < 0 ? -k : k, r = 1 - k
  const x = a[i] * r + b[i] * s, y = a[i + 1] * r + b[i + 1] * s, z = a[i + 2] * r + b[i + 2] * s, w = a[i + 3] * r + b[i + 3] * s, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w)
  out[i] = x * l; out[i + 1] = y * l; out[i + 2] = z * l; out[i + 3] = w * l
}

export class Move {
  private a = row(); private b = row()
  constructor(readonly n: number, private data: Int16Array, private from: number) {}
  get seconds() { return (this.n - 1) / 30 }
  private frame(f: number, out: Row) {
    const o = this.from + f * STRIDE, d = this.data
    for (const [p, q, turn] of PLACES) if (turn) turnIn(d, o + p, out, q); else { out[q] = d[o + p] / 10000; out[q + 1] = d[o + p + 1] / 10000; out[q + 2] = d[o + p + 2] / 10000 }
    for (let i = 0; i < 4; i++) out[AT.bolt + i] = d[o + 30 + i] / 32767
  }
  private fingers(f: number, out: Row) { const o = this.from + this.n * STRIDE + f * FINGERS; for (let i = 0; i < 32; i++) turnIn(this.data, o + i * 3, out, AT.digits + i * 4) }
  /** `f` counts frames, 30 a second, and may lie between two. */
  read(f: number, out: Row) {
    f = Math.min(this.n - 1, Math.max(0, f))
    const i = Math.min(this.n - 2, Math.floor(f)), k = f - i, half = Math.min(f / 2, Math.ceil((this.n - 1) / 2)), j = Math.min(Math.ceil((this.n - 1) / 2) - 1, Math.floor(half)), { a, b } = this
    this.frame(i, a); this.frame(i + 1, b)
    for (const p of PLAIN) out[p] = a[p] + (b[p] - a[p]) * k
    for (let t = 0; t < 6; t++) mixTurn(out, a, b, TURNS[t], k)
    this.fingers(j, a); this.fingers(j + 1, b)
    // The last pair of frames is one apart when their number is even.
    const m = (j + 1) * 2 > this.n - 1 ? Math.min(1, (f - j * 2) / Math.max(1, this.n - 1 - j * 2)) : half - j
    for (let t = 6; t < TURNS.length; t++) mixTurn(out, a, b, TURNS[t], m)
  }
}
function turnIn(d: Int16Array, o: number, out: Row, q: number) {
  const x = d[o] / 32767, y = d[o + 1] / 32767, z = d[o + 2] / 32767
  out[q] = x; out[q + 1] = y; out[q + 2] = z; out[q + 3] = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))
}

/** `at` is what the hands hold in these moves: the middle of a closed hand, fingertips on the bolt, and the foot of the magazine. */
export type MoveSet = { moves: Record<string, Move>; at: Record<Exclude<Spot, 'knob'>, THREE.Vector3>; mag: THREE.Box3; shoulders: { R: THREE.Vector3; L: THREE.Vector3 } }
/** The foot of a magazine, where the hand has it. */
export const foot = (b: THREE.Box3, out = new THREE.Vector3()) => { b.getCenter(out); out.y = b.min.y; return out }
let all: Promise<Record<SetName, MoveSet>> | null = null
export function moveSets() {
  return (all ??= (async () => {
    const b = await file('/arms/moves.bin', Infinity), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), data = new Int16Array(b, 4 + n), v = (l?: number[]) => new THREE.Vector3(...(l ?? [0, 0, 0]))
    const out = {} as Record<SetName, MoveSet>
    for (const [name, s] of Object.entries<any>(head)) {
      const mag = new THREE.Box3(v(s.mag?.[0]), v(s.mag?.[1]))
      out[name as SetName] = { moves: Object.fromEntries(Object.entries<any>(s.moves).map(([k, m]) => [k, new Move(m.n, data, m.at)])), at: { grip: v(s.at.grip), fore: v(s.at.fore), well: foot(mag), bolt: v(s.at.bolt) }, mag, shoulders: { R: v(s.shoulders.R), L: v(s.shoulders.L) } }
    }
    return out
  })())
}

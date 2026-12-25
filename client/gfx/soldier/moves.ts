/** Captured movement: small tracks made by tools/soldiers/motion.py, read between frames and mixed. */
import { NAMES, type Bone } from './bones.ts'
import { file } from '../../file.ts'

type Clip = { at: number; frames: number; rate?: number; speed?: number; time?: number }
/** Turns against the parent for each joint of the body, four numbers each, and where the hips are. */
export type Track = { q: Float32Array; hips: Float32Array }
export const LOOPS = ['stroll', 'stride', 'jog', 'run', 'dash'] as const
let bones: Bone[] = [], clips: Record<string, Clip> = {}, data = new Int16Array(0)
export let BODY: number[] = []
export const moves = (async () => {
  const b = await file('/soldiers/moves.bin', Infinity), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)))
  bones = head.bones; clips = head.clips; data = new Int16Array(b.slice(4 + n)); BODY = bones.map(b => NAMES.indexOf(b))
})()
export const track = (): Track => ({ q: new Float32Array(22 * 4), hips: new Float32Array(3) })
export const clip = (name: string) => clips[name]
export const long = (name: string) => { const c = clips[name]; return c ? (c.frames - 1) / (c.rate ?? 15) : 1 }

/** Reads a clip at a frame that may lie between two. `round` runs from the last one back into the first. */
export function read(name: string, frame: number, round: boolean, out: Track) {
  const c = clips[name]
  if (!c) { for (let i = 0; i < 22; i++) out.q.set([0, 0, 0, 1], i * 4); out.hips.set([0, 0.895, 0]); return out }
  const f = round ? ((frame % c.frames) + c.frames) % c.frames : Math.min(c.frames - 1, Math.max(0, frame)), a = Math.floor(f), k = f - a, b = round ? (a + 1) % c.frames : Math.min(c.frames - 1, a + 1), wide = 22 * 4 + 3
  const p = c.at + a * wide, r = c.at + b * wide
  for (let i = 0; i < 22; i++) {
    let dot = 0; for (let j = 0; j < 4; j++) dot += data[p + i * 4 + j] * data[r + i * 4 + j]
    const s = dot < 0 ? -k : k
    for (let j = 0; j < 4; j++) out.q[i * 4 + j] = (data[p + i * 4 + j] * (1 - k) + data[r + i * 4 + j] * s) / 32000
  }
  for (let j = 0; j < 3; j++) out.hips[j] = ((data[p + 88 + j] * (1 - k) + data[r + 88 + j] * k) * 2) / 32000
  return out
}
/** Moves `a` toward `b`. */
export function mixed(a: Track, b: Track, k: number) {
  for (let i = 0; i < 88; i += 4) {
    let dot = 0; for (let j = 0; j < 4; j++) dot += a.q[i + j] * b.q[i + j]
    const s = dot < 0 ? -k : k
    for (let j = 0; j < 4; j++) a.q[i + j] = a.q[i + j] * (1 - k) + b.q[i + j] * s
  }
  for (let j = 0; j < 3; j++) a.hips[j] += (b.hips[j] - a.hips[j]) * k
  return a
}
const now = track()
/** How far one full stride of each loop goes, in metres. */
const reach = (name: string) => { const c = clips[name]; return c ? c.speed! * c.time! : 2 }
const mixedOf = { a: 'stroll' as string, b: 'stride' as string, k: 0, long: 2 }
/** Walking and running at any speed. Returns the two loops it lies between, how far from one to the other, and how long the stride is. `phase` runs from 0 to 1 for a left and a right step. */
export function going(speed: number, phase: number, out: Track) {
  let i = 0
  while (i < LOOPS.length - 2 && speed > (clips[LOOPS[i + 1]]?.speed ?? 9)) i++
  const a = LOOPS[i], b = LOOPS[i + 1], sa = clips[a]?.speed ?? 1, sb = clips[b]?.speed ?? 2, k = Math.min(1, Math.max(0, (speed - sa) / (sb - sa)))
  read(a, phase * 32, true, out); mixed(out, read(b, phase * 32, true, now), k)
  mixedOf.a = a; mixedOf.b = b; mixedOf.k = k; mixedOf.long = reach(a) * (1 - k) + reach(b) * k
  return mixedOf
}

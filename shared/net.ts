/** What goes over the wire. Play is packed numbers, everything around it is JSON. */
import * as L from './layout.ts'
import type { Arsenal } from './arsenal.ts'
import type { Look } from './look.ts'

/** Goes up when an old page can no longer talk to the server. */
export const PROTOCOL = 20
export const TICK = 1 / 60

export type Input = 'pad' | 'mouse'
export type Queue = 'duel' | 'squad'
/** `gun` and `kit` are what they chose for their next life. What they hold right now is in `Seen`. */
export type Who = { seat: number; team: number; name: string; look: Look; gun: number; kit: number; pad: boolean; away: boolean; guest: boolean }
/** `hour` is the map as it looks at one hour, or '' for whichever chance picks. */
export type Setup = { map: string; hour: string; mode: number; limit: number; minutes: number }
export type LobbyState = { code: string; host: boolean; you: number; setup: Setup; people: { id: number; name: string; team: number; pad: boolean; host: boolean; look: Look; gun: number; kit: number }[] }
export type Result = { rating: number; change: number; queue: Queue } | null

export type ToServer =
  | { t: 'hello'; v: number; name: string; look: Look; gun: number; kit: number; pad: boolean; key?: string }
  | { t: 'quick'; mode: number } | { t: 'ranked'; queue: Queue; input: Input } | { t: 'leave' }
  | { t: 'host' } | { t: 'join'; code: string } | { t: 'setup'; setup: Partial<Setup> } | { t: 'side'; team: number } | { t: 'start' }
  | { t: 'gun'; gun: number; kit: number } | { t: 'ready' } | { t: 'me'; name: string; look: Look; pad: boolean } | { t: 'ping'; at: number } | { t: 'mark'; yaw: number; pitch: number; danger?: boolean }
export type ToClient =
  | { t: 'welcome'; key: string; name: string; account: boolean } | { t: 'old' } | { t: 'home'; why?: string }
  | { t: 'queue'; queue: Queue; input: Input; waiting: number; since: number }
  | { t: 'lobby'; lobby: LobbyState }
  /** `run` tells one match from the next, so a page that comes back knows whether it is still in the same one. */
  | { t: 'match'; run: number; key: string; seat: number; map: string; mode: number; limit: number; kind: 'casual' | 'ranked' | 'private' | 'range'; input: Input | null; warm: boolean; who: Who[] }
  | { t: 'who'; who: Who[] }
  /** `next` is in how many seconds everybody moves on, `then` what is played there, at which hour. */
  | { t: 'result'; winner: number; result: Result; next: number; then: { map: string; mode: number } | null }
  | { t: 'ready'; ready: number; of: number } | { t: 'pong'; at: number; online: number; modes: number[]; /** Where whoever asks most likely plays next. */ soon: string }
  | { t: 'mark'; by: number; x: number; y: number; z: number; danger: boolean }

/** A key nobody has: this move was made while its player was down. It does nothing, not even turn the body, should they be back in play when the server gets to it. */
export const IDLE = 1024
/** Puts a move where the rules read it. `f` and `o` are the record of whoever makes it. */
export function handOver(to: { u: Uint32Array; f: Float32Array }, c: Command, f: Float32Array, o = 0) {
  const { u, f: w } = to, idle = c.keys & IDLE
  u[0] = c.seq; u[1] = idle ? 0 : c.keys; w[2] = idle ? 0 : c.mx; w[3] = idle ? 0 : c.my; w[4] = idle ? f[o + P.yaw] : c.yaw; w[5] = idle ? f[o + P.pitch] : c.pitch; w[6] = c.view
}
/** Commands: kind 1, how many, then 20 bytes each. */
export type Command = { seq: number; keys: number; mx: number; my: number; yaw: number; pitch: number; view: number }
export function packCommands(list: readonly Command[]) {
  const d = new DataView(new ArrayBuffer(2 + list.length * 20))
  d.setUint8(0, 1); d.setUint8(1, list.length)
  list.forEach((c, i) => {
    const o = 2 + i * 20
    d.setUint32(o, c.seq, true); d.setUint16(o + 4, c.keys, true); d.setInt8(o + 6, Math.round(c.mx * 127)); d.setInt8(o + 7, Math.round(c.my * 127))
    d.setFloat32(o + 8, c.yaw, true); d.setFloat32(o + 12, c.pitch, true); d.setFloat32(o + 16, c.view, true)
  })
  return d.buffer
}
export function readCommands(b: ArrayBuffer | Uint8Array): Command[] | null {
  const d = b instanceof Uint8Array ? new DataView(b.buffer, b.byteOffset, b.byteLength) : new DataView(b)
  if (d.byteLength < 2 || d.getUint8(0) !== 1 || d.byteLength !== 2 + d.getUint8(1) * 20) return null
  const out: Command[] = []
  for (let o = 2; o < d.byteLength; o += 20) {
    const c = { seq: d.getUint32(o, true), keys: d.getUint16(o + 4, true) & 4095, mx: d.getInt8(o + 6) / 127, my: d.getInt8(o + 7) / 127, yaw: d.getFloat32(o + 8, true), pitch: d.getFloat32(o + 12, true), view: d.getFloat32(o + 16, true) }
    if (!Number.isFinite(c.yaw) || !Number.isFinite(c.pitch) || !Number.isFinite(c.view) || Math.abs(c.yaw) > 1e5) return null
    c.view = Math.max(0, c.view)
    out.push(c)
  }
  return out
}
/** The page rounds its sticks the same way before it plays ahead, so both sides walk the same way. */
export const roundStick = (x: number) => Math.round(Math.max(-1, Math.min(1, x)) * 127) / 127

/** Another player as others see them. */
export type Seen = {
  seat: number; alive: boolean; ground: boolean; wall: number; slide: boolean; jet: boolean; carry: boolean; work: boolean; safe: boolean; dummy: boolean
  /** The rope they ride, plus one, or 0. */
  zip: number
  x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number; h: number
  ads: number; sprint: number; reload: number; melee: number; nade: number; swap: number; gun: number; hp: number
  /** What is on the gun they hold. The pistol has nothing on it. */
  kit: number
  kills: number; deaths: number; assists: number; score: number; team: number; spawn: number; objA: number; objB: number
}
export type Happening = { kind: number; a: number; b: number; v: number; x: number; y: number; z: number; nx: number; ny: number; nz: number; /** The page has shown this hit of ours already. */ told?: boolean }
export type Snapshot = {
  /** `ack` is the last of our moves the server has made, `queued` how many wait there, and `owed` how many it still waits for: the others see us as many steps further on. */
  tick: number; ack: number; queued: number; owed: number
  /** The player's own record and the match, word for word. */
  own: Uint32Array; match: Uint32Array; seen: Seen[]; events: Happening[]; nades: { k: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }[]
}
const SEEN = 37, HAPPENING = 17, NADE = 10
const P = L.Player, q = (x: number) => Math.max(-32767, Math.min(32767, Math.round(x * 256))), b1 = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255)))
const gunTime = (n: number, whole: number) => (n > 0 ? Math.max(1, b1(1 - n / whole)) : 0)

/** Writes one player to `o` in `d`. */
function packSeen(d: DataView, o: number, f: Float32Array, u: Uint32Array, seat: number, arsenal: Arsenal) {
  const p = seat * L.PlayerWords, main = u[p + P.slot] === 0, gun = main ? u[p + P.main] : L.SIDEARM, kit = main ? u[p + P.kit] : 0, g = arsenal.of(gun, kit)
  d.setUint8(o, seat)
  d.setUint16(o + 1, u[p + P.alive] | (u[p + P.ground] << 1) | (u[p + P.wall] << 2) | (f[p + P.slide_t] > 0 ? 16 : 0) | (u[p + P.jet] << 5) | (u[p + P.carry] << 6) | (f[p + P.work] > 0 ? 128 : 0) | (f[p + P.safe_t] > 0 ? 256 : 0) | (u[p + P.dummy] << 9) | (u[p + P.team] << 10) | (u[p + P.zip] << 11), true)
  for (let i = 0; i < 3; i++) { d.setInt16(o + 3 + i * 2, q(f[p + P.x + i]), true); d.setInt8(o + 9 + i, Math.max(-127, Math.min(127, Math.round(f[p + P.vx + i] * 4)))) }
  const turn = (((f[p + P.yaw] + f[p + P.kick_y]) / (2 * Math.PI)) % 1 + 1) % 1
  d.setUint16(o + 12, Math.round(turn * 65535), true); d.setInt16(o + 14, Math.round((f[p + P.pitch] + f[p + P.kick_p]) * 10000), true); d.setUint8(o + 16, Math.round(f[p + P.height] * 100))
  d.setUint8(o + 17, b1(f[p + P.ads])); d.setUint8(o + 18, b1(f[p + P.sprint])); d.setUint8(o + 19, gunTime(f[p + P.reload_t], g[L.Gun.reload])); d.setUint8(o + 20, gunTime(f[p + P.melee_t], 0.62)); d.setUint8(o + 21, gunTime(f[p + P.nade_t], L.THROW)); d.setUint8(o + 22, gunTime(f[p + P.swap_t], g[L.Gun.raise]))
  d.setUint8(o + 23, gun); d.setUint8(o + 24, Math.ceil(Math.max(0, f[p + P.hp]))); d.setUint8(o + 25, Math.min(255, u[p + P.kills])); d.setUint8(o + 26, Math.min(255, u[p + P.deaths])); d.setUint8(o + 27, Math.min(255, u[p + P.assists]))
  d.setUint16(o + 28, Math.min(65535, u[p + P.score]), true); d.setUint8(o + 30, Math.min(255, Math.round(Math.max(0, f[p + P.spawn_t]) * 20)))
  d.setUint16(o + 31, Math.min(65535, u[p + P.obj_a]), true); d.setUint16(o + 33, Math.min(65535, u[p + P.obj_b]), true); d.setUint16(o + 35, kit, true)
}
/** What everybody hears alike: the match, copied as it is, and all who are in it. */
export function packAll(match: Uint8Array, f: Float32Array, u: Uint32Array, arsenal: Arsenal) {
  let n = 0; for (let i = 0; i < 8; i++) if (u[i * L.PlayerWords + P.active]) n++
  const all = new Uint8Array(match.length + n * SEEN), d = new DataView(all.buffer)
  all.set(match)
  for (let i = 0, o = match.length; i < 8; i++) if (u[i * L.PlayerWords + P.active]) { packSeen(d, o, f, u, i, arsenal); o += SEEN }
  return { all, n }
}
export function packHappening(f: Float32Array, u: Uint32Array, o: number) {
  const d = new DataView(new ArrayBuffer(HAPPENING))
  d.setUint8(0, u[o]); d.setUint8(1, u[o + 1]); d.setUint8(2, u[o + 2]); d.setUint16(3, u[o + 3], true)
  for (let i = 0; i < 6; i++) d.setInt16(5 + i * 2, q(f[o + 4 + i]), true)
  return new Uint8Array(d.buffer)
}
export function packNade(f: Float32Array, o: number, k: number) {
  const d = new DataView(new ArrayBuffer(NADE))
  d.setUint8(0, k)
  for (let i = 0; i < 3; i++) { d.setInt16(1 + i * 2, q(f[o + L.Proj.x + i]), true); d.setInt8(7 + i, Math.max(-127, Math.min(127, Math.round(f[o + L.Proj.vx + i] * 4)))) }
  return new Uint8Array(d.buffer)
}
/** The step in which the server makes our move `seq`, as far as `s` tells: there is one move for each step. */
export const due = (s: Snapshot, seq: number) => s.tick - s.owed + seq - s.ack
/** `own` is copied as it is. */
export function packSnapshot(tick: number, ack: number, queued: number, owed: number, own: Uint8Array, { all, n }: ReturnType<typeof packAll>, events: Uint8Array[], nades: Uint8Array[]) {
  const head = 16, out = new Uint8Array(head + own.length + all.length + events.length * HAPPENING + nades.length * NADE), d = new DataView(out.buffer)
  d.setUint8(0, 2); d.setUint8(1, n); d.setUint8(2, events.length); d.setUint8(3, nades.length); d.setUint32(4, tick, true); d.setUint32(8, ack, true); d.setUint8(12, Math.min(255, queued)); d.setUint8(13, owed)
  out.set(own, head); out.set(all, head + own.length)
  let o = head + own.length + all.length
  for (const p of events) { out.set(p, o); o += HAPPENING }
  for (const p of nades) { out.set(p, o); o += NADE }
  return out
}
export function readSnapshot(buf: ArrayBuffer): Snapshot {
  const d = new DataView(buf), ns = d.getUint8(1), ne = d.getUint8(2), nn = d.getUint8(3)
  let o = 16
  const own = new Uint32Array(buf.slice(o, (o += L.PlayerWords * 4))), match = new Uint32Array(buf.slice(o, (o += L.MatchWords * 4))), seen: Seen[] = [], events: Happening[] = [], nades: Snapshot['nades'] = []
  for (let i = 0; i < ns; i++, o += SEEN) {
    const f = d.getUint16(o + 1, true), at = (k: number) => d.getInt16(o + k, true) / 256, part = (k: number) => { const v = d.getUint8(o + k); return v ? v / 255 : -1 }
    seen.push({
      seat: d.getUint8(o), alive: !!(f & 1), ground: !!(f & 2), wall: (f >> 2) & 3, slide: !!(f & 16), jet: !!(f & 32), carry: !!(f & 64), work: !!(f & 128), safe: !!(f & 256), dummy: !!(f & 512), team: (f >> 10) & 1, zip: f >> 11,
      x: at(3), y: at(5), z: at(7), vx: d.getInt8(o + 9) / 4, vy: d.getInt8(o + 10) / 4, vz: d.getInt8(o + 11) / 4, yaw: (d.getUint16(o + 12, true) / 65535) * 2 * Math.PI, pitch: d.getInt16(o + 14, true) / 10000, h: d.getUint8(o + 16) / 100,
      ads: d.getUint8(o + 17) / 255, sprint: d.getUint8(o + 18) / 255, reload: part(19), melee: part(20), nade: part(21), swap: part(22), gun: d.getUint8(o + 23), hp: d.getUint8(o + 24),
      kills: d.getUint8(o + 25), deaths: d.getUint8(o + 26), assists: d.getUint8(o + 27), score: d.getUint16(o + 28, true), spawn: d.getUint8(o + 30) / 20, objA: d.getUint16(o + 31, true), objB: d.getUint16(o + 33, true), kit: d.getUint16(o + 35, true),
    })
  }
  for (let i = 0; i < ne; i++, o += HAPPENING) {
    const n = (k: number) => d.getInt16(o + 5 + k * 2, true) / 256
    events.push({ kind: d.getUint8(o), a: d.getUint8(o + 1), b: d.getUint8(o + 2), v: d.getUint16(o + 3, true), x: n(0), y: n(1), z: n(2), nx: n(3), ny: n(4), nz: n(5) })
  }
  for (let i = 0; i < nn; i++, o += NADE) nades.push({ k: d.getUint8(o), x: d.getInt16(o + 1, true) / 256, y: d.getInt16(o + 3, true) / 256, z: d.getInt16(o + 5, true) / 256, vx: d.getInt8(o + 7) / 4, vy: d.getInt8(o + 8) / 4, vz: d.getInt8(o + 9) / 4 })
  return { tick: d.getUint32(4, true), ack: d.getUint32(8, true), queued: d.getUint8(12), owed: d.getUint8(13), own, match, seen, events, nades }
}

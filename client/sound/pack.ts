/** Sounds come in packs: one file with an index in front. They stay as they came until somebody wants to hear them, for unpacked they take thirty times the room.
 *  Before a match `warm` unpacks whatever must not wait a moment; the rest is unpacked when it is first asked for, which takes a few thousandths of a second.
 *  They are Ogg Opus. For a browser that cannot decode that, such as Safari before 18.4, there is a second, larger copy as AAC. */
import { file, turn } from '../file.ts'
export const RATE = 48000
/** What every match needs, wherever it is. */
export const MATCH = ['moves', 'guns', 'hush', 'gear', 'game'] as const
const ALWAYS: readonly string[] = ['menu', ...MATCH, 'voice', 'van', 'red', 'crew', 'benny']
/** One recording: how loud it is, how long, and for a loop how much of it runs on past both ends. `n` says which of its takes it is. */
export type Take = { buffer: AudioBuffer; loud: number; secs: number; lead: number; n: number }
/** Something long, in pieces of a few seconds. Each begins `lead` seconds before its time. `at` says when piece `i` begins. */
export type Long = { loud: number; secs: number; many: number; lead: number; at(i: number): number; piece(i: number): Promise<AudioBuffer> }
type Row = [at: number, bytes: number, loud: number, secs: number, lead?: number]
type Cut = { loud: number; secs: number; pieces: [at: number, bytes: number][] }
type Raw = { name: string; n: number; row: Row; from: Source; take?: Take; coming?: Promise<Take>; kept?: boolean }
type Source = { bytes: ArrayBuffer; head: number; ahead: number }
/** A fiftieth of a second of nothing, as Ogg Opus: who can decode this gets the packs in it. */
const TRY = 'T2dnUwACAAAAAAAAAAAAAAAAAAAAAAIotXIBE09wdXNIZWFkAQE4AYC7AAAAAABPZ2dTAAAAAAAAAAAAAAAAAAABAAAASZW+VAEuT3B1c1RhZ3MGAAAAZmZtcGVnAQAAABQAAABlbmNvZGVyPUxhdmMgbGlib3B1c09nZ1MABPgEAAAAAAAAAAAAAAIAAADbWnPVAgcGCAvmOyOrYAgIrLMOxg=='
/** Samples in front of every Opus sound that are not part of it. The files do not say so, because Chromium would take them away twice and the crack of every shot with them. */
const AHEAD = 312
/** Before its time, for a decoder needs a moment to find its feet. */
const LEAD = 0.12
/** Nothing up high in these, so half the samples do. */
const DARK = /^(tail_|die_|hurt_|effort_|cheer_|laugh_|thunder_|blastfar|ears|ringing)/
/** Unpacked sounds that need not be there, kept in case they are wanted again: this many bytes. */
const SPARE = 6e6
/** Where the loudest moment is. */
const peak = (b: AudioBuffer) => b.getChannelData(0).reduce((m, v, i, x) => (Math.abs(v) > Math.abs(x[m]) ? i : m), 0)
const size = (t: Take) => t.buffer.length * t.buffer.numberOfChannels * 4

export class Bank {
  private all = new Map<string, Raw[]>(); private longs = new Map<string, Long>(); private names = new Map<string, string[]>(); private coming = new Map<string, Promise<void>>(); private bags = new Map<string, number[]>(); private spare: Raw[] = []
  // Decoding needs no permission to make noise, so it can start before the first press.
  private kitchens = new Map<number, OfflineAudioContext>(); private opus: Promise<boolean> | null = null
  private kitchen(rate = RATE) {
    let k = this.kitchens.get(rate)
    if (!k) {
      const Ctor = globalThis.OfflineAudioContext ?? (globalThis as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext
      try { k = new Ctor(2, 1, rate) } catch { k = new Ctor(2, 1, RATE) }
      this.kitchens.set(rate, k)
    }
    return k
  }

  /** Fetches a pack. Nothing in it is unpacked yet. */
  load(pack: string): Promise<void> {
    let p = this.coming.get(pack)
    if (!p) this.coming.set(pack, (p = this.fetch(pack).catch(() => { this.coming.delete(pack) })))
    return p
  }
  private async fetch(pack: string) {
    const kitchen = this.kitchen(), opus = await (this.opus ??= kitchen.decodeAudioData(Uint8Array.from(atob(TRY), c => c.charCodeAt(0)).buffer).then(b => b.length > 0, () => false)), url = `/sound/${opus ? '' : 'aac/'}${pack}.pack`, bytes = (await turn.of(url), await file(url)), n = new DataView(bytes).getUint32(0, true), index = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, n))) as Record<string, Row[] | Cut>
    const from: Source = { bytes, head: 4 + n, ahead: AHEAD }
    // AAC begins with some silence, and decoders do not agree on how much of it they take away. The sound without a name is a tick whose place is known.
    if (!opus) { const [at, n, tick] = (index[''] as Row[])[0]; from.ahead = peak(await kitchen.decodeAudioData(this.slice(from, at, n))) - tick; delete index[''] }
    for (const [name, x] of Object.entries(index)) if (Array.isArray(x)) this.all.set(name, x.map((row, n) => ({ name, n, row, from }))); else this.longs.set(name, this.long(from, x))
    this.names.set(pack, Object.keys(index))
  }
  private slice(s: Source, at: number, n: number) { return s.bytes.slice(s.head + at, s.head + at + n) }
  /** Only the sound itself, to the sample: else shots come late, and loops run out of step. */
  private async cook(s: Source, at: number, n: number, secs: number, rate = RATE) {
    const kitchen = this.kitchen(rate), whole = await kitchen.decodeAudioData(this.slice(s, at, n)), r = kitchen.sampleRate || rate, ahead = Math.round(s.ahead * r / RATE), len = Math.max(1, Math.round(secs * r)), b = kitchen.createBuffer(whole.numberOfChannels, len, r)
    const srcStart = Math.max(0, ahead), dstStart = Math.max(0, -ahead), copy = Math.min(whole.length - srcStart, len - dstStart)
    if (copy > 0) for (let i = 0; i < b.numberOfChannels; i++) b.copyToChannel(whole.getChannelData(i).subarray(srcStart, srcStart + copy), i, dstStart)
    return b
  }
  private long(from: Source, x: Cut): Long {
    const many = x.pieces.length, all = Math.round(x.secs * RATE), at = (i: number) => Math.round((i * all) / many) / RATE, { ahead } = from
    // A piece is megabytes, and to copy them takes up a good part of a picture in the middle of a match. So it is played as it comes, and what does not belong to it in front is passed over.
    return ahead < 0 ? { loud: x.loud, secs: x.secs, many, lead: LEAD, at, piece: i => this.cook(from, ...x.pieces[i], LEAD + at(i + 1) - at(i)) } : { loud: x.loud, secs: x.secs, many, lead: LEAD + ahead / RATE, at, piece: i => this.kitchen().decodeAudioData(this.slice(from, ...x.pieces[i])) }
  }
  private open(r: Raw): Promise<Take> {
    const [at, n, loud, secs, lead = 0] = r.row
    return (r.coming ??= this.cook(r.from, at, n, secs + 2 * lead, DARK.test(r.name) ? RATE / 2 : RATE).then(buffer => { r.take = { buffer, loud, secs, lead, n: r.n }; if (!r.kept) this.used(r); return r.take }).finally(() => { r.coming = undefined }))
  }
  /** Remembers what was heard last, and lets go of what was not heard for longest. */
  private used(r: Raw) {
    this.spare = this.spare.filter(x => x !== r && x.take && !x.kept); this.spare.push(r); let room = SPARE
    for (let i = this.spare.length - 1; i >= 0; i--) { room -= size(this.spare[i].take!); if (room < 0 && this.spare[i] !== r) this.spare[i].take = undefined }
  }
  /** Unpacks all of a pack that `need` says must be there when it is wanted. */
  async warm(pack: string, need: (name: string) => boolean) {
    await this.load(pack); const jobs = (this.names.get(pack) ?? []).filter(need).flatMap(n => this.all.get(n) ?? []); for (const r of jobs) r.kept = true
    const work = async () => { for (let r = jobs.shift(); r; r = jobs.shift()) if (!r.take) await this.open(r).catch(() => {}) }
    await Promise.all(Array.from({ length: 6 }, work))
  }
  /** Lets go of everything that was unpacked. */
  cool() { for (const l of this.all.values()) for (const r of l) { r.take = undefined; r.kept = false } this.spare = [] }

  has(name: string) { return this.all.has(name) || this.longs.has(name) }
  /** Forgets the packs of other places. */
  keep(packs: string[]) {
    const gone = new Set<string>()
    for (const [p, names] of this.names) if (!ALWAYS.includes(p) && !packs.includes(p)) {
      this.coming.delete(p); this.names.delete(p)
      for (const n of names) { gone.add(n); this.all.delete(n); this.longs.delete(n); this.bags.delete(n) }
    }
    if (gone.size) this.spare = this.spare.filter(r => { if (!gone.has(r.name)) return true; r.take = undefined; return false })
  }
  /** Something long, to be played a piece at a time. */
  piecewise(name: string) { return this.longs.get(name) }
  /** The next take of a sound, or the promise of it if it is still packed. All of them come round before one is heard again, and never the same one twice in a row. */
  next(name: string): Take | Promise<Take> | undefined {
    const l = this.all.get(name); if (!l) return
    let r = l[0]
    if (l.length > 1) {
      let bag = this.bags.get(name) ?? []; const last = bag[0] ?? -1
      if (bag.length < 2) { const order = l.map((_, i) => i).sort(() => Math.random() - 0.5); if (order[0] === last) order.push(order.shift()!); bag = [last, ...order] }
      bag.shift(); this.bags.set(name, bag); r = l[bag[0]]
    }
    if (!r.take) return this.open(r)
    if (!r.kept) this.used(r)
    return r.take
  }
}

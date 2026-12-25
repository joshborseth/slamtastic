/** Sounds come in packs: one file with an index in front. Everything in a pack is decoded when it arrives, so playing never waits.
 *  They are Ogg Opus. For a browser that cannot decode that, such as Safari before 18.4, there is a second, larger copy as AAC. */
import { file } from '../file.ts'
export const RATE = 48000
const ALWAYS = ['menu', 'game', 'voice']
/** One recording: how loud it is, how long, and for a loop how much of it runs on past both ends. */
export type Take = { buffer: AudioBuffer; loud: number; secs: number; lead: number }
type Row = [at: number, bytes: number, loud: number, secs: number, lead?: number]
/** A fiftieth of a second of nothing, as Ogg Opus: who can decode this gets the packs in it. */
const TRY = 'T2dnUwACAAAAAAAAAAAAAAAAAAAAAAIotXIBE09wdXNIZWFkAQE4AYC7AAAAAABPZ2dTAAAAAAAAAAAAAAAAAAABAAAASZW+VAEuT3B1c1RhZ3MGAAAAZmZtcGVnAQAAABQAAABlbmNvZGVyPUxhdmMgbGlib3B1c09nZ1MABPgEAAAAAAAAAAAAAAIAAADbWnPVAgcGCAvmOyOrYAgIrLMOxg=='
/** Samples in front of every Opus sound that are not part of it. The files do not say so, because Chromium would take them away twice and the crack of every shot with them. */
const AHEAD = 312
/** Where the loudest moment is. */
const peak = (b: AudioBuffer) => b.getChannelData(0).reduce((m, v, i, x) => (Math.abs(v) > Math.abs(x[m]) ? i : m), 0)

export class Bank {
  private takes = new Map<string, Take[]>(); private names = new Map<string, string[]>(); private coming = new Map<string, Promise<void>>(); private bags = new Map<string, number[]>()
  // Decoding needs no permission to make noise, so it can start before the first press.
  private kitchen: OfflineAudioContext | null = null; private opus: Promise<boolean> | null = null
  load(pack: string): Promise<void> {
    let p = this.coming.get(pack)
    if (!p) this.coming.set(pack, (p = this.fetch(pack).catch(() => { this.coming.delete(pack) })))
    return p
  }
  private async fetch(pack: string) {
    const kitchen = (this.kitchen ??= new OfflineAudioContext(2, 1, RATE)), opus = await (this.opus ??= kitchen.decodeAudioData(Uint8Array.from(atob(TRY), c => c.charCodeAt(0)).buffer).then(b => b.length > 0, () => false)), bytes = await file(`/sound/${opus ? '' : 'aac/'}${pack}.pack`), head = new DataView(bytes).getUint32(0, true), index = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, head))) as Record<string, Row[]>, from = 4 + head
    // AAC begins with some silence, and decoders do not agree on how much of it they take away. The sound without a name is a tick whose place is known.
    let ahead = AHEAD
    if (!opus) { const [at, n, tick] = index[''][0]; ahead = peak(await kitchen.decodeAudioData(bytes.slice(from + at, from + at + n))) - tick; delete index[''] }
    /** Only the sound itself, to the sample: else shots come late, and loops run out of step. */
    const cut = (b: AudioBuffer, length: number) => { const c = kitchen.createBuffer(b.numberOfChannels, length, RATE); for (let i = 0; i < b.numberOfChannels; i++) c.copyToChannel(b.getChannelData(i).subarray(Math.max(0, ahead)), i, Math.max(0, -ahead)); return c }
    for (const n of Object.keys(index)) this.takes.delete(n)
    const jobs = Object.entries(index).flatMap(([name, rows]) => rows.map(row => ({ name, row })))
    const cook = async () => {
      for (let j = jobs.shift(); j; j = jobs.shift()) {
        const [at, n, loud, secs, lead = 0] = j.row, { name } = j, whole = await kitchen.decodeAudioData(bytes.slice(from + at, from + at + n)), buffer = cut(whole, Math.round((secs + 2 * lead) * RATE))
        const l = this.takes.get(name); if (l) l.push({ buffer, loud, secs, lead }); else this.takes.set(name, [{ buffer, loud, secs, lead }])
      }
    }
    await Promise.all(Array.from({ length: 6 }, cook)); this.names.set(pack, Object.keys(index))
  }
  has(name: string) { return this.takes.has(name) }
  /** Forgets the packs of other places: decoded sound takes a lot of room. */
  keep(packs: string[]) { for (const [p, names] of this.names) if (!ALWAYS.includes(p) && !packs.includes(p)) { this.coming.delete(p); this.names.delete(p); for (const n of names) this.takes.delete(n) } }
  /** The next take of a sound. All of them come round before one is heard again, and never the same one twice in a row. */
  next(name: string): Take | undefined {
    const l = this.takes.get(name)
    if (!l) return
    if (l.length === 1) return l[0]
    let bag = this.bags.get(name) ?? []; const last = bag[0] ?? -1
    if (bag.length < 2) { const order = l.map((_, i) => i).sort(() => Math.random() - 0.5); if (order[0] === last) order.push(order.shift()!); bag = [last, ...order] }
    bag.shift(); this.bags.set(name, bag)
    return l[bag[0]]
  }
}

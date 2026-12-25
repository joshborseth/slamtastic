/** The rules from core/, loaded as WebAssembly, and room in their memory for the records they work on. */
import * as L from './layout.ts'
import { solidsOf, type GameMap } from './map.ts'

type Fn = (...a: number[]) => number
/** Maps as the rules packed them, so that only the first match on each takes the time. */
const PACKED = new WeakMap<GameMap, Uint32Array>()
export class Core {
  readonly mem: WebAssembly.Memory
  readonly call: Record<string, Fn>
  private constructor(instance: WebAssembly.Instance) {
    this.call = instance.exports as Record<string, Fn>
    this.mem = instance.exports.memory as unknown as WebAssembly.Memory
    this.call.__wasm_call_ctors?.()
  }
  static async load(bytes: BufferSource) {
    return Core.from(await WebAssembly.compile(bytes))
  }
  /** Each match gets its own copy of the rules' memory. */
  static async from(module: WebAssembly.Module) {
    return new Core(await WebAssembly.instantiate(module, {}))
  }
  /** The same at once. Browsers only allow this away from the main thread. */
  static now(module: WebAssembly.Module) { return new Core(new WebAssembly.Instance(module, {})) }
  /** Zeroed room for `words` words. */
  room(words: number) {
    const at = this.call.blood_alloc(words * 4, 16) >>> 0
    if (!at && words) throw new Error('out of memory')
    new Uint8Array(this.mem.buffer, at, words * 4).fill(0)
    return new Room(this, at, words)
  }
  /** Everything the rules know about a map, packed by the rules themselves. Goes into calls as `at, count`. */
  world(map: GameMap) {
    const known = PACKED.get(map)
    if (known) { const r = this.room(known.length); r.u.set(known); return Object.assign(r, { count: known.length }) }
    const list = solidsOf(map), g = map.ground, zips = map.zips ?? [], pack = this.call.slam_pack
    const solids = this.room(list.length * L.BrushWords), land = this.room(g?.h.length ?? 0), ropes = this.room(zips.length * 6), area = this.room(L.AreaWords)
    list.forEach((s, i) => { const o = i * L.BrushWords; solids.f.set([...s.a, ...s.b], o); solids.u.set([s.kind, s.flags], o + L.Brush.kind); solids.f[o + L.Brush.yaw] = s.yaw ?? 0 })
    if (g) land.f.set(g.h)
    zips.forEach((z, i) => ropes.f.set([...z.a, ...z.b], i * 6))
    area.f.set([...map.bounds, g?.x0 ?? 0, g?.z0 ?? 0, g?.step ?? 1]); area.u.set([g?.nx ?? 0, g?.nz ?? 0], L.Area.gnx); area.f[L.Area.water] = map.water ?? -1e4
    const from = [solids.at, list.length, land.at, land.words, ropes.at, ropes.words, area.at, 1], count = pack(...from, 0, 0) >>> 0, r = this.room(count)
    pack(...from, r.at, count)
    for (const x of [solids, land, ropes, area]) x.free()
    PACKED.set(map, r.u.slice())
    return Object.assign(r, { count })
  }
  spots(map: GameMap) {
    const r = this.room(map.spots.length * L.SpotWords)
    map.spots.forEach((s, i) => {
      r.u.set([s.kind, s.team], i * L.SpotWords)
      r.f.set([...s.at, s.yaw, ...s.size], i * L.SpotWords + 2)
    })
    return Object.assign(r, { count: map.spots.length })
  }
}
/** A piece of the rules' memory, seen as numbers with a point and as whole numbers. */
export class Room {
  private bf?: Float32Array; private bu?: Uint32Array
  constructor(private core: Core, readonly at: number, readonly words: number) {}
  free() { if (this.words) this.core.call.blood_free(this.at, this.words * 4) }
  get f() { return this.bf?.buffer === this.core.mem.buffer ? this.bf : (this.bf = new Float32Array(this.core.mem.buffer, this.at, this.words)) }
  get u() { return this.bu?.buffer === this.core.mem.buffer ? this.bu : (this.bu = new Uint32Array(this.core.mem.buffer, this.at, this.words)) }
}

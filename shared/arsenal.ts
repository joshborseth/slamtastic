/** What every gun can do with every kit on it, straight from the rules. Worked out once for each. */
import type { Core, Room } from './core.ts'
import * as L from './layout.ts'

export class Arsenal {
  private known = new Map<number, Float32Array>(); private room: Room
  constructor(private core: Core) { this.room = core.room(L.GunWords) }
  /** By the words of `L.Gun`, the whole numbers as floats too. */
  of(gun: number, kit = 0) {
    const key = kit * 16 + gun, had = this.known.get(key); if (had) return had
    this.core.call.slam_gun(gun, kit, this.room.at, 1)
    const { u, f } = this.room, out = Float32Array.from(u, (n, k) => (L.GunFloats.includes(k) ? f[k] : n)); this.known.set(key, out); return out
  }
}

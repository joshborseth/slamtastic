/** What every gun can do with every kit on it and in whatever hands, straight from the rules. Worked out once for each. */
import type { Core, Room } from './core.ts'
import * as L from './layout.ts'

/** By gun id, as in core/guns.blood. The last is no gun anybody can pick. */
export const GUN_NAMES = ['Ripsaw', 'Hornet', 'Verdict', 'Anvil', 'Sidekick', 'Breaker', 'Mauler', 'Kestrel', 'Stiletto', 'Benny']

export class Arsenal {
  private known = new Map<number, Float32Array>(); private room: Room
  constructor(private core: Core) { this.room = core.room(L.GunWords) }
  /** By the words of `L.Gun`, the whole numbers as floats too. */
  of(gun: number, kit = 0, perks = 0) {
    // Only these perks change anything about a gun.
    const know = perks & (L.PK_HANDS | L.PK_GUNG | L.PK_STEADY), key = know * 1048576 + kit * 16 + gun, had = this.known.get(key); if (had) return had
    this.core.call.slam_gun(gun, kit, know, this.room.at, 1)
    const { u, f } = this.room, out = Float32Array.from(u, (n, k) => (L.GunFloats.includes(k) ? f[k] : n)); this.known.set(key, out); return out
  }
}

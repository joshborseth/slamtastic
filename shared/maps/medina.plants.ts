/** What grows in Medina, what the years left on its walls, and what moves by itself. */
import type { Prop } from '../map.ts'
import { TRUNKS, VINE } from './stormbreak.dress.ts'
import type { Kit } from './stormbreak.kit.ts'
import { E, N, S, W } from './medina.goods.ts'
import { BALCONY, MID, rise, ROOF } from './medina.kit.ts'

export function plants(b: Kit) {
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, near = (x: number, by: number) => x + (rnd() * 2 - 1) * by
  const at = (name: string, x: number, y: number, z: number, yaw = near(0, 3), more: Partial<Prop> = {}) => { b.thing(name, x, y, z, yaw, more) }
  /** A palm, and its trunk in five pieces that lean as it does. */
  const palm = (kind: keyof typeof TRUNKS, x: number, z: number, y: number, yaw: number, size: number) => {
    at(kind, x, y, z, yaw, { size }); const c = Math.cos(yaw) * size, n = Math.sin(yaw) * size
    TRUNKS[kind].forEach(([dx, dz, r], i) => { b.round('timber', x + dx * c + dz * n, y + (i ? i * 0.8 * size : -0.3), z + dz * c - dx * n, r * size, i ? 0.8 * size : 0.8 * size + 0.3) })
  }
  const bed = (x0: number, z0: number, x1: number, z1: number, y: number, many: number, names: readonly string[], lo = 0.7, hi = 1.1) => { for (let i = 0; i < many; i++) at(names[Math.floor(rnd() * names.length)], x0 + rnd() * (x1 - x0), y - 0.06, z0 + rnd() * (z1 - z0), rnd() * 6.28, { size: lo + rnd() * (hi - lo) }) }
  const GREEN = ['broad_a', 'broad_b', 'fern', 'bloomer', 'yucca'] as const, DRY = ['grass_a', 'grass_b'] as const

  // The garden: three beds of palms, low green under them.
  palm('palm_c', -18.3, 7.8, MID + 0.86, 2.2, 0.86); palm('palm_a', -21, 15.2, MID + 0.86, 0.6, 0.95); palm('palm_b', -21, 17.1, MID + 0.86, 3.4, 0.9); palm('palm_b', -14, 18.7, MID + 0.72, 4.6, 1)
  bed(-19.1, 7.3, -17.3, 8.3, MID + 0.95, 7, GREEN, 0.6, 0.9); bed(-21.7, 14.8, -20.3, 17.4, MID + 0.95, 12, GREEN, 0.7, 1); bed(-15.1, 18.4, -12.9, 19, MID + 0.8, 8, GREEN, 0.6, 0.9)
  // Small trees in the corners of the square.
  for (const [x, z, y, size] of [[-6.6, -3.9, 1.05, 1.05], [6.6, -3.9, 1.05, 1.1], [-6.3, 3.8, 1, 0.95], [6.3, 3.8, 1, 1]] as const) { at('sapling', x, MID + y - 0.08, z, x * z, { size }); b.round('timber', x, MID + y - 0.1, z, 0.05, 1.3); bed(x - 0.55, z - 0.4, x + 0.55, z + 0.4, MID + y, 5, ['broad_b', 'fern', 'bloomer'], 0.5, 0.75) }
  // Date palms over the walls of both camps, the back alley and the town.
  for (const s of [-1, 1]) { palm('palm_a', s * 26.5, 18.9, MID - 0.05, s, 0.95); palm('palm_c', s * 34.2, -12.7, rise(-12.7) - 0.05, 2 + s, 0.9) }
  for (const [x, z, k] of [[-12, 23.6, 'palm_a'], [6, 24.4, 'palm_c'], [19, 23.4, 'palm_b'], [-26, 24, 'palm_c'], [30, 24.8, 'palm_a'], [38.4, 8, 'palm_c'], [-38.6, 3, 'palm_a'], [39, -9, 'palm_b'], [-38.8, -12, 'palm_c'], [44, 20, 'palm_a'], [-45, 22, 'palm_b']] as const) at(k, x, b.high(x, z) - 0.1, z, x * 7, { size: 1.05 + (x % 3) * 0.05 })

  // Bougainvillea over walls and roofs, vines in the shade.
  for (const [name, x, y, z, yaw, size] of [
    ['bloom_a', -8.2, 7.5, -5.94, S, 0.8], ['bloom_a', 13.2, 6.65, -5.94, S, 0.85], ['bloom_b', -20.2, 6.65, -5.94, S, 1.1], ['bloom_a', -10.2, BALCONY + 0.9, 6.46, N, 0.62], ['bloom_b', 9.9, BALCONY + 0.9, 6.46, N, 0.9], ['bloom_a', -16.6, 5.45, 4.16, S, 0.9],
    ['bloom_a', 17.6, 5.45, 7.34, N, 0.85], ['bloom_b', 25.66, 5.2, 16.8, E, 1.3], ['bloom_a', -25.66, 5.2, -12.6, W, 1], ['bloom_a', -24.94, 5.2, 17.2, E, 1.1], ['vine_a', 24.94, 5.2, 14.6, W, 1], ['bloom_a', 9.06, 5.45, 3, W, 0.6], ['vine_b', -8.94, 5.45, -1.6, E, 0.9],
    ['bloom_a', 3, 6.35, 20.94, N, 1.1], ['bloom_b', -19, 6.35, 20.94, N, 1.4], ['vine_a', 24, 6.3, 20.94, N, 1], ['bloom_a', -30.4, 6.35, 20.94, N, 1.1], ['bloom_a', 31, 6.35, 20.94, N, 1.1], ['vine_a', 34.94, 6.3, -4.6, W, 1], ['bloom_a', -34.94, 6.3, -4, E, 1.1], ['vine_b', 12, ROOF - 0.3, -12.6, W, 0.9], ['bloom_b', -12, ROOF + 0.9, -13, E, 1],
  ] as const) at(name, x, y, z, yaw, { size, ...name.startsWith('vine') && VINE })
  // Pots by the doors.
  for (const [x, z, y] of [[13.7, -5.7, MID], [-13.2, -5.7, MID], [20, -5.7, MID], [-20.1, -5.7, MID], [17.1, -14.6, 0], [-17.1, -14.6, 0], [10.4, 4.5, MID], [-10.4, 4.5, MID], [20.6, 7, MID], [13.6, 13.6, MID], [28.6, 9.4, MID], [-28.6, 9.2, MID], [8.4, 9, 2.4], [-8.4, 9, 2.4], [2, 9, 2.4], [-2, 9, 2.4]] as const) { b.thing('vase', x, y, z, x, { size: 1.35, solid: true }); at(['broad_a', 'yucca', 'broad_b', 'bloomer'][Math.abs(Math.round(x + z)) % 4], x, y + 0.5, z, x, { size: 0.6 }) }
  // Dry grass and dust where walls meet the ground.
  const foot = (x0: number, z0: number, x1: number, z1: number, every: number) => { const l = Math.hypot(x1 - x0, z1 - z0); for (let d = rnd() * every; d < l; d += every * (0.4 + rnd() * 1.2)) { const x = x0 + ((x1 - x0) * d) / l, z = z0 + ((z1 - z0) * d) / l; at(DRY[Math.floor(rnd() * 2)], x, rise(z) - 0.02, z, rnd() * 6.28, { size: 0.3 + rnd() * 0.3, tint: 0xd9b878 }) } }
  for (const s of [-1, 1]) { foot(s * 34.8, -20.6, s * 34.8, 20.8, 1.5); foot(s * 25.8, -14.8, s * 25.8, -4, 1.5); foot(s * 24.8, 12.6, s * 24.8, 20.6, 1.3); foot(s * 24.8, -14.8, s * 24.8, -6.2, 1.6); foot(s * 12.4, 3.4, s * 20.6, 3.4, 2) }
  foot(-34, -20.8, 34, -20.8, 1.7); foot(-34, 20.8, 34, 20.8, 1.3); foot(-8.6, 18.2, 8.6, 18.2, 1.6)

  // Years of rain and dust.
  for (const [kind, x, y, z, yaw, w, h] of [
    ['leak', -5.6, 6.2, -5.98, S, 1.6, 2], ['leak', 7.6, 6.2, -5.98, S, 1.2, 1.8], ['leak', -20.6, 3.8, -14.02, N, 1.4, 1.6], ['leak', 20.8, 3.8, -14.02, N, 1.4, 1.6], ['crack', -10, 3.6, 4.12, S, 1.6, 1.3], ['crack', 24.98, 3.8, -8, W, 1.8, 1.4], ['crack', -34.98, 3.4, 8, E, 2, 1.6], ['leak', 34.98, 4.6, 6.4, W, 1.6, 2.2], ['crack', 6.6, 3.4, 20.98, N, 1.8, 1.4], ['leak', -6, 4.8, 20.98, N, 1.6, 2.2],
  ] as const) b.decal(kind, x, y, z, yaw, w, h)
  for (const [x, y, z, yaw, kind] of [[-24.98, 2.9, -13.2, E, 0], [25, 2.9, -13.4, W, 1], [-9, 2.8, -5.7, E, 3], [11, 3, 20.98, N, 2], [-7.6, 3, 20.98, N, 4], [-8.62, 2.9, -13, W, 5]] as const) b.decal(`poster:${kind}`, x, y, z, yaw, 0.8, 1.1, { turn: Math.sin(x * 9) * 0.04 })
  for (const [x, z, w, h] of [[-0.6, -10, 3, 3], [-28, -1, 4, 3], [28.4, 1, 3.4, 3], [0, -15.2, 4, 2.2], [17, 5.8, 3, 2]] as const) b.decal('dirt', x, rise(z), z, x, w, h, { up: 1, fade: 0.5 })
  b.decal('oil', 1.2, 0, -15.6, 0.4, 1.8, 1.4, { up: 1 }).decal('puddle', 16.9, MID, 15.2, 0.5, 1.6, 1.1, { up: 1 }).decal('puddle', 2.6, MID, -2.4, 1.4, 1.2, 0.9, { up: 1 })

  // Smoke from the bakery and from the town, gulls over the sea, moths about the lamps.
  b.alive('smoke', 19.3, ROOF + 1.7, -12.4, { h: 7, r: 0.35, tint: 0xd8cbb8 }).alive('smoke', -44, 17, 34, { h: 16, r: 0.6, tint: 0xd8cbb8 }).alive('smoke', 52, 16, 26, { h: 16, r: 0.6, tint: 0xd8cbb8 })
  b.alive('gulls', -8, 19, -36, { r: 22, many: 9 }).alive('gulls', 16, 25, 10, { r: 15, many: 5 }); b.alive('moths', -16.5, 3.5, -10.5, { r: 0.8, many: 5 }).alive('moths', 0, 3.8, -10, { r: 0.8, many: 5 })
}

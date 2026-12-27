/** Everything that makes the place alive and is only for the eye: plants, lanterns, goods, gear, names. Nothing here stops a bullet, so nothing here is big enough to hide a soldier. */
import { solidsOf, type Prop, type V3 } from '../map.ts'
import { CLIP } from '../layout.ts'
import type { Kit } from './stormbreak.kit.ts'
import { DECK, height, YARD, TOWER } from './stormbreak.land.ts'
import { PIER } from './stormbreak.shore.ts'

const Y = YARD, D = DECK, N = 0, E = -Math.PI / 2, S = Math.PI, W = Math.PI / 2
/** Vines are a shade darker than their picture, which outshines whoever stands before it. */
export const VINE = { tint: 0xecd2ee }
/** For every 0.8 m of a palm: how far its trunk is off the root, and how thick. */
export const TRUNKS = {
  palm_a: [[0.03, 0.04, 0.22], [0.08, 0.08, 0.175], [0.18, 0.11, 0.155], [0.33, 0.115, 0.15], [0.51, 0.1, 0.145]],
  palm_b: [[0.03, 0.05, 0.2], [0.06, 0.1, 0.15], [0.12, 0.11, 0.135], [0.18, 0.07, 0.125], [0.25, 0, 0.12]],
  palm_c: [[0.05, 0.03, 0.25], [0.16, 0.06, 0.2], [0.35, 0.1, 0.175], [0.58, 0.115, 0.165], [0.86, 0.115, 0.16]],
} as const

export function dress(b: Kit) {
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, near = (x: number, by: number) => x + (rnd() * 2 - 1) * by
  const at = (name: string, x: number, y: number, z: number, yaw = 0, more: Partial<Prop> = {}) => { b.thing(name, x, y, z, yaw, more) }
  /** On the ground. */
  const on = (name: string, x: number, z: number, yaw = near(0, 3), more: Partial<Prop> = {}) => at(name, x, height(x, z) - 0.02, z, yaw, more)
  const solids = solidsOf({ solids: b.solids } as never).filter(s => !(s.flags & CLIP))
  /** Whether something solid stands here, a hand above the ground. */
  const taken = (x: number, z: number, y: number, gap: number) => solids.some(s => s.b[1] > y + 0.15 && s.a[1] < y + 0.8 && x > s.a[0] - gap && x < s.b[0] + gap && z > s.a[2] - gap && z < s.b[2] + gap)
  /** Strews plants over a patch of ground, away from walls and water, and not into the lighthouse. */
  const strew = (names: string[], x0: number, z0: number, x1: number, z1: number, many: number, [lo, hi]: [number, number], gap = 0.1, low = 0.9) => {
    for (let i = 0, tries = 0; i < many && tries < many * 6; tries++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), y = height(x, z)
      if (y < low || taken(x, z, y, gap) || Math.hypot(x - TOWER[0], z - TOWER[1]) < 4.6) continue
      at(names[Math.floor(rnd() * names.length)], x, y - 0.03, z, rnd() * 6.28, { size: lo + rnd() * (hi - lo), tilt: [near(0, 0.12), near(0, 0.12)] }); i++
    }
  }
  /** Plants along the foot of a wall. */
  const foot = (names: string[], x0: number, z0: number, x1: number, z1: number, every: number, size: [number, number], y?: number) => {
    const l = Math.hypot(x1 - x0, z1 - z0)
    for (let d = rnd() * every; d < l; d += every * (0.5 + rnd())) { const x = x0 + ((x1 - x0) * d) / l + near(0, 0.12), z = z0 + ((z1 - z0) * d) / l + near(0, 0.12); at(names[Math.floor(rnd() * names.length)], x, (y ?? height(x, z)) - 0.03, z, rnd() * 6.28, { size: size[0] + rnd() * (size[1] - size[0]) }) }
  }
  /** A lantern on a wall. `yaw` is the way the wall faces. */
  const lamp = (x: number, y: number, z: number, yaw: number, power = 1) => { at('sb_lamp', x, y, z, yaw); b.light(x + Math.sin(yaw) * 0.52, y - 0.32, z + Math.cos(yaw) * 0.52, [3.4 * power, 1.9 * power, 0.85 * power], 9, false, 0.5) }
  const post = (x: number, z: number, yaw: number, y = height(x, z)) => { at('sb_lamppost', x, y, z, yaw); b.light(x + Math.cos(yaw) * 0.42, y + 2.2, z - Math.sin(yaw) * 0.42, [3.4, 1.9, 0.85], 9, false, 0.5) }
  const GRASS = ['grass_a', 'grass_b', 'grass_a', 'grass_b'], LEAVES = ['broad_a', 'broad_b', 'fern', 'bloomer'], BUSH = ['shrub_a', 'shrub_c', 'pachira_c', 'banana_b']

  /** A palm's trunk in five pieces that lean as it does. */
  const trunk = (kind: keyof typeof TRUNKS, x: number, z: number, yaw: number, size: number) => TRUNKS[kind].forEach(([dx, dz, r], i) => { const c = Math.cos(yaw) * size, n = Math.sin(yaw) * size; b.round('timber', x + dx * c + dz * n, height(x, z) + (i ? i * 0.8 * size : -0.3), z + dz * c - dx * n, r * size, i ? 0.8 * size : 0.8 * size + 0.3) })
  // ---- Trees: where they stand between fights they are only crowns and thin trunks. ----
  at('flame', 6.2, Y + 0.5, 2.3, 0.4, { size: 0.88 })
  for (const [x, z, kind, yaw, size] of [
    [-21.6, -12.6, 'palm_c', 2.6, 0.95], [-25.4, -14.6, 'palm_a', 1.2, 1], [-30.4, -13.2, 'palm_a', 3.6, 1.05], [-30.6, 2.9, 'palm_b', 0.4, 1.1], [-21.9, 6.4, 'palm_b', 2, 1.1], [-22.4, 14.8, 'palm_a', 4.2, 1],
    [21.4, -11.2, 'palm_a', 1.9, 0.95], [26.8, -14.2, 'palm_c', 0.6, 0.92], [30.6, -13.4, 'palm_a', 5, 1.1], [22.2, 8.8, 'palm_b', 1, 1.05], [30.7, 3, 'palm_a', 2.8, 1], [26.4, 16.8, 'palm_c', 3.4, 0.9],
    [14.9, -14.2, 'palm_b', 2.4, 1], [-16.2, 20.4, 'palm_a', 5.4, 0.95], [15.8, 20.2, 'palm_b', 0.2, 1.05],
  ] as const) { on(kind, x, z, yaw, { size }); trunk(kind, x, z, yaw, size) }
  // The jungle behind the fort and at both sides.
  for (let i = 0; i < 74; i++) { const side = i % 3, x = side === 0 ? near(0, 60) : side === 1 ? -33 - rnd() * 26 : 33 + rnd() * 26, z = side === 0 ? 24.5 + rnd() * 30 : -8 + rnd() * 52; if (height(x, z) > 1.6) on(['palm_a', 'palm_b', 'palm_c'][i % 5 % 3], x, z, rnd() * 6.28, { size: 0.85 + rnd() * 0.5 }) }
  for (let i = 0; i < 120; i++) { const side = i % 3, x = side === 0 ? near(0, 44) : side === 1 ? -31.5 - rnd() * 16 : 31.5 + rnd() * 16, z = side === 0 ? 22 + rnd() * 16 : -10 + rnd() * 42; if (height(x, z) > 1.7) on(['banana_a', 'shrub_a', 'shrub_c', 'banana_a', 'pachira_c'][i % 5], x, z, rnd() * 6.28, { size: 1.3 + rnd() * 1.3 }) }

  /** A boulder: solid where one can walk up to it. */
  const rock = (name: string, x: number, y: number, z: number, yaw: number, size: number) => { const from = b.solids.length; b.thing(name, x, y, z, yaw, { size, solid: Math.abs(x) < 29.5 && z > -24 }); for (const s of b.solids.slice(from)) s.mat = 'cliff' }
  // ---- Rock: the cliffs behind the fort, and boulders in the surf. ----
  // The crags are open at the back: their face goes to the fort.
  for (const [x, y, z, yaw, size] of [
    [-9.6, 5.9, 24.3, S + 0.05, 1.05], [9.4, 5.6, 24.4, S - 0.04, 1.05], [-27.4, 2.2, 23.9, S - 0.05, 1.02], [27.6, 2.3, 23.6, S + 0.06, 1.02],
    [-34, 1.5, 11.6, W + 0.04, 1.04], [34, 1.5, 11.2, E - 0.05, 1.04], [-33.3, -0.8, -6.4, W + 0.14, 0.95], [33.3, -0.8, -6.8, E - 0.12, 0.95],
  ] as const) at('crag_a', x, y, z, yaw, { size, baked: true })
  // Rocks that stand free: two boulders on one another.
  for (const [name, x, y, z, yaw, stretch] of [
    ['rock_b', -19.6, 1.7, 13.4, 0.5, [1.25, 2.5, 1.6]], ['rock_a', -19.65, 4.5, 13.3, 2.2, [1.1, 1.7, 1.25]],
    ['rock_a', -18.9, 3.7, 20.6, 0.2, [1.9, 2.3, 1.3]], ['rock_b', -19, 7, 20.7, 1.7, [1.15, 2.3, 1.45]],
    ['rock_a', 18, 1.7, 20.2, 0.6, [1.6, 2.6, 1.35]], ['rock_b', 21.2, 1.7, 19.9, 1.4, [1.2, 2.7, 1.25]], ['rock_a', 19.7, 4.7, 20.2, 2.9, [2.3, 2.1, 1.3]],
    // And three that close the gaps between the crags.
    ['rock_b', -18.4, 5.6, 25, 0.9, [2.2, 3.4, 1.8]], ['rock_a', 0.2, 6.3, 24.7, 0.5, [1.8, 2.6, 1.6]], ['rock_a', 18.4, 5.4, 24.6, 2.4, [2.1, 3, 1.8]],
  ] as const) at(name, x, y, z, yaw, { stretch: [...stretch], baked: true })
  for (const [name, x, z, size, yaw] of [['rock_a', -27.6, -18.4, 1.3, 2], ['rock_b', -30.6, -20.2, 1.6, 1], ['rock_a', -9.4, -24.8, 1.5, 3], ['rock_b', 16.8, -25.2, 1.9, 0.4], ['rock_a', 29.2, -20.6, 1.5, 5], ['rock_c', 27.4, -18.6, 1.4, 1.2], ['rock_b', 33.6, -23, 2.2, 2.2], ['rock_a', -36, -24, 2.3, 0.7], ['rock_b', -33.6, -14.6, 1.9, 0.6], ['rock_a', -35.4, -18, 2.2, 1.9], ['rock_a', 33.8, -14.4, 1.8, 2.6], ['rock_b', 35.4, -18.4, 2.2, 0.2]] as const) rock(name, x, Math.max(height(x, z), -1.4) - 0.2, z, yaw, size)

  // ---- Vines and flowers over the old walls. ----
  for (const [name, x, y, z, yaw, size] of [
    ['bloom_a', -14, D + 0.1, 6.95, S, 1.15], ['vine_a', -8.7, D - 0.1, 6.95, S, 0.8], ['bloom_b', -3.7, D + 0.05, 6.95, S, 1.2], ['vine_b', 1.2, D + 0.05, 6.95, S, 1.3], ['vine_a', 8.4, D, 6.95, S, 1],
    ['bloom_a', 16.05, D, -5.6, E, 1.1], ['vine_a', 16.05, D, 6.4, E, 0.7], ['vine_a', -16.05, D, -7.4, W, 1], ['bloom_b', -16.05, D, 6.6, W, 1.2],
    ['vine_a', -12.6, 6.3, -8.15, N, 1.1], ['bloom_a', 2.4, 6.3, -8.15, N, 1.15], ['vine_b', 13.4, 6.3, -8.15, N, 1.4],
    ['vine_a', -14.6, 6.3, -9.72, S, 1], ['vine_a', 1.2, 6.25, -9.72, S, 1.15], ['bloom_b', 12.6, 6.25, -9.72, S, 1.4],
    ['bloom_a', -20.5, D, 0.4, W + S, 1], ['vine_a', -18.6, D, 6.6, E, 1.2], ['vine_a', 18.6, D, 8.3, W, 1.1], ['bloom_a', 20.5, D, -1.4, W, 0.9], ['vine_a', 18.6, D, -5, W, 1.2],
    ['vine_b', -3.65, 5.5, -5.6, E, 1.1], ['bloom_b', 3.65, 7.4, -5.4, W, 1.1], ['vine_b', 2.4, 5.6, 0.65, N, 1.2],
  ] as const) at(name, x, y, z, yaw, { size, ...name.startsWith('vine') && VINE })

  // ---- Green at the feet of walls and between the stones. ----
  foot([...GRASS, ...LEAVES], -15.7, -7.8, -8.6, -7.9, 0.8, [0.6, 1.1]); foot([...GRASS, ...LEAVES], -3.8, -7.9, 6.4, -7.9, 0.8, [0.6, 1.1]); foot([...GRASS, 'fern'], 10.4, -7.9, 15.8, -7.9, 0.7, [0.6, 1])
  foot([...GRASS, ...LEAVES], -15.8, -1.2, -15.8, -0.2, 0.5, [0.7, 1.1]); foot([...GRASS, 'fern'], 15.8, -7.4, 15.8, 0, 0.8, [0.6, 1]); foot(GRASS, -3.75, -6.1, -3.75, -5.1, 0.4, [0.6, 1]); foot([...GRASS, 'fern', 'broad_b'], 3.8, -6, 3.8, -2.5, 0.6, [0.6, 1])
  foot([...GRASS, 'fern'], -2.8, 0.8, 3.6, 0.8, 0.7, [0.5, 0.9]); foot(GRASS, -9.7, 6.8, -7.8, 6.8, 0.4, [0.6, 0.9]); foot([...GRASS, 'broad_a'], -4.7, 6.8, -2.6, 6.8, 0.5, [0.6, 1]); foot([...GRASS, 'fern'], 0.3, 6.8, 2.3, 6.8, 0.4, [0.6, 0.9])
  for (let i = 0; i < 11; i++) { const a = i * 0.571; at(LEAVES[i % 4], 6.2 + Math.cos(a) * near(0.78, 0.12), Y + 0.52, 2.3 + Math.sin(a) * near(0.78, 0.12), a, { size: near(0.85, 0.2) }) }
  for (let i = 0; i < 9; i++) { const a = i * 0.7; at(GRASS[i % 4], -8.2 + Math.cos(a) * 1.42, Y - 0.02, 2.7 + Math.sin(a) * 1.42, a, { size: near(0.8, 0.25) }) }
  // The gates and walls outside.
  foot([...GRASS, ...LEAVES], -20.6, -9.2, -20.6, -6, 0.6, [0.8, 1.3]); foot([...GRASS, ...BUSH], -18.8, -0.1, -18.8, 8.2, 0.7, [0.7, 1.1]); foot([...GRASS, ...LEAVES], 20.6, -1, 20.6, 0.2, 0.4, [0.8, 1.2]); foot([...GRASS, ...BUSH], 18.8, 6, 18.8, 10.2, 0.7, [0.7, 1.1]); foot([...GRASS, ...LEAVES], 18.8, -8.6, 18.8, -1.4, 0.7, [0.8, 1.2])
  strew(['fern', 'broad_a', 'bloomer', 'fern'], -31, -4, -19, 20, 26, [0.9, 1.4], 0.5); strew(['fern', 'broad_a', 'bloomer', 'fern'], 19, -5, 31, 20, 26, [0.9, 1.4], 0.5)
  strew(['fern', 'broad_a', 'broad_b', 'bloomer'], -15.5, 18.5, 15.5, 21, 26, [0.9, 1.5], 0.3, 6)
  // Lawns, long grass at the edges, and tufts on the beach that hold the sand.
  for (const s of [-1, 1]) {
    b.grow('grass', s * 25, 0, 7.5, 5200).grow('grass', s * 25, 13, 8, 5600).grow('meadow', s * 29.5, 8, 6, 1500).grow('meadow', s * 21.5, 6, 3.4, 700).grow('meadow', s * 30, -4, 4, 700)
    b.grow('grass', s * 10.5, 17.6, 5.6, 3200).grow('meadow', s * 9, 20.6, 4, 700).grow('meadow', s * 14, 19.6, 3, 420)
    b.grow('dune', s * 28, -11, 5, 260).grow('dune', s * 20.8, -11.5, 2.6, 90)
  }
  b.grow('grass', 0, -1, 16, 6000).grow('dune', -11, -10.6, 3, 90).grow('dune', 3, -10.4, 4, 110).grow('dune', 13, -10.6, 3.4, 90)
  b.grow('reeds', -28.5, -15.4, 2.2, 150).grow('reeds', -10.6, -13.4, 1.5, 60).grow('reeds', 26.6, -17, 2, 110).grow('reeds', 13.4, -13.4, 1.6, 70)

  // ---- Lanterns: a warm light wherever stone keeps the sun out. ----
  for (const x of [-13.8, -8.7, -3.7, 1.3]) lamp(x, 4.7, 6.98, S)
  for (const [x, z] of [[-13.4, 12.78], [-6.6, 12.78], [-0.4, 12.78], [5.2, 12.78], [14.2, 12.78]]) lamp(x, 4.75, z, S, 1.5)
  lamp(-16.08, 4.8, -6.4, W); lamp(-16.08, 4.8, -1.1, W); lamp(16.08, 4.8, -0.4, E); lamp(16.08, 4.8, 4.6, E, 0.8); lamp(-20.42, 4.9, -6.3, E); lamp(20.42, 4.9, -0.3, W); lamp(20.42, 4.9, 4.8, W)
  lamp(-2.88, 4.6, -1.6, W); lamp(-0.6, 4.6, -5.28, N); lamp(6.3, 4.8, -8.18, N); lamp(-9.3, 4.6, -8.18, N); lamp(10.8, 4.6, -9.62, S); lamp(-3.3, 8.9, 14.9, S)
  post(-24.6, 10.4, 0.6); post(-21.4, -9.6, 1.5); post(24.6, 13, 2.6); post(22.4, -8.2, 4); post(-8.8, 17.6, 0.2, D); post(8.6, 15.4, 2.8, D); post(-21.4, -13.4, 1.6, PIER); post(-10.7, -18.6, 1.6, PIER)
  // The sand of this place is pale, so its boulders are browner than the ones we found.
  for (const p of b.props) if (p.name === 'rock_a' || p.name === 'rock_b') p.tint ??= 0xb9cfe6
}
export type { V3 }

/** Where the modes happen on Medina, where people come in, and what they hide behind. */
import type { Kit } from './stormbreak.kit.ts'
import { half, HIGH, MID, part, put, rise } from './medina.kit.ts'

export function cover(b: Kit) {
  // The seafront: the guard's booth by the gate, baskets of sand across the road.
  put(b, 'booth', 'painted', 4.6, 0, -16.4, 7, 2.7, -14.1)
  put(b, 'hesco', 'canvas', -7.8, 0, -21, -6, 3, -18.4); put(b, 'hesco', 'canvas', 5.4, 0, -21, 7.6, 1.15, -19.6);
  for (const s of [-1, 1]) {
    const h = half(b, s)
    // A kiosk and a counter for fish by the sea.
    h.stall(15.6, 18.2, -18.8, -16.6, 0, 2.3); h.block('counter', 'planks', 10.6, 12.6, -20.9, -19.8, 0, 1.1);
  }
  part(b, 'seafront')
}

export function places(b: Kit) {
  for (const s of [-1, 1]) {
    const team = s < 0 ? 0 : 1, yaw = (s * Math.PI) / 2
    const come = (x: number, z: number, turn = 0, kind = 1) => b.spawn(team, s * x, z, yaw + s * turn, rise(z) + 0.02, kind)
    for (const [x, z, turn] of [[33.4, -18.6, 0], [33.4, -15.6, 0], [30, -17.2, 0], [33.6, -5, 0], [33.6, -2.2, 0], [33.6, 0.8, 0], [33.4, 9.8, 0], [33.4, 13, 0], [31.4, 17.6, 0]] as const) come(x, z, turn)
    // Defenders of a round come in nearer to the embassy, and nearer to both sites than those who attack.
    for (const z of s < 0 ? [-5.2, -3.1, -1, 1.1] : [-3.8, -1.7, 0.4, 2.3]) come(s < 0 ? 33.6 : 31, z, 0, 6)
    // Quiet corners further in for Team Deathmatch respawns behind an advancing front.
    for (const [x, z, turn] of [[23.2, -13, 0], [23.2, 2.8, 0], [23.4, 16.5, -0.3], [17.2, 19.6, 0], [23.6, -17.4, 0], [23.4, -8.2, 0], [28.4, 18.6, -0.2]] as const) come(x, z, turn, 8)
  }
  b.spawn(2, -11, 19.6, -Math.PI / 2, MID + 0.02); b.spawn(2, 11, 19.6, Math.PI / 2, MID + 0.02); b.spawn(2, -20, -20, -Math.PI / 2, 0.02); b.spawn(2, 20, -20, Math.PI / 2, 0.02)
  // Both sides are as soon at every hill as the other one, or it falls to whoever lives nearer: in the houses it was four fifths of the time. The markets have five ways in.
  // The Checkpoint's lies a metre to the east, since the guard's booth takes up that side.
  // The second hill is played more often than the last three. The west end is better at its own market than the east end is, so the eastern one is the second and the western one lies a step further in: before, that end won 80 matches of 129. The Fountain's and the Embassy's a metre to the east make up for the rest.
  b.spot(2, 0, [1.1, MID, -0.6], [4.6, 3, 3.6]).spot(2, 0, [12.6, MID, -1], [3, 3, 4.4]).spot(2, 0, [0.9, HIGH, 13.6], [4.1, 3, 3.7]).spot(2, 0, [-11.4, MID, -1], [3, 3, 4.4]).spot(2, 0, [1, 0, -17.4], [5.4, 3, 3])
  // The two places of a round lie about 20 m from each other. With 31 m between them nobody who holds one can help at the other, and the attackers win nine rounds of ten.
  b.spot(3, 0, [16.5, MID, -10], [2.4, 2.6, 2.4]).spot(3, 1, [6.5, HIGH, 13.4], [2, 2.6, 2.8])
  b.spot(9, 0, [0, MID, -0.6], [4.6, 2.8, 3.6]).spot(9, 1, [16.5, MID, -10], [3.9, 2.8, 3.4])
  // Both goals lie in the open yard behind the markets. In the narrow way beside the back alley the western one was so easy to keep shut that its side won 191 matches of 321.
  b.spot(4, 0, [-19.4, MID, 5.6], [1.8, 2.4, 1.8]).spot(4, 1, [21.4, MID, 6], [1.8, 2.4, 1.8])
  b.spot(5, 2, [0, MID + 1, 3.2])
}

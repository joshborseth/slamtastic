/** The fort: walls, gates, the gallery under the battery, the lighthouse, and the yard with its ruined chapel. */
import { SMOOTH } from '../layout.ts'
import type { Kit } from './stormbreak.kit.ts'
import { DECK, YARD } from './stormbreak.land.ts'

/** Where the lighthouse stands. */
export const TOWER = [0.8, 17.6] as const
const WALL = 6.2, D = DECK, Y = YARD
/** Even gaps along a parapet. */
const teeth = (a0: number, a1: number, solid: number, gap: number) => { const out: [number, number][] = []; for (let a = a0 + solid; a + gap < a1 - solid * 0.5; a += solid + gap) out.push([a, a + gap]); return out }

export function fort(b: Kit) {
  // The sea wall, with a breach and a water gate.
  b.wall('fort', 'x', -9.6, -8.2, -18.5, -8.2, -1.2, WALL, [], { style: 'sea' })
  b.wall('fort', 'x', -9.6, -8.2, -4.2, 18.5, -1.2, WALL, [{ a0: 7, a1: 10, y0: 1.3, y1: 5, arch: 1.1 }], { style: 'sea' })
  b.block('fort', -8.2, -1, -9.5, -7.45, 4.5, -8.3); b.block('fort', -4.95, -1, -9.5, -4.2, 3.7, -8.3)
  b.made('breach', { x0: -8.2, x1: -4.2, z0: -9.6, z1: -8.2 })
  // The rope from the lighthouse to the pier passes between these two.
  b.parapet('x', -9.6, -9.2, -16.1, -14.7, WALL, 0.35, 1.15, []); b.parapet('x', -9.6, -9.2, -12.2, -8.5, WALL, 0.35, 1.15, teeth(-12.2, -8.5, 1.4, 0.9))
  b.parapet('x', -9.6, -9.2, -4, 15.2, WALL, 0.35, 1.15, teeth(-4, 15.2, 1.4, 0.9))
  bastion(b, -20, -16.1, -12.8, -1); bastion(b, 15.2, 18.5, -11.7, 1)

  // The west and east walls, wide enough to walk on, with a gatehouse each and a postern into the gallery.
  for (const s of [-1, 1]) {
    const x = (a: number, c: number) => (s < 0 ? [-c, -a] : [a, c]) as [number, number], gate = s < 0 ? [-5.5, -2] : [0.5, 4], back = s < 0 ? [8.6, 10.8] : [10.6, 12.8], house = [gate[0] - 1.7, gate[1] + 1.7]
    const hole = { a0: gate[0], a1: gate[1], y0: Y, y1: 5.7, arch: 1.35 }
    b.wall('fort', 'z', ...x(16.1, 18.5), -8.2, 14.2, 0.5, D, [hole, { a0: back[0], a1: back[1], y0: Y, y1: 5, arch: 0.9 }], { style: 'walk' })
    b.wall('fort', 'z', ...x(18.5, 20.4), house[0], house[1], 0.5, D, [hole], { style: 'gate' })
    b.parapet('z', ...x(18.1, 18.5), s < 0 ? -9.2 : -9.6, house[0], D, 0.35, 1.15, []); b.parapet('z', ...x(18.1, 18.5), house[1], 14.2, D, 0.35, 1.15, teeth(house[1], 14.2, 1.3, 0.9))
    // The gatehouse opens toward the ring: a place to leap from.
    b.parapet('z', ...x(20, 20.4), house[0], house[1], D, 0, 1.15, [[gate[0] + 0.55, gate[1] - 0.55]])
    for (const z of [house[0], house[1] - 0.4]) b.parapet('x', z, z + 0.4, ...x(18.5, 20), D, 0.35, 1.15, [])
  }

  // The gallery: a vaulted passage under the battery, open to the yard through four arches. Part of its roof has come down.
  const arch = (x: number) => ({ a0: x - 1.35, a1: x + 1.35, y0: Y, y1: 5.35, arch: 1.35 })
  b.wall('fort', 'x', 7, 8.2, -16.1, 16.1, 0.5, 5.9, [-11.2, -6.2, -1.2, 3.8].map(arch), { style: 'arcade' })
  b.wall('fort', 'x', 12.8, 14.2, -16.1, 16.1, 0.5, 5.9, [], { style: 'inner' })
  b.floor('fort', -16.1, 5.9, 7, 8.6, D, 14.2, 'vault'); b.floor('fort', 12.2, 5.9, 7, 16.1, D, 14.2, 'vault')
  b.floor('fort', 8.6, 5.9, 7, 12.2, D, 8.2, 'edge'); b.floor('fort', 8.6, 5.9, 12.8, 12.2, D, 14.2, 'edge')
  b.block('fort', 6.5, Y, 8.2, 7, 5.9, 10.3); b.made('spur', { x0: 6.5, x1: 7, z0: 8.2, z1: 10.3 })

  // Ways up from the yard.
  b.steps('fort', 3, -16.1, Y, 0, -14.3, D, 7, { solid: true, style: 'west' })
  b.steps('fort', 1, 7.6, Y, 5.3, 14.6, D, 7, { solid: true, style: 'east' })
  b.floor('fort', 14.6, 0.5, 5.3, 16.1, D, 7, 'landing')
  b.steps('fort', 2, 16.6, 2.6, 14.9, 23, D, 18.1, { solid: true, style: 'hill' })

  // The battery's parapet, with a gap for each gun.
  b.parapet('x', 7, 7.8, -14.3, 7.6, D, 0.4, 1.25, [-11, -5.5, 0, 5.5].map(x => [x - 0.65, x + 0.65]))
  b.parapet('x', 7, 7.4, 7.6, 14.4, D, 0.35, 1.05, [])

  tower(b)
  chapel(b)
}

/** A corner of the fort that stands out into the beach, so nobody looks along the whole shore. A sentry box sits on its outer edge. */
function bastion(b: Kit, x0: number, x1: number, z0: number, s: 1 | -1) {
  const z1 = -9.6, out = s < 0 ? x0 : x1
  b.block('fort', x0, -1.2, z0, x1, WALL, z1, SMOOTH); b.made('bastion', { x0, x1, z0, z1, top: WALL, side: s })
  b.parapet('x', z0, z0 + 0.4, x0 + (s < 0 ? 0.9 : 0), x1 - (s > 0 ? 0.9 : 0), WALL, 0.35, 1.15, [[(x0 + x1) / 2 - 0.45, (x0 + x1) / 2 + 0.45]])
  b.parapet('z', out - (s > 0 ? 0.4 : 0), out + (s < 0 ? 0.4 : 0), z0 + 0.9, z1, WALL, 0.35, 1.15, []); b.parapet('z', s < 0 ? x1 - 0.4 : x0, s < 0 ? x1 : x0 + 0.4, z0 + 0.4, z1, WALL, 0.35, 1.15, [])
  b.round('whitewash', out, 4.6, z0, 1, 4.7)
}

function tower(b: Kit) {
  const [x, z] = TOWER, seg = Math.PI / 6
  for (let i = 0; i < 12; i++) {
    const a = i * seg, r = 3.95, w = 2 * r * Math.tan(seg / 2) + 0.28, door = i === 0 || i === 6 || i === 9
    const put = (y0: number, y1: number, r0: number, d: number, width: number) => b.turned('fort', x + Math.cos(a) * r0, y0, z + Math.sin(a) * r0, d, y1 - y0, width, -a, SMOOTH)
    if (door) put(9.2, 10, r, 1.1, w); else put(5.6, 10, r, 1.1, w)
    // The terrace on top: a ring of stone with every second piece cut low. The rope leaves to the north.
    if (i !== 9) put(10.6, i % 2 ? 11.65 : 11, 4.3, 0.4, 2 * 4.3 * Math.tan(seg / 2) + 0.1)
  }
  b.round('fort', x, 10, z, 4.5, 0.6)
  b.round('whitewash', x, 10.6, z, 1.95, 10)
  b.made('tower', { x, z })
}

function chapel(b: Kit) {
  const top = 5.7, T = 0.7
  b.wall('fort', 'z', -3.6, -3.6 + T, -6, 0.6, 1.8, top, [{ a0: -5, a1: -3, y0: Y, y1: 4.9, arch: 1 }], { style: 'chapel' })
  b.wall('fort', 'z', 3.6 - T, 3.6, -6, 0.6, 1.8, top, [{ a0: -2.3, a1: -0.3, y0: Y, y1: 4.9, arch: 1 }], { style: 'chapel' })
  b.wall('fort', 'x', -6, -6 + T, -3.6 + T, 3.6 - T, 1.8, top, [{ a0: 0.6, a1: 2.6, y0: Y, y1: 4.9, arch: 1 }], { style: 'chapel' })
  b.wall('fort', 'x', 0.6 - T, 0.6, -3.6 + T, 3.6 - T, 1.8, top, [{ a0: -2.5, a1: -0.5, y0: Y, y1: 4.9, arch: 1 }], { style: 'chapel' })
  // The west wall carries the bells, high enough that the two gatehouses do not see each other. The east wall still has one tall window.
  b.wall('whitewash', 'z', -3.6, -3.6 + T, -5.4, 0, top, 8.6, [{ a0: -3.8, a1: -2.95, y0: 6.8, y1: 8.1, arch: 0.42 }, { a0: -2.45, a1: -1.6, y0: 6.8, y1: 8.1, arch: 0.42 }], { style: 'gable' })
  b.wall('fort', 'z', 3.6 - T, 3.6, -6, -2.4, top, 7.9, [{ a0: -4.8, a1: -3.7, y0: 6, y1: 7.35, arch: 0.55 }], { style: 'tall' })
  // What is left of the upper floor.
  b.floor('planks', -3.6 + T, 5.45, -6 + T, 0.2, top, -2.6, 'loft')
}

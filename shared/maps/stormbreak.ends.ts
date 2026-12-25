/** The two ends where teams come in: an army camp on the landing beach, and a fishing village. And what keeps everyone inside. */
import { SMOOTH } from '../layout.ts'
import type { Kit } from './stormbreak.kit.ts'

export function ends(b: Kit) {
  camp(b); village(b)
  // The cliffs behind the fort, and rock walls at both sides.
  b.block('cliff', -18.5, 4, 21.4, 18.5, 15, 24, SMOOTH); b.made('cliff', { side: 'south' })
  b.block('cliff', -31, -2, 21.4, -18.5, 12, 24, SMOOTH); b.block('cliff', 18.5, -2, 21.4, 31, 12, 24, SMOOTH)
  b.turned('cliff', -19.6, 2, 13.4, 2.4, 5.4, 4.4, 0.5, SMOOTH); b.turned('cliff', -18.9, 4, 20.6, 4.2, 6, 2.6, 0.2, SMOOTH)
  b.turned('cliff', 19.6, 2, 20, 6.5, 6.5, 2.6, -0.1, SMOOTH)
  b.clip(-33, -8, -26, -31, 26, 26); b.clip(31, -8, -26, 33, 26, 26); b.clip(-33, -8, -25, 33, 26, -23.4); b.clip(-33, 11.5, 21.4, 33, 26, 26)
}

/** Vanguard's camp. */
function camp(b: Kit) {
  // The mess tent: walk through it from end to end.
  b.block('canvas', -29.6, 2, 4, -29.3, 4.4, 9.4, SMOOTH); b.block('canvas', -25.5, 2, 4, -25.2, 4.4, 9.4, SMOOTH)
  b.slope('canvas', 1, -30, 4.4, 3.8, -27.4, 5.9, 9.6); b.slope('canvas', 2, -27.4, 4.4, 3.8, -24.8, 5.9, 9.6)
  b.made('tent', { x0: -30, x1: -24.8, z0: 3.8, z1: 9.6, y: 2.5, eave: 4.4, top: 5.9 })
}

/** Redline's village. */
function village(b: Kit) {
  // A house on stilts, with a porch toward the fort. One can walk under it.
  const F = 4.75, x0 = 25, x1 = 30.2, z0 = 4.6, z1 = 9.6
  b.floor('timber', x0 - 1.6, F - 0.2, z0, x1, F, z1, 'house')
  const w = (along: 'x' | 'z', p0: number, a0: number, a1: number, holes: { a0: number; a1: number; y0: number; y1: number }[]) => b.wall('peeling', along, p0, p0 + 0.18, a0, a1, F, 7.2, holes, { style: 'house' })
  w('z', x0, z0, z1, [{ a0: 5.4, a1: 6.9, y0: F, y1: 6.9 }, { a0: 7.8, a1: 9, y0: 5.7, y1: 6.7 }]); w('z', x1 - 0.18, z0, z1, [])
  w('x', z0, x0 + 0.18, x1 - 0.18, [{ a0: 26.8, a1: 28.4, y0: 5.7, y1: 6.8 }]); w('x', z1 - 0.18, x0 + 0.18, x1 - 0.18, [{ a0: 28, a1: 29.4, y0: F, y1: 6.9 }])
  b.slope('rust', 1, x0 - 2, 7.2, z0 - 0.5, 27.4, 8.5, z1 + 0.5); b.slope('rust', 2, 27.4, 7.2, z0 - 0.5, x1 + 0.4, 8.5, z1 + 0.5)
  for (const x of [x0 - 1.4, 27.4, x1 - 0.3]) for (const z of [z0 + 0.2, z1 - 0.2]) b.round('timber', x, 1.5, z, 0.16, F - 1.7)
  b.steps('timber', 4, x0 - 1.5, 2.45, z1, x0 - 0.1, F, z1 + 3.9, { style: 'porch' })
  b.made('stilthouse', { x0, x1, z0, z1, floor: F, porch: 1.6 })
}

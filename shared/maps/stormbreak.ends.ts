/** The two ends where teams come in: an army camp on the landing beach, and a fishing village. And what keeps everyone inside. */
import { CLIP } from '../layout.ts'
import rim from './stormbreak.rim.json'
import type { Kit } from './stormbreak.kit.ts'

/** Rocks that stand free at the back, one boulder on another, in turned layers: x, z, width, depth, foot, top, yaw. Their pictures are placed in dress. */
const BOULDERS = [
  [-19.5, 13.52, 3.15, 2.54, 1.5, 3.7, 1.56],
  [-20.27, 12.06, 1.43, 1.07, 1.5, 3.7, 2.73],
  [-19.57, 13.32, 2.78, 2.3, 3.7, 4.7, 1.53],
  [-20.21, 11.89, 1.57, 0.79, 3.7, 4.6, 2.77],
  [-19.69, 13.35, 2.7, 1.85, 4.7, 5.8, 1.11],
  [-19.7, 13.21, 2.06, 2.28, 5.8, 6.7, 2.69],
  [-19.75, 12.94, 1.71, 1.81, 6.7, 7.4, 2.72],
  [-18.94, 20.54, 3.01, 2.74, 3.5, 5.1, 2.42],
  [-20.49, 20.07, 1.61, 0.87, 3.5, 5.1, 0.4],
  [-18.82, 20.63, 3.18, 2.83, 5.1, 6.2, 0.65],
  [-18.35, 20.67, 2.79, 1.95, 6.2, 7.1, 0.5],
  [-18.86, 20.68, 3.19, 2.08, 7.1, 8.2, 3.04],
  [-18.93, 20.63, 2.75, 2.26, 8.2, 9.2, 2.73],
  [-19.12, 20.87, 2.68, 1.52, 9.2, 10.1, 0.32],
  [19.43, 20.05, 6.47, 1.89, 1.5, 3.1, 0.05],
  [18.01, 20.18, 2.45, 2.63, 1.5, 4.1, 1.21],
  [19.24, 20.05, 5.5, 2.04, 3.1, 4.1, 0.1],
  [18.24, 20.08, 2.53, 2.61, 4.1, 5.1, 2.64],
  [21.24, 19.97, 1.92, 2.36, 4.1, 5.1, 0.57],
  [19.41, 20.18, 4.14, 2.41, 5.1, 6.1, 2.88],
  [21.4, 21.01, 1.01, 1.8, 5.1, 6.1, 0.52],
  [19.71, 20.18, 3.72, 2.57, 6.1, 7.1, 3.08],
  [19.08, 19.99, 3.52, 2.03, 7.1, 8, 2.93],
  [18.33, 19.73, 1.54, 0.92, 8, 8.6, 2.67],
]

export function ends(b: Kit) {
  camp(b); village(b)
  // The cliffs behind the fort and at both sides stop bodies right where their rock is drawn, and the sky above them does as well. In the north it is a line of floats.
  b.made('cliff', { side: 'south' })
  for (const [x, z, long, yaw] of rim) b.askew('cliff', x / 100, -8, z / 100, long / 100, 26, 2, yaw / 1000, { hidden: true, flags: CLIP })
  b.clip(-36, -8, -25.4, 36, 26, -23.4)
  for (const [x, z, w, d, y0, y1, yaw] of BOULDERS) b.turned('cliff', x, y0, z, w, y1 - y0, d, yaw)
}

/** Vanguard's camp. */
function camp(b: Kit) {
  // The mess tent: walk through it from end to end.
  b.block('canvas', -29.45, 2, 4, -29.3, 4.4, 9.4); b.block('canvas', -25.5, 2, 4, -25.35, 4.4, 9.4)
  // The roof in narrow strips: a slope is solid down to its foot, and there is room for a head under the ridge.
  for (let i = 0; i < 5; i++) { const y = 4.4 + i * 0.3; b.slope('canvas', 1, -30 + i * 0.52, y, 3.8, -29.48 + i * 0.52, y + 0.3, 9.6); b.slope('canvas', 2, -25.32 - i * 0.52, y, 3.8, -24.8 - i * 0.52, y + 0.3, 9.6) }
  // The canvas hangs a little outside the poles: nobody walks with his head in it.
  b.clip(-30.05, 2, 3.8, -29.45, 9, 9.6); b.clip(-25.35, 2, 3.8, -24.75, 9, 9.6); b.clip(-29.45, 5.6, 3.8, -25.35, 9, 9.6)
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

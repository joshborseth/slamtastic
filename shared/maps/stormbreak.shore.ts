/** The shore: a pier with a hut on it, a wrecked ship to run through, and a boathouse in the cove. */
import { SMOOTH } from '../layout.ts'
import type { Kit } from './stormbreak.kit.ts'

/** The wreck's mast, and the height of its crow's nest. */
export const MAST = [3.4, -17.4] as const, NEST = 8.4
export const PIER = 1.7

export function shore(b: Kit) {
  pier(b); wreck(b); boathouse(b)
}

function pier(b: Kit) {
  const P = PIER, deck = (x0: number, z0: number, x1: number, z1: number, along: 'x' | 'z') => { b.block('timber', x0, P - 0.25, z0, x1, P, z1, SMOOTH); b.made('pier', { x0, z0, x1, z1, y: P, along }) }
  b.slope('timber', 4, -23.4, 0.7, -11, -21.2, P, -8.8); b.made('gangway', { x0: -23.4, x1: -21.2, z0: -11, z1: -8.8, y0: 0.7, y1: P })
  deck(-23.6, -17.8, -21, -11, 'z'); deck(-23.6, -20.4, -6.8, -17.8, 'x'); deck(-16.8, -22.4, -11.2, -20.4, 'x'); deck(-16.8, -17.8, -11.2, -16.6, 'x')
  // Boards hold the shore back where the deck comes too low to walk under.
  b.block('planks', -23.5, -1.1, -18.5, -12.4, P - 0.25, -18.36, SMOOTH)
  // The net hut.
  const w = (along: 'x' | 'z', p0: number, a0: number, a1: number, holes: { a0: number; a1: number; y0: number; y1: number }[]) => b.wall('peeling', along, p0, p0 + 0.18, a0, a1, P, 4.4, holes, { style: 'hut' })
  w('z', -16.5, -22.2, -16.8, [{ a0: -20.4, a1: -18.9, y0: P, y1: 3.9 }]); w('z', -11.68, -22.2, -16.8, [{ a0: -19.4, a1: -17.9, y0: P, y1: 3.9 }])
  w('x', -22.2, -16.5, -11.5, [{ a0: -15, a1: -13, y0: 2.7, y1: 3.9 }]); w('x', -16.98, -16.5, -11.5, [{ a0: -15.2, a1: -13, y0: 2.7, y1: 3.9 }])
  b.slope('rust', 3, -17, 4.4, -22.7, -11, 5.3, -19.5); b.slope('rust', 4, -17, 4.4, -19.5, -11, 5.3, -16.3)
  b.made('hutroof', { x0: -17, x1: -11, z0: -22.7, z1: -16.3, y0: 4.4, y1: 5.3 })
}

function wreck(b: Kit) {
  const D = 3.5, low = 0.2, hull = (z0: number, holes: { a0: number; a1: number; y0: number; y1: number }[]) => b.wall('timber', 'x', z0, z0 + 0.3, 0, 12.6, low - 1, D - 0.2, holes, { style: 'hull' })
  hull(-14.15, [{ a0: 1.8, a1: 4.4, y0: low - 1, y1: 2.5 }]); hull(-20.95, [{ a0: 5, a1: 6.4, y0: 1.1, y1: 2.3 }])
  b.wall('timber', 'z', 12.6, 12.9, -20.95, -13.85, low - 1, D - 0.2, [{ a0: -18.9, a1: -16.5, y0: low - 1, y1: 2.6 }], { style: 'hull' })
  // The deck, with an open hatch and a ramp up from the hold.
  const plank = (x0: number, z0: number, x1: number, z1: number) => b.floor('timber', x0, D - 0.2, z0, x1, D, z1, 'deck')
  plank(1.4, -19.1, 5.2, -14.1); plank(1.4, -20.7, 7.8, -19.1); plank(5.2, -16.4, 12.9, -14.1); plank(5.2, -19.1, 7.6, -18.5); plank(7.6, -19.1, 12.9, -16.4)
  b.slope('timber', 2, 7.8, 0.4, -20.4, 12.4, D, -19.1); b.made('ramp', { x0: 7.8, x1: 12.4, z0: -20.4, z1: -19.1, y0: 0.4, y1: D })
  // Bulwarks, and the captain's cabin with a roof to stand on.
  for (const [x0, x1] of [[2.2, 5], [7, 9.4]] as const) b.block('timber', x0, D, -14.35, x1, D + 0.95, -14.1, SMOOTH)
  b.block('timber', 1.8, D, -20.7, 9.4, D + 0.95, -20.45, SMOOTH)
  b.wall('timber', 'x', -14.35, -14.1, 9.4, 12.9, D, 5.75, [{ a0: 10.4, a1: 11.8, y0: 4.4, y1: 5.3 }], { style: 'cabin' }); b.wall('timber', 'x', -20.7, -20.45, 9.4, 12.9, D, 5.75, [], { style: 'cabin' })
  b.wall('timber', 'z', 12.65, 12.9, -20.45, -14.35, D, 5.75, [{ a0: -18.6, a1: -17.2, y0: 4.3, y1: 5.3 }, { a0: -16.6, a1: -15.4, y0: 4.3, y1: 5.3 }], { style: 'cabin' })
  b.floor('timber', 9.2, 5.75, -20.7, 12.9, 5.95, -14.1, 'deck')
  b.round('timber', MAST[0], -0.5, MAST[1], 0.36, 14.5); b.round('timber', MAST[0], NEST - 0.2, MAST[1], 1.25, 0.2)
  // Ribs where the planking is gone.
  for (const x of [-3.4, -2.2, -1]) for (const z of [-20.9, -14.5]) b.block('timber', x - 0.14, low - 1, z, x + 0.14, x < -3 ? 2.1 : x < -2 ? 2.9 : 3.5, z + 0.6, SMOOTH)
  b.made('wreck', { mast: MAST, nest: NEST })
}

function boathouse(b: Kit) {
  const F = 1.35, T = 4.3
  b.block('timber', 18.5, F - 0.25, -18, 25.5, F, -13.5, SMOOTH); b.slope('timber', 3, 20, -0.6, -22, 24, F, -18)
  const w = (along: 'x' | 'z', p0: number, a0: number, a1: number, holes: { a0: number; a1: number; y0: number; y1: number }[]) => b.wall('peeling', along, p0, p0 + 0.2, a0, a1, F - 0.4, T, holes, { style: 'boathouse' })
  w('z', 18.5, -20.4, -13.5, [{ a0: -17.4, a1: -15.6, y0: F, y1: 3.7 }]); w('z', 25.3, -20.4, -13.5, [{ a0: -17.2, a1: -15.2, y0: 2.3, y1: 3.6 }])
  w('x', -13.7, 18.7, 25.3, [{ a0: 20.6, a1: 22.6, y0: F, y1: 3.7 }])
  b.slope('thatch', 3, 18, T + 0.3, -21.2, 26, 6.2, -17); b.slope('thatch', 4, 18, T + 0.3, -17, 26, 6.2, -12.8)
  b.made('boathouse', { x0: 18.5, x1: 25.5, z0: -20.4, z1: -13.5, floor: F, top: T })
}

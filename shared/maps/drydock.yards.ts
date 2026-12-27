/** Drydock's middle and the two yards beside it: containers to run through, a deck to hold, and what breaks the long looks. */
import { type Builder } from '../map.ts'
import { THIN } from '../layout.ts'
import { block, container, PAINT, pick, tunnel } from './yards.ts'

const P = PAINT
export function yards(b: Builder) {
  // The middle: a stack to climb, a container to run through, a deck above.
  tunnel(b, 0, -5.6, 'x', P.slate, 12.2)
  container(b, 1, -3.05, 2.6, -5.6, 'x', P.orange)
  container(b, 0, 0, 0, 3.2, 'x', P.gold, -1)
  b.box('tread', -3.6, 2.6, 1.2, 3.6, 2.76, 5.2, { hidden: true }); b.box('none', -3.6, 2.76, 1.21, 3.6, 3.81, 1.29, { flags: 2, hidden: true })
  b.thing('middeck', 0, 0, 3.2, 0, { tint: 0x2a7c80, baked: true })
  // Its south side lies in the shade all day: a board with the way to both bays, and light to read it by.
  b.thing('wayboard', 0, 0, 4.44, 0, { tint: 0x2a7c80 }); for (const x of [-2.2, 0, 2.2]) b.light(x, 2.35, 5.2, [3.7, 2.8, 1.8], 6, false, 0.2); b.light(0, 2.3, 1.6, [5, 3.7, 2.2], 5, false, 0.2)
  container(b, 2, 9.6, 0, -1.8, 'z', P.green); container(b, 3, -9.6, 0, -2.4, 'z', P.teal, -1); container(b, 0, -9.6, 2.6, -2.4, 'z', P.white)
  // Two ways up to the deck: the gangway from the east, a crate from the west.
  b.ramp('tread', 2, 3.6, 0, 1.6, 7.78, 2.76, 3.6, { hidden: true }); b.thing('gang', 7.78, 0, 2.6, Math.PI, { tint: 0x2a7c80, baked: true, stretch: [1, 1.06, 1] })
  block(b, 'crate12', -4.3, 0, 3.7, 0, [1.2, 1.2, 1.2], 'planks')
  // Nobody may look from one end to the other: in every lane loads higher than a head stand off from each other, so one runs a bend and meets the other side in the middle.
  b.thing('truck', -0.4, 0, -11.6, Math.PI / 2 + 0.05, { tint: 0xffffff, solid: true })
  block(b, 'skip', -12.2, 0, 7.2, 0, [5.1, 2.4, 2.46], 'metal', { size: 0.86, tint: P.gold }); block(b, 'winch', 11, 0, 6.1, 0, [3.24, 2.2, 1.9], 'painted', { tint: P.teal })
  block(b, 'bigtarp', -3, 0, -7.65, 0, [2.75, 2.08, 1.6], 'planks', { tint: P.gold, stretch: [1, 1.09, 0.95] }); block(b, 'bigtarp', 0.5, 0, 7.2, 0, [2.75, 2.08, 1.6], 'planks', { tint: P.slate, stretch: [1, 1.09, 0.95] })
  block(b, 'pipes', -4.8, 0, 0.6, Math.PI / 2, [2.2, 1.15, 0.8], 'painted', { stretch: [1, 1.1, 1] }); block(b, 'tarp', 5.7, 0, -2.2, 0, [2.2, 1.15, 0.8], 'planks', { tint: P.teal })

  for (const s of [-1, 1]) {
    const c = s < 0 ? [P.blue, P.gold, P.white, P.teal, P.navy] : [P.white, P.red, P.gold, P.sky, P.navy], q = s < 0 ? 0 : 2
    container(b, q, s * 18, 0, -9.4, 'x', c[0], s < 0 ? 1 : -1); container(b, q + 1, s * 18, 2.6, -9.4, 'x', c[1], s < 0 ? -1 : 1)
    // Something to hold the yard's hill from: concrete, for boards let rounds through.
    block(b, 'jersey', s * 13.9, 0, -0.4, s < 0 ? 0 : Math.PI, [2.8, 1.2, 0.8], 'concrete')
    container(b, q + 3, s * 16.6, 0, -1.6, 'z', c[2]); tunnel(b, s * 24.2, 1.8, 'z', c[3]); container(b, q + 1, s * 24.2, 2.6, 1.8, 'z', c[4], -1)
    block(b, 'jersey', s * 20.6, 0, 4.8, 0, [2.8, 1.2, 0.8], 'concrete'); block(b, 'bigtarp', s * 13.1, 0, -6, Math.PI / 2, [2.75, 2.08, 1.6], 'planks', { tint: s < 0 ? P.white : P.orange, stretch: [1, 1.09, 0.95] }); if (s < 0) for (const y of [0, 1.2]) block(b, 'crate34', -10, y, -9.9, y ? Math.PI : 0, [3.4, 1.2, 1.2], 'planks'); else block(b, 'bigtarp', 10, 0, -9.9, 0, [2.75, 2.08, 1.6], 'planks', { tint: P.green, stretch: [1, 1.09, 0.95] })
    // Higher than a head, in the line of the warehouse's two side doors: without it one sees from one team's end to the other's.
    block(b, 'bigtarp', s * 18.4, 0, 14.8, Math.PI / 2, [2.75, 2.08, 1.6], 'planks', { tint: s < 0 ? P.teal : P.wine, stretch: [1, 1.09, 0.95] })
    // Behind the ends: stacks too high to leave by.
    const paint = s < 0 ? [P.teal, P.white, P.blue, P.sky, P.green, P.navy, P.white, P.blue, P.gold] : [P.blue, P.white, P.green, P.slate, P.wine, P.gold, P.white, P.orange, P.navy]
    ;[-18.4, -12, -5.6, 0.8, 7.2, 13.6, 20].forEach((z, i) => {
      // On the ground between two stacks a truck is parked.
      if (i === 4) { b.thing('truck', s * 33.1, 0, z + 0.1, s < 0 ? 0 : Math.PI, { tint: 0xffffff, solid: true }); return }
      if (i === 1 || i === 5) block(b, 'office', s * 33.2, 0, z, s < 0 ? Math.PI / 2 : -Math.PI / 2, [6.1, 2.6, 2.44], 'container', { tint: i === 1 ? P.white : s < 0 ? P.sky : P.orange, baked: true })
      else container(b, i + q, s * 33.2, 0, z, 'z', paint[i], i % 2 ? 1 : -1)
      container(b, i + 1, s * 33.2, 2.6, z, 'z', paint[i + 2], i % 3 ? 1 : -1)
      if (pick(i + q * 7) > 0.45) b.thing(['boxnorth', 'boxkestrel', 'boxsable', 'boxplain'][i % 4], s * 33.4, 5.2, z + (pick(i) - 0.5) * 0.3, Math.PI / 2, { tint: paint[(i + 4) % 9] })
    })
    b.clip(s > 0 ? 31.9 : -36, 5.2, -24, s > 0 ? 36 : -31.9, 24, 24)
    // Where a side comes in the ground is free, with something to run past.
    b.thing('coveredcar', s * 28.5, 0, 3.6, s * 0.06, { tint: s < 0 ? P.sky : P.wine, solid: true }); block(b, 'jersey', s * 27.6, 0, -5.4, s < 0 ? 0 : Math.PI, [2.8, 1.2, 0.8], 'concrete')
    b.light(s * 24.2, 2.3, 1.8, [3.4, 3.7, 3.9], 5.5, false, 0.15)
    b.spot(4, s < 0 ? 0 : 1, [s * 20.6, 0, 7.4], [1.9, 2.4, 1.6])
  }

  // What people left standing about. Bright boxes stand high and calm ones low, where players run past them.
  b.thing('forklift', -18.3, 0, 11, 0.35, { solid: true }); b.thing('genset', -22.6, 0, 11.6, 1.9, { solid: true }); b.thing('palletjack', 12.4, 0, 8.6, Math.PI / 2)
  // Where a team starts in Search and Destroy the ground stays free: goods stand along the walls there.
  block(b, 'bigtarp', -28.3, 0, 21.9, 0, [2.5, 1.85, 1.5], 'planks', { tint: P.blue }); block(b, 'dumpster', 19.6, 0, 21.6, 0, [1.84, 1.36, 1.08], 'container')
  for (const [x, z, r] of [[-13.2, -12, 0.3], [-25.9, 22.2, 1.9], [29.5, 21.8, 0.8]] as const) b.thing('cabledrum', x, 0, z, r, { solid: true, size: 0.8, tint: x < 0 ? P.dark : P.orange })
  for (const [x, z] of [[14.6, 8.7], [31.3, 19.2]] as const) b.prop('drum', x, 0, z, x)
  for (const [x, z] of [[14.5, 8], [30.7, 19.4], [-31.2, 20.2]] as const) b.prop('barrel', x, 0, z, z)
  block(b, 'tote', -31, 0, 19, 0.0, [1.2, 1.16, 1], 'plastic'); block(b, 'tote', 30.6, 0, 18, 0, [1.2, 1.16, 1], 'plastic')
  for (const [x, z, r] of [[-7.6, 7.1, 0.4], [-7.1, 7.9, 0], [9.6, 6.2, 1], [15.4, -13.2, 0], [16, -12.7, 2], [-15.8, -12.8, 1]] as const) b.thing('cone', x, 0, z, r)
  for (const [x, z, r] of [[-10.2, -11.7, 0.2], [10.1, -11.8, -0.3]] as const) b.thing('conepanel', x, 0, z, r)
  b.thing('roadsign', 24.4, 0.74, 8.2, 2.7, { solid: true, flags: THIN }); b.thing('pallet', 16.2, 0, 8.4, 0.3); b.thing('pallet', 16.25, 0.216, 8.35, 0.42)
  b.thing('munitions', -16.8, 0, 8, 0.4); b.thing('munitions', -16.7, 0.46, 8.05, 0.55)
  b.thing('floodtower', -31, 0, 22, 2.4, { tint: P.white, baked: true }); b.thing('floodtower', 31, 0, 22, -2.4, { tint: P.white, baked: true })
  for (const s of [-1, 1]) { b.thing('quaylamp', s * 10.6, 0, -11.7, s < 0 ? 2.4 : -2.4, { tint: P.dark }); b.thing('quaylamp', s * 28.4, 0, -21.2, 0, { tint: P.dark }) }
}

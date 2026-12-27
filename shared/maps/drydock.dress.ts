/** What makes Drydock a place people work in: flags on the ship, cloth, paint on the ground, water that has not dried, ropes and hoses, sparks and steam. */
import type { Builder } from '../map.ts'
import { floorPaint, ivy, PAINT, pick, puddles, weeds } from './yards.ts'

const P = PAINT, CREAM = 0xf0e6cc, HEMP = 0xc9a26a, VAN = 0x14508f, RED = 0x85392a, UP = -Math.PI / 2
export function dress(b: Builder) {
  // The ship wears her flags from stem to stern, and the yard has strung some too.
  b.cloth('flags', 11.4, 21, -27.4, 0, 0.62, 0.8, P.gold, { second: P.teal, to: [-6.8, 19, -27.4] }); b.cloth('flags', -6.8, 19, -27.4, 0, 0.62, 0.8, P.gold, { second: P.teal, to: [-26, 10.4, -26] }); b.cloth('flags', 11.4, 21, -27.4, 0, 0.62, 0.8, CREAM, { second: P.orange, to: [24.6, 8.8, -26.4] })
  for (const s of [-1, 1]) {
    b.cloth('flags', s * 14.8, 7.15, 9.15, 0, 0.34, 0.46, P.teal, { second: CREAM, to: [s * 17.6, 8.5, -12.9] })
    b.cloth('flags', s * 15.1, 6.9, 22.6, 0, 0.34, 0.46, s < 0 ? VAN : P.orange, { second: CREAM, to: [s * 30.8, 9.4, 21.4] })
    // Each side shows its colours over its gate and beside the door.
    const own = s < 0 ? VAN : RED, sign = s < 0 ? 'vanguard' : 'redline', face = s * UP
    for (const z of [-2.4, 2.6]) b.cloth('banner', s * 31.9, 5.15, z, face, 1.5, 2.7, own, { second: CREAM, emblem: sign })
    b.cloth('banner', s * 3.55, 6.42, 9.3, Math.PI, 1.35, 2.75, 0x17605f, { second: CREAM, emblem: 'anchor' })
    b.cloth('awning', s * 31.05, 2.85, -12, face, 5, 1.9, s < 0 ? VAN : P.orange, { second: CREAM, lean: 0.42 }); b.cloth('awning', s * 31.05, 2.85, 13.6, face, 5, 1.9, P.teal, { second: CREAM, lean: 0.42 })
    for (const z of [-12, 13.6]) b.thing('bulbs', s * 30.3, 2.5, z, face, { size: 0.6 })
    b.thing('bench', s * 30.75, 0, -12.2, Math.PI / 2, { tint: P.teal, solid: true }); b.thing('vending', s * 31.98, 0, 16.2, face, { tint: s < 0 ? P.teal : P.red, solid: true })
    floorPaint(b, `emblem:${sign}`, s * 25.6, -12.4, s * UP, 3.2, 3.2, 0xffffff, 0.85)

    // Along the water: lines, hoses, rings to throw to somebody who fell in.
    b.thing('ropecoil', s * 15.6, 0, -20.9, s * 0.8, { tint: HEMP }); b.thing('ropecoil', s * 24.4, 0, -21, s * 2, { tint: s < 0 ? P.teal : P.orange, size: 1.1 }); b.thing('ropecoil', s * 19.4, 0, -12.6, 2.6 * s, { tint: P.blue, size: 0.9 })
    b.thing('hose', s * 27.4, 0, -16.9, 0.35 * s, { tint: P.gold }); b.thing('hose', s * 7.4, 0, -11.9, 0.1, { tint: s < 0 ? P.red : P.blue }); b.thing('ring', s * 10.6, 1.5, -11.62, 0)
    b.thing('net', s * 13, 0, -17.1, s * UP, { tint: HEMP, stretch: [0.94, 1, 1] }); b.thing('drain', s * 15.4, 0, -6.85, 0); b.thing('manhole', s * 19.6, 0, 6.9, s); b.thing('manhole', s * 7, 0, -8.7, s)
    // By the long wall: planks and tubes to paint it from. Bodies stay out, bullets do not care.
    const at = s * (s < 0 ? 20 : 25.4)
    b.thing('scaffold', at, 0, 23, Math.PI); b.clip(at - 2.75, 0, 21.7, at + 2.75, 6.95, 23);
    // Boards along its foot, and a rail across: what is behind them is out of reach, and looks it.
    b.box('planks', at - 2.72, 0, 21.68, at + 2.72, 1.16, 21.74, { tint: s < 0 ? 0xcfe0dc : 0xf0d2b4 })
    for (const x of [at - 2.72, at + 2.66]) b.box('planks', x, 0, 21.74, x + 0.06, 1.16, 22.95, { tint: s < 0 ? 0xcfe0dc : 0xf0d2b4 })
    b.box('metal', at - 2.75, 1.52, 21.68, at + 2.75, 1.57, 21.73, {})
    b.thing('timber', at - 1.28, 0, 22.32, 0, { stretch: [0.68, 1, 1.1] }); b.thing('crate12', at + 1.75, 0, 22.3, 0, { size: 0.95 }); b.thing('crate09', at + 0.6, 0, 22.3, 0.04, { size: 0.95 }); b.thing('crate09', at + 1.5, 1.14, 22.35, 0.1, { size: 0.9 }); b.thing('paint', at - 1, 0, 21, 0.3)
    for (const [y, x] of [[2.24, 1.6], [4.34, -1.2]] as const) b.thing('ropecoil', at + x, y, 22.4, x, { tint: CREAM, size: 0.6 })
    ivy(b, [[s * 34.4, 22.84, 1.7], [s * 32.4, 22.84, 1.2], [s * 16.3, 22.84, 1.5], [s * 17.9, 22.84, 1]], Math.PI); ivy(b, [[s * 15.18, 21.3, 1.55], [s * 15.18, 19.9, 1.05]], s * Math.PI / 2)
    weeds(b, s * 15.4, 9.5, s * 34, 9.5, 14, 0.75); weeds(b, s * 16, 22.7, s * 35, 22.7, 16); weeds(b, s * 15.2, 10, s * 15.2, 22.6, 9); weeds(b, s * 31.7, -9.2, s * 31.7, 21, 14, 0.8); weeds(b, s * 27.1, -4, s * 27.1, 4, 5, 0.7); weeds(b, s * 15.1, -10.9, s * 21, -10.9, 5, 0.7)

    // Signs on the ground: ways, bays, lines nobody may cross.
    for (const [x, z, yaw] of [[13.2, 0.6, 0], [12.6, -9.6, s * UP + Math.PI], [23.4, 7.2, s * UP]] as const) floorPaint(b, 'arrow', s * x, z, yaw, 0.9, 2.1, CREAM, 0.7)
    floorPaint(b, 'stripes', s * 7.8, 8.95, 0, 3.2, 0.5, P.gold, 0.9); floorPaint(b, 'box', s * 29.6, 10.4, 0, 4.2, 6.4, CREAM, 0.55); floorPaint(b, 'line', s * 22.5, -10.35, 0, 26, 0.13, P.gold, 0.75)
    // The names a team shouts, where one comes in.
    const side = s < 0 ? 'WEST' : 'EAST'
    floorPaint(b, `text:${side} YARD`, s * 21.4, -6.6, s * UP, 4.2, 1.1, CREAM, 0.75); floorPaint(b, `text:${side} QUAY`, s * 25.6, -9.4, 0, 4.2, 1.1, CREAM, 0.75); floorPaint(b, 'text:BRIDGE', s * 11, -15, s * UP, 3.2, 1.1, CREAM, 0.75)
    b.sign('WAREHOUSE', s * 15.06, 3.75, 14.8, (s * Math.PI) / 2, 3.4, 0.62, '#efe6cd')
    floorPaint(b, 'text:7', s * 13.4, -14.9, s * UP, 1.6, 2.3, P.gold, 0.7)
    b.decal('oil', s * 13.9, 0, 3.4, s, 2.4, 2.2, { up: 1, fade: 0.9 }); b.decal('oil', s * 20.8, 0, 11.4, 2, 1.8, 1.8, { up: 1 }); b.decal('oil', s * 22, 0, -11.6, 1, 3, 2.6, { up: 1, fade: 0.7 }); b.decal('dirt', s * 24.2, 0, 6, 0, 4, 3, { up: 1 }); b.decal('dirt', s * 9.6, 0, 3.4, 1, 3.4, 3, { up: 1 })
    for (const [x, z, w] of [[21.4, -5.6, 5], [12.6, 5.4, 4.4], [29, -7.4, 4], [6, -10, 4]] as const) b.decal('crack', s * x, 0, z, x, w, w, { up: 1 })
    for (const [x, w] of [[18.4, 3.4], [27.4, 4], [33, 4.4]] as const) { b.decal('moss', s * x, 0.9, 22.985, Math.PI, w, 1.9, { fade: 0.9 }); b.decal('leak', s * x + 1.4, 5.2, 23, Math.PI, 1.6, 3, { fade: 0.8 }) }
    b.decal('poster:' + (s < 0 ? 2 : 5), s * 0.62 + 0.2, 1.8, 9.4, Math.PI, 0.8, 1.15); b.decal('poster:' + (s < 0 ? 3 : 4), s * 11.9, 1.85, 9.8, 0, 0.8, 1.15)
    b.decal('leak', s * 5, 5, 9.4, Math.PI, 1.3, 2.6, { fade: 0.7 }); b.decal('rust', s * 12.2, 3.6, 9.4, Math.PI, 1.6, 1.6, { fade: 0.7 })
  }
  puddles(b, [[-6.4, -9.1, 5.2, 2.6], [7.6, -9, 4.6, 2.4], [-20.4, 1.4, 3.6, 4.4], [20.8, 0.8, 3.8, 4.6], [-13, -6, 3.6, 5.6], [13.2, -5.4, 3.6, 6], [-1.2, 8, 5.6, 2.2], [-26.4, -15.4, 6, 3], [25.6, -9.2, 6, 2.6], [-21, 13.8, 6, 3.6], [22.4, 14.6, 6, 3.4], [-12.4, 7.6, 4, 2.4], [16, 7.6, 3.4, 2.2], [-28, 19, 4, 3]])
  floorPaint(b, 'text:DRYDOCK 7', 0, -11.75, Math.PI, 7.4, 1.3, CREAM, 0.75)
  b.decal('oil', 7.9, 0, 11.8, 0.4, 2.6, 2.4, { up: 1 }); b.decal('oil', -6, 0, 17.4, 2, 2.2, 2.2, { up: 1 }); b.decal('dirt', -12.2, 0, 15, 0, 4.4, 4, { up: 1 }); b.decal('dirt', 12, 0, 12, 0, 4, 4, { up: 1 }); floorPaint(b, 'box', 0, 16, 0, 5.4, 3.4, P.gold, 0.6); floorPaint(b, 'line', 0, 18.9, 0, 19, 0.12, P.gold, 0.7)

  // The warehouse: drinks, lockers, a table, light bulbs over the gallery.
  b.thing('vending', -1.6, 0, 23, Math.PI, { tint: P.teal, solid: true }); b.thing('lockers', 0.2, 0, 23, Math.PI, { tint: P.sky, solid: true }); b.thing('gasrack', -9.6, 0, 22.5, 0, { solid: true }); b.thing('hosereel', -10.32, 0.95, 9.8, 0, { tint: 0xa0a0a0 }); b.thing('hosereel', 14.1, 0.95, 9.4, Math.PI, { tint: 0xa0a0a0 })
  b.thing('net', -0.2, 0, 16.6, 0, { tint: HEMP }); b.thing('ropecoil', -5.2, 0, 12.6, 1, { tint: P.orange, size: 0.9 }); b.thing('hose', 9.2, 0, 21, 0.4, { tint: P.gold }); b.thing('paint', -13.2, 0, 17.6, 1.2)
  for (const x of [-4, 4]) b.thing('bulbs', x, 5.92, 20.8, 0)
  b.thing('tyre', 30.9, 0.09, 4.4, 0, { tilt: [Math.PI / 2, 0], size: 1.2 }); b.thing('tyre', 30.95, 0.29, 4.45, 1, { tilt: [Math.PI / 2, 0], size: 1.2 }); b.thing('tyre', -31, 0.09, 4.2, 2, { tilt: [Math.PI / 2, 0], size: 1.2 })
  for (const [x, z] of [[-31.4, 9.4], [31.3, 9.6], [-7.8, 4.9]] as const) b.thing('sacks', x, 0, z, pick(x) * 3)

  // Cranes carry a load over the ship, a torch works at her side and one on the scaffold, steam finds its way out of the ground.
  for (const s of [-1, 1]) { const yaw = s * 0.62; b.thing('sling', s * 22.2 - Math.sin(yaw) * 17.95, 14.1, -17.15 - Math.cos(yaw) * 17.95, yaw, { move: { kind: 'swing', far: 0.05, every: 6 + s } }) }
  b.alive('sparks', 13.6, 3.7, -23.5, { h: 5.4, r: 3.4, many: 70, tint: 0xffb050, to: [0, -0.2, 1], every: 5.2 }); b.alive('sparks', -20.8, 4.9, 22.7, { h: 4.9, r: 3, many: 60, tint: 0xffa040, to: [0.3, 0.1, -1], every: 7 })
  b.alive('steam', -19.6, 0.02, 6.9, { h: 2.6, r: 0.9 }); b.alive('steam', 7, 0.02, -8.7, { h: 2.4, r: 0.8 }); b.alive('steam', 15.06, 5.6, 17.6, { h: 2.4, r: 0.8, to: [1, 0.2, 0], every: 9 }); b.alive('steam', -6.5, 7.3, 14, { h: 3.4, r: 1.2 }); b.alive('steam', 19.02, 3.3, -25, { h: 2.6, r: 0.9, to: [1, -0.2, 0.3], every: 7 })
}

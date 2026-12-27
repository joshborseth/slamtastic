/** What makes Foundry a place that runs: banners in the hall, sparks at the taps, steam from every joint, white clouds over the cooling towers, and green wherever nobody sweeps. */
import type { Builder } from '../map.ts'
import { floorPaint, ivy, PAINT, puddles, weeds } from './yards.ts'

const P = PAINT, CREAM = 0xf0e6cc, HEMP = 0xc9a26a, VAN = 0x14508f, RED = 0x85392a, OCHRE = 0xd9901e, STEEL = 0x2c6a66, UP = -Math.PI / 2
/** Reels and boxes at the height of heads are dull with soot: fresh red belongs to the enemy in front of them. */
const OLD = 0xa0a0a0
export function dress(b: Builder) {
  // The furnace breathes: sparks from the taps, from the pools and high over the roof.
  b.alive('sparks', 0, 0.75, 1.75, { h: 0.7, r: 3.2, many: 80, tint: 0xff8a28, to: [0, 0.5, 1] }); b.alive('sparks', 0, 0.7, -2.3, { h: 0.65, r: 2.8, many: 50, tint: 0xff8a28, to: [0, 0.5, -1], every: 3.7 }); b.alive('sparks', 0, 30.6, -0.3, { h: 12, r: 5, many: 110, tint: 0xff7a20, to: [0.3, 1, 0], every: 9 })
  for (const s of [-1, 1]) {
    b.alive('sparks', s * 11.7, 0.1, 5.2, { h: 0.05, r: 3.4, many: 34, tint: 0xff9a38, every: 4.4 }); b.alive('sparks', s * 9.7, 0.1, -4.6, { h: 0.05, r: 3, many: 30, tint: 0xff9a38, every: 5.9 })
    const own = s < 0 ? VAN : RED, sign = s < 0 ? 'vanguard' : 'redline', face = s * UP
    // In the hall.
    b.cloth('banner', s * 9.25, 7.3, -7.88, 0, 1.3, 2.9, OCHRE, { second: 0x1c2426, emblem: 'hammer' }); b.cloth('banner', s * 3.5, 6.8, 7.7, Math.PI, 1.3, 2.7, STEEL, { second: CREAM, emblem: 'flame' }); b.cloth('banner', s * 12.86, 7.2, 1, face, 1.5, 3, OCHRE, { second: 0x1c2426, emblem: 'hammer' })
    b.thing('hosereel', s * 5, 1, 7.96, Math.PI, { tint: OLD }); b.thing('ropecoil', s * 4.9, 0.04, 2.7, s, { tint: HEMP, size: 0.85 }); b.thing('hose', s * 9.4, 0.04, -1.2, s * 0.5, { tint: P.gold })
    floorPaint(b, 'stripes', s * 7, 7.55, 0, 3.2, 0.5, P.gold, 0.9, 0.04); floorPaint(b, 'stripes', s * 7, -7.6, 0, 3.2, 0.5, P.gold, 0.9, 0.04); for (const z of [-3.7, 4.8]) floorPaint(b, 'stripes', s * 12.6, z, UP, 3.2, 0.5, P.gold, 0.9, 0.04)
    b.decal('scorch', s * 11.7, 0.04, 5.2, 1, 4, 4, { up: 1 }); b.decal('scorch', s * 9.7, 0.04, -4.6, 2, 4, 4, { up: 1 }); b.decal('oil', s * 6, 0.04, 0.6, s, 2.4, 2.2, { up: 1 }); b.decal('dirt', s * 10, 0.04, 1.4, 0, 5, 4, { up: 1 }); b.decal('crack', s * 4.4, 0.04, 6.6, s, 3.4, 3.4, { up: 1 })
    b.decal('leak', s * 11.2, 6.6, 7.992, Math.PI, 2, 3, { fade: 0.9 }); b.decal('rust', s * 4.6, 6.4, 7.992, Math.PI, 1.6, 2.6, { fade: 0.7 }); b.decal('leak', s * 12.992, 6.4, -0.8, face, 1.8, 3, { fade: 0.9 }); b.decal('scorch', s * 2.6, 6.4, -7.992, 0, 3, 3, { fade: 0.6 })
    b.decal(`poster:${s < 0 ? 5 : 3}`, s * 10.4, 2.5, 7.992, Math.PI, 0.8, 1.15); b.decal(`poster:${s < 0 ? 2 : 4}`, s * 12.992, 2.5, 2.3, face, 0.8, 1.15)
    // What grows where the rain comes in.
    b.thing('scrub', s * 12.2, 0, -7.3, s, { size: 0.9 }); b.thing('fern', s * 5.2, 3.46, -7.6, s, { size: 1.1 }); b.thing('fern', s * 8, 3.46, -7.7, s * 2, { size: 1.3 }); b.thing('sapling', s * 12.7, 0, 7.55, s, { size: 0.75 }); b.thing('ivy', s * 11.3, 3.46, -7.9, 0, { size: 1.3, stretch: [1, 1, 0.5] })

    // Outside: both gates in the colours of who holds them.
    for (const z of [-6.2, 6.2]) b.cloth('banner', s * 32.86, 7.5, z, face, 1.7, 3.7, own, { second: CREAM, emblem: sign })
    b.cloth('flags', s * 13.8, 7.9, 8.9, 0, 0.36, 0.48, s < 0 ? VAN : P.orange, { second: CREAM, to: [s * 21, 8.3, 19.7] }); b.cloth('flags', s * 13.9, 7.7, -8.8, 0, 0.36, 0.48, OCHRE, { second: CREAM, to: [s * 24, 8.2, -19.6] }); b.cloth('flags', s * 26, 6.2, 0, 0, 0.36, 0.48, s < 0 ? VAN : P.orange, { second: CREAM, to: [s * 32.7, 7.8, 3.8] })
    floorPaint(b, `emblem:${sign}`, s * 28.8, 0, s * UP, 3.6, 3.6, 0xffffff, 0.85); floorPaint(b, 'arrow', s * 19.8, 3.4, s * UP, 0.9, 2.2, CREAM, 0.7); floorPaint(b, `text:${s < 0 ? 'WEST' : 'EAST'} YARD`, s * 19.4, 9.4, Math.PI, 4.2, 1.1, CREAM, 0.75); floorPaint(b, 'text:ALLEY', s * 9.6, -16.6, s * UP, 2.8, 1.1, CREAM, 0.75); floorPaint(b, 'arrow', s * 22.4, -12.4, s * UP, 0.9, 2.2, CREAM, 0.7); floorPaint(b, `text:${s < 0 ? 'WEST' : 'EAST'}`, s * 18, -11.6, s * UP, 3.4, 1.2, CREAM, 0.65)
    b.decal('oil', s * 26.4, 0, 12.6, s, 3, 2.8, { up: 1 }); b.decal('oil', s * 19.4, 0, -7.6, 2, 2.4, 2.2, { up: 1 }); b.decal('dirt', s * 29, 0, -9, 0, 5, 4, { up: 1 }); b.decal('crack', s * 17.4, 0, 5.8, 2, 4.6, 4.6, { up: 1 }); b.decal('crack', s * 28, 0, 5.4, 1, 5, 5, { up: 1 }); b.decal('crack', s * 4.6, 0, -11.2, 3, 4.6, 4.6, { up: 1 })
    for (const [x, w] of [[10, 2.4], [15.4, 2.2], [18.2, 2]] as const) { b.decal('leak', s * x, 4.1, -13.8, 0, w, 2.6); b.decal('leak', s * x + 0.6, 4.1, -14.6, Math.PI, w, 2.6) }
    b.decal('moss', s * 12, 0.8, -13.8, 0, 3.6, 1.6); b.decal('moss', s * 17, 0.9, -14.6, Math.PI, 4, 1.8); b.decal('moss', s * 26, 1, 20, Math.PI, 4.4, 2); b.decal('rust', s * 9.4, 6.4, 8.5, 0, 1.4, 2); b.decal('leak', s * 23, 6.2, 20, Math.PI, 2.2, 3.4)
    b.decal(`poster:${s < 0 ? 0 : 1}`, s * 16.3, 2.6, -13.8, 0, 1, 1.45); b.decal('poster:3', s * 11.4, 2.6, -13.8, 0, 1, 1.45); b.decal(`poster:${s < 0 ? 4 : 2}`, s * 4.2, 2, 8.5, 0, 0.8, 1.15); b.decal(`poster:${s < 0 ? 5 : 2}`, s * 13.5, 2.4, 0.4 - s * 2, s * Math.PI / 2, 0.8, 1.15)
    ivy(b, [[s * 31.6, 19.86, 2.2], [s * 29.9, 19.86, 1.5], [s * 14, 19.86, 1.9], [s * 12.4, 19.86, 1.3]], Math.PI); ivy(b, [[s * 32.86, 18, 2.1], [s * 32.86, 16.4, 1.4], [s * 32.86, -10.4, 1.8]], face); ivy(b, [[s * 17.9, -13.7, 1.6], [s * 9.6, -13.7, 1.1]], 0); ivy(b, [[s * 11.6, 8.62, 1.5]], 0); ivy(b, [[s * 13.62, -7.4, 1.3], [s * 13.62, 7.6, 1.6]], s * Math.PI / 2)
    // The back of each gatehouse is the first thing its side sees: painted, lit, and in use.
    const at = s * 26, out = -face, flat = (d: number) => [Math.min(at, at + s * d), Math.max(at, at + s * d)] as const
    b.trim('z', ...flat(0.05), -2.03, 2.03, 0, 0.42, 'concrete', { tint: 0xa9a498, soft: 0.02 }); b.trim('z', ...flat(0.014), -2.03, 2.03, 0.42, 1.55, 'peeling', { tint: s < 0 ? 0x78b4e6 : 0xf08058 }); b.trim('z', ...flat(0.03), -2.03, 2.03, 1.55, 1.62, 'painted', { tint: CREAM })
    b.cloth('awning', at + s * 0.02, 2.95, 0, out, 4.6, 1.5, own, { second: CREAM, lean: 0.36 }); b.sign('FURNACE HALL', at + s * 0.03, 2.2, 0.35, out, 2.6, 0.42, '#efe6cd')
    // Lockers to climb onto the platform by, on the side toward the yard for both.
    b.thing('lockers', at + s * 0.04, 0, 1.35, out, { tint: s < 0 ? P.sky : P.orange, solid: true, size: 0.78 }); b.thing('munitions', at + s * 0.32, 0, -0.3, UP, { solid: true }); b.thing('munitions', at + s * 0.3, 0.464, -0.36, UP + 0.12, { solid: true }); b.thing('hosereel', at + s * 0.02, 0.95, -1.6, out, { size: 0.8, tint: OLD })
    b.decal(`poster:${s < 0 ? 0 : 1}`, at + s * 0.02, 1.35, -0.62, out, 0.6, 0.86); for (const z of [-1.9, 1.9]) { b.thing('walllamp', at + s * 0.02, 2.05, z, out, { size: 0.7 }); b.light(at + s * 0.5, 2.1, z, [7.5, 5.2, 3], 6, false, 0.5) }
    // The railway belongs to the weeds.
    weeds(b, s * 2, -17.4, s * 31, -17.4, 26, 0.8); weeds(b, s * 1, -16.2, s * 32, -16.1, 22, 0.9); b.grow('tuft', s * 24, -18.6, 3.4, 12, [0.9, 1.6]); b.grow('scrub', s * 12, -19.2, 1.6, 3, [0.7, 1.1], { off: /none/ }); b.thing('sapling', s * 30.4, 0, -19.5, s, { size: 1.2 }); b.thing('scrub', s * 32.3, 0, -9.8, s, { size: 1 }); b.thing('scrub', s * 31.9, 0, 19.2, s * 2, { size: 1.1 })
    b.alive('steam', s * 20.4, 5.5, -18.75, { h: 2.6, r: 0.8, to: [0.2, -1, 0.3], every: 7 }); b.alive('steam', s * 10.4, 9.9, -3.4, { h: 5, r: 1.6 }); b.alive('steam', s * 17.4, 0.02, -9.2, { h: 1.3, r: 0.8 }); b.alive('steam', s * 5.2, 0.02, 12.6, { h: 2.4, r: 0.9 }); b.alive('steam', s * 24.6, 7.6, -10.6, { h: 2.6, r: 0.8, to: [0, 0.6, 1], every: 11 })
    b.thing('manhole', s * 17.4, 0, -9.2, s); b.thing('manhole', s * 5.2, 0, 12.6, s); b.thing('drain', s * 11.6, 0, 9.6, 0); b.thing('drain', s * 17, 0, -13.5, 0)
    b.thing('hose', s * 24.2, 0, 10.4, 0.5 * s, { tint: s < 0 ? P.blue : P.orange }); b.thing('ropecoil', s * 28.8, 0, 13, s, { tint: HEMP })
  }
  puddles(b, [[-19.4, 6.4, 5, 3.4], [19, 6.8, 5.4, 3], [-26, -5.4, 4.4, 5.4], [27, -5, 4.4, 5], [-7, -10.6, 6, 2.6], [8, -11, 6, 2.4], [0, 10.2, 5.2, 2.6], [-20, 13.6, 5, 3.6], [22, 14.8, 5.4, 3.4], [-15.2, -9.8, 4.4, 2.6], [16.4, -7.2, 3.4, 3.6], [-29.4, 12.6, 4, 3]])
  puddles(b, [[-6.2, 6.4, 3.4, 2.2], [6.4, -1.2, 3, 2.4], [6.2, 6.9, 2.8, 1.8]], 0.04)
  floorPaint(b, 'text:3', 0, 9.4, 0, 1.4, 1.5, CREAM, 0.7); b.thing('net', -1.75, 0, -11.9, 0, { tint: HEMP }); b.thing('vending', 5.35, 1.3, 20, Math.PI, { tint: P.teal, solid: true }); b.thing('gasrack', -31.9, 0, 0.9, Math.PI / 2, { solid: true })
  b.thing('lockers', -9.95, 0.04, 7.97, Math.PI, { tint: P.teal, solid: true, size: 0.94 }); b.thing('vending', 10.4, 0.04, 7.97, Math.PI, { tint: RED, solid: true }); b.thing('bench', 13.6, 0, 18.7, 0, { tint: STEEL, solid: true }); b.thing('bench', -16, 0, -11.9, 0, { tint: STEEL, solid: true })
  for (const x of [-2.2, 2.2]) b.thing('bulbs', x, 5.05, 16.6, 0, { size: 0.52 })
  // Fans in the back wall, clouds over the towers, smoke from the stacks, trees beyond the wall.
  for (const s of [-1, 1]) { b.thing('fan', s * 17.4, 4.7, 20, Math.PI, { tint: STEEL }); b.thing('blades', s * 17.4, 5.8, 19.8, 0, { tilt: [Math.PI / 2, 0], move: { kind: 'spin', far: 0, every: 1.6 } }) }
  for (const [x, z, h] of [[-34, -104, 60], [22, -122, 64], [-92, -88, 57]] as const) b.alive('smoke', x, h, z, { h: 95, r: 17, tint: 0xf2f6fa })
  for (const [x, z, h] of [[-31.5, -34, 29.8], [46, 30, 31.6], [-49, 33, 33.4]] as const) b.alive('smoke', x, h, z, { h: 46, r: 2.4, tint: 0x8d8a88 })
  for (const [x, z, h] of [[-37, -9, 2], [-37.6, 11, 2.3], [37.4, -12, 2.2], [38, 13, 1.9], [-24, 24.6, 1.9], [18, 25, 2.1], [29.4, 24.4, 1.8]] as const) b.thing('tree', x, 0, z, x, { size: h })
}

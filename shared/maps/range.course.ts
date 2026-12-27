/** The course of the Range: four lanes between boards, up, down, up and down again. Corners, a window, a bar to slide under, a platform with a gap, and a straight. shared/practice/yard.ts knows the walls and the gates. */
import { type Builder } from '../map.ts'
import { CLIP } from '../layout.ts'
import { COURSE } from '../practice/yard.ts'
import { floorPaint, PAINT } from './yards.ts'

const [L0, L1, L2, L3, L4] = COURSE.lanes, { north: N, south: S, tall: TALL } = COURSE, HALF = 0.11
/** Each lane has its colour, on a band along the top of the boards. */
const LANE = [PAINT.orange, PAINT.sky, PAINT.teal, PAINT.gold] as const, PINE = 0xf3d9ab, FRAME = 0x8d6a45, WHITE = 0xf1ece0

export function course(b: Builder) {
  /** A wall of boards along x or z from `a0` to `a1`, with its middle at `p`. The two sides have the colours `near` (toward -) and `far` (toward +). */
  const wall = (along: 'x' | 'z', p: number, a0: number, a1: number, near: number, far: number, y0 = 0, y1: number = TALL) => {
    const at = (p0: number, p1: number, c0: number, c1: number, h0: number, h1: number, mat: string, tint: number, soft = 0.01) => b.trim(along, p0, p1, c0, c1, h0, h1, mat, { tint, soft })
    along === 'x' ? b.box('timber', a0, y0, p - HALF, a1, y1, p + HALF, { tint: PINE, soft: 0.012 }) : b.box('timber', p - HALF, y0, a0, p + HALF, y1, a1, { tint: PINE, soft: 0.012 })
    if (y1 > 2) { at(p - HALF - 0.018, p - HALF, a0, a1, y1 - 0.46, y1 - 0.06, 'painted', near); at(p + HALF, p + HALF + 0.018, a0, a1, y1 - 0.46, y1 - 0.06, 'painted', far) }
    at(p - HALF - 0.03, p + HALF + 0.03, a0 - 0.03, a1 + 0.03, y1 - 0.06, y1 + 0.02, 'timber', FRAME)
    // Posts outside, about every three metres.
    if (y0 === 0) for (let n = Math.max(1, Math.round((a1 - a0) / 3)), i = 0; i <= n; i++) { const a = Math.min(a1 - 0.05, Math.max(a0 + 0.05, a0 + ((a1 - a0) * i) / n)); at(p - HALF - 0.028, p + HALF + 0.028, a - 0.05, a + 0.05, 0, y1 - 0.06, 'timber', FRAME, 0.012) }
  }
  /** Over the walls nobody goes. */
  const lid = (x0: number, z0: number, x1: number, z1: number) => b.box('none', x0, TALL, z0, x1, 24, z1, { flags: CLIP, hidden: true })

  // ---- Around it. Holes with bars let one see in from the track. ----
  const side = (p: number, color: number, out: 1 | -1) => {
    const [near, far] = out < 0 ? [PAINT.navy, color] : [color, PAINT.navy], holes = [-33, -22, -14, -6, 1.5]
    let from: number = N
    for (const h of holes) { wall('z', p, from, h - 1.2, near, far); wall('z', p, h - 1.2, h + 1.2, near, far, 0, 1.0); wall('z', p, h - 1.2, h + 1.2, near, far, 2.1); from = h + 1.2; for (const y of [1.36, 1.72]) b.box('metal', p - 0.03, y - 0.03, h - 1.2, p + 0.03, y + 0.03, h + 1.2, { tint: 0x6e767b, soft: 0.03 }); b.box('none', p - 0.03, 1, h - 1.2, p + 0.03, 2.1, h + 1.2, { flags: CLIP, hidden: true }) }
    wall('z', p, from, S, near, far); lid(p - HALF, N, p + HALF, S)
  }
  side(L0, LANE[0], -1); side(L4, LANE[3], 1)
  wall('x', N, L0, L4, PAINT.navy, PAINT.navy); lid(L0, N - HALF, L4, N + HALF); wall('x', S, L1, L3, PAINT.navy, PAINT.navy); lid(L1, S - HALF, L3, S + HALF)
  // ---- Between the lanes ----
  wall('z', L1, -34.4, S, LANE[0], LANE[1]); lid(L1 - HALF, -34.4, L1 + HALF, S); wall('z', L2, N, 2.2, LANE[1], LANE[2]); lid(L2 - HALF, N, L2 + HALF, 2.2); wall('z', L3, -34.4, S, LANE[2], LANE[3]); lid(L3 - HALF, -34.4, L3 + HALF, S)

  // ---- One: corners. The last two are low enough to climb for whoever thinks that is faster. ----
  const o = LANE[0], s = LANE[1], t = LANE[2], g = LANE[3], In = HALF
  wall('x', -2, L0 + In, 33.4, o, o); lid(L0, -2.1, 33.4, -1.9); wall('x', -10, 31.9, L1 - In, o, o); lid(31.9, -10.1, L1, -9.9)
  wall('x', -18, L0 + In, 33.4, o, o, 0, 1.45); wall('x', -26, 31.9, L1 - In, o, o, 0, 1.45)

  // ---- Two: through a window, round a corner, under a bar ----
  wall('x', -28, L1 + In, 37.8, s, s); wall('x', -28, 40.5, L2 - In, s, s); wall('x', -28, 37.8, 40.5, s, s, 0, 1.05); wall('x', -28, 37.8, 40.5, s, s, 2.5); lid(L1, -28.1, L2, -27.9)
  b.opening('x', -28 - HALF, -28 + HALF, 37.8, 40.5, 1.05, 2.5, s)
  wall('x', -18.4, L1 + In, 39.6, s, s); lid(L1, -18.5, 39.6, -18.3)
  wall('x', -9, L1 + In, 37.3, s, s); wall('x', -9, 41, L2 - In, s, s); wall('x', -9, 37.3, 41, s, s, 1.3); lid(L1, -9.1, L2, -8.9)
  b.trim('x', -9 - HALF - 0.05, -9 + HALF + 0.05, 37.2, 41.1, 1.28, 1.52, 'painted', { tint: PAINT.gold, soft: 0.02 }); b.decal('stripes', 39.15, 1.4, -9 - HALF - 0.055, Math.PI, 3.8, 0.22).decal('stripes', 39.15, 1.4, -9 + HALF + 0.055, 0, 3.8, 0.22)
  wall('x', -1, 38.7, L2 - In, s, s); lid(38.7, -1.1, L2, -0.9)

  // ---- Three: up, over a gap, and down ----
  for (const [z0, z1] of [[-14, -2], [-27, -17]] as const) {
    b.box('planks', L2 + In, 0, z0, L3 - In, 1.4, z1, { tint: 0xd9b889, soft: 0.02 })
    for (const z of [z0, z1]) { b.trim('x', z - 0.03, z + 0.03, L2 + In, L3 - In, 1.2, 1.42, 'painted', { tint: t, soft: 0.015 }); b.decal('line', (L2 + L3) / 2, 1.425, z + (z === z0 ? 0.16 : -0.16), 0, L3 - L2 - 0.4, 0.14, { up: 1, tint: PAINT.gold }) }
    for (let x = L2 + 1.1; x < L3 - 0.5; x += 1.4) b.trim('x', z1, z1 + 0.05, x - 0.05, x + 0.05, 0, 1.2, 'timber', { tint: FRAME, soft: 0.01 })
  }
  wall('x', -32, L2 + In, 45.4, t, t); lid(L2, -32.1, 45.4, -31.9)

  // ---- Four: a straight to chain slides on, with two corners cut into it ----
  wall('x', -25, L3 + In, 52, g, g); lid(L3, -25.1, 52, -24.9); wall('x', -13, 52.3, L4 - In, g, g); lid(52.3, -13.1, L4, -12.9)

  // ---- Paint on the floor: where to go, and the lines ----
  const mid = (i: number) => (COURSE.lanes[i] + COURSE.lanes[i + 1]) / 2
  floorPaint(b, 'line', mid(0), 5, 0, L1 - L0 - 0.4, 0.3, WHITE, 0.9, 0.012); floorPaint(b, 'text:START', mid(0), 6.2, 0, 3, 0.9, WHITE, 0.85, 0.012)
  for (let i = 0; i < 6; i++) for (const k of [0, 1]) if ((i + k) % 2) b.decal('line', L3 + 0.75 + i * 1.0, 0.014, 5 + (k - 0.5) * 0.5, 0, 0.98, 0.48, { up: 1, tint: WHITE })
  floorPaint(b, 'text:HOME', mid(3), 6.6, Math.PI, 2.6, 0.9, WHITE, 0.85, 0.012)
  const go = (x: number, z: number, yaw: number, tint: number) => floorPaint(b, 'arrow', x, z, yaw, 1.1, 1.7, tint, 0.8, 0.012)
  go(34.6, 0.4, 0, o); go(30.7, -7.6, 0, o); go(34.6, -15.6, 0, o); go(30.7, -23.6, 0, o); go(33, -36.9, -Math.PI / 2, o)
  go(39.1, -32, Math.PI, s); go(41, -21, Math.PI, s); go(39.1, -12, Math.PI, s); go(37.2, -3.6, Math.PI, s); go(39.6, 4.8, -Math.PI / 2, s)
  go(45.6, 1.2, 0, t); go(47.2, -29.6, 0, t); go(45.8, -36.9, -Math.PI / 2, t); go(53.8, -27.4, Math.PI, g); go(50.6, -15.4, Math.PI, g); go(52.2, -2, Math.PI, g)
  for (const [i, n] of ['1', '2', '3', '4'].entries()) b.decal(`text:${n}`, mid(i), 1.7, i % 2 ? S - HALF - 0.02 : N + HALF + 0.02, i % 2 ? Math.PI : 0, 1.3, 1.6, { tint: LANE[i] })
}

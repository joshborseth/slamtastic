/** What comes out of Benny: light in his two colours, and what is left of the place it hits. */
import { settings } from '../../settings.ts'
import { FLAT, JET, STREAK } from './bits.ts'
import { any, ARC, EMBER, GLINT, pick, PUFF, RAYS, RING, rnd, SHOCK, SIDE, SOFT, SPARK, STAR, V, type Kit } from './kit.ts'

const TEAL = { r: 1.2, g: 9, bl: 12 }, PINK = { r: 13, g: 1.4, bl: 9 }, p = new V(), q = new V(), a = new V(), b = new V(), right = new V(), up = new V(), DOWN = new V(0, -1, 0), n = new V()
const hue = (i: number) => (i & 1 ? PINK : TEAL), dim = () => (settings.dimFlashes ? 0.35 : 1)

/** Lightning from one place to another, `wild` metres off the straight way. */
function bolt(k: Kit, from: V, to: V, c: { r: number; g: number; bl: number }, wild: number, wide: number, life: number, much = 1) {
  const l = from.distanceTo(to), many = Math.min(26, Math.max(3, Math.round(l / 0.9))); a.copy(from)
  for (let i = 1; i <= many; i++) { b.copy(from).lerp(to, i / many); if (i < many) b.add(q.set(any(wild), any(wild), any(wild))); k.beams.add(a, b, c.r, c.g, c.bl, wide, life * rnd(0.6, 1), 0, 0, much); a.copy(b) }
}
/** Light gathers at his mouth, in every frame that he holds his breath. `much` is how deep it is. */
export function gather(k: Kit, much: number, dt: number) {
  if (!k.gun || much < 0.05) return
  const s = much * (0.9 + 0.1 * Math.sin(performance.now() * 0.05)), glow = dim(); p.set(0, 0, -0.03 - 0.03 * much)
  k.nearGlow.add(p, 0, 0, 0, { life: 0.001, a: 0.13 * s, b: 0.13 * s, pic: SOFT, ...PINK, k: 0.8 * glow, fade: 0 }); k.nearGlow.add(p, 0, 0, 0, { life: 0.001, a: 0.062 * s, b: 0.062 * s, pic: SOFT, r: 14, g: 13, bl: 15, k: glow, fade: 0 }); k.nearGlow.add(p, 0, 0, 0, { life: 0.001, a: 0.17 * s, b: 0.17 * s, pic: RING, ...TEAL, k: 0.35 * s * glow, fade: 0 })
  for (let t = Math.random(); t < dt * 60 * much; t++) { const r = rnd(0.1, 0.22), w = rnd(0, 6.283); q.set(Math.cos(w) * r, Math.sin(w) * r, -0.05 + any(0.1)); k.nearGlow.add(q, -q.x * 5, -q.y * 5, (p.z - q.z) * 5, { life: 0.18, a: 0.007, b: 0.003, how: STREAK, long: 0.03, pic: SPARK, ...hue(+(Math.random() < 0.5)), k: glow }) }
  if (Math.random() < dt * 26 * much) k.nearGlow.add(p, 0, 0, 0, { life: 0.07, a: 0.14 * s, b: 0.2 * s, pic: ARC, ...hue(+(Math.random() < 0.5)), rot: any(3), k: glow })
}
/** He lets go: a burst at his mouth. */
export function maw(k: Kit, at: V, dir: V, held: boolean, big: boolean) {
  const s = big ? 2.1 : 1, glow = dim(); p.copy(at).addScaledVector(dir, held ? 0.9 : 0.2); k.flares.add(p, 26 * s * glow, 10 * s * glow, 34 * s * glow, 8 + 4 * s, 0.14)
  const to = held && k.gun ? k.nearGlow : k.glow, m = held && k.gun ? 0.42 : 1.5; if (held && k.gun) p.set(0, 0, -0.03); else p.copy(at)
  to.add(p, 0, 0, 0, { life: 0.09, a: 0.34 * s * m, b: 0.6 * s * m, pic: STAR, r: 12, g: 9, bl: 15, k: 0.8 * glow }); to.add(p, 0, 0, 0, { life: 0.13, a: 0.4 * s * m, b: 0.85 * s * m, pic: RAYS, ...PINK, k: 0.6 * glow, spin: 2 }); to.add(p, 0, 0, 0, { life: 0.22, a: 0.16 * s * m, b: (big ? 1.2 : 0.62) * s * m, pic: RING, ...TEAL, k: 0.5 * glow, fade: 0.9 })
  for (let i = 0; i < 3; i++) to.add(p, 0, 0, 0, { life: 0.1, a: 0.3 * s * m, b: 0.5 * s * m, pic: ARC, ...hue(i), rot: any(3), wait: i * 0.02, k: glow })
}
/** The laser. It burns for a moment, and lightning runs along it. */
export function laser(k: Kit, from: V, to: V, big: boolean) {
  const l = from.distanceTo(to), s = big ? 3.4 : 1, long = big ? 0.42 : 0.2, glow = dim(); if (l < 0.3) return
  const f = from.clone(), t = to.clone()
  k.beams.add(f, t, PINK.r, PINK.g, PINK.bl, 0.2 * s, long, 0, 0, 0.55 * glow); k.beams.add(f, t, TEAL.r, TEAL.g, TEAL.bl, 0.1 * s, long * 0.85, 0, 0, glow); k.beams.add(f, t, 15, 15, 16, 0.04 * s, long * 0.7, 0, 0, glow)
  for (let i = 0; i < (big ? 4 : 2); i++) k.later(i * 0.045, () => { bolt(k, f, t, hue(i), 0.16 * s, 0.03 + 0.012 * s, 0.13, glow); if (big) bolt(k, f, t, hue(i + 1), 0.5, 0.04, 0.12, glow) })
  // Rings stand along its way and open.
  const step = big ? 2.2 : 4.5, dir = t.clone().sub(f).normalize(); for (let d = 1.6, i = 0; d < Math.min(l, 40); d += step, i++) k.glow.add(p.copy(f).addScaledVector(dir, d), dir.x, dir.y, dir.z, { life: 0.3, a: 0.1 * s, b: (big ? 1.5 : 0.55), how: FLAT, pic: RING, ...hue(i), k: 0.6 * glow, fade: 0.9, wait: d / 220 })
  for (let i = 0, m = k.some(t, big ? 60 : 22); i < m; i++) { p.copy(f).lerp(t, Math.random()); k.glow.add(p, any(1.2), any(1.2), any(1.2), { life: rnd(0.3, 0.8), a: rnd(0.02, 0.05), b: 0.008, pic: i % 3 ? EMBER : GLINT, ...hue(i), k: glow, drag: 2 }) }
}
/** Where it ends. `big` is the one he drew breath for: half the street, and a paw in the air so that all know whose it was. */
export function roar(k: Kit, at: V, big: boolean) {
  const S = big ? 2.3 : 0.95, glow = dim(), t = k.cast(p.copy(at).setY(at.y + 0.2), DOWN, 2.5, n), low = t < 2.5, ground = low ? at.y + 0.2 - t : k.floor(at), mid = new V(at.x, Math.max(at.y, ground + 0.5 * S), at.z)
  k.flares.add(mid, 190 * S * glow, 36 * S * glow, 230 * S * glow, 11 + 7 * S, 0.24); k.flares.add(mid, 6 * S, 34 * S, 44 * S, 7 * S, 0.9); k.jolt(at, 5 * S * S); k.bend(mid, true, S, 9 * S, 0.34, 1.5); k.bend(mid, false, 2 * S, 3.4 * S, 0.9, 0.7, 0.6)
  k.glow.add(mid, 0, 0, 0, { life: 0.1, a: 3 * S, b: 4.6 * S, pic: SOFT, r: 14, g: 11, bl: 16, k: glow, soft: 0.8 }); k.glow.add(mid, 0, 0, 0, { life: 0.15, a: 2 * S, b: 4.4 * S, pic: STAR, r: 13, g: 7, bl: 15, k: glow, soft: 0.3 }); k.glow.add(mid, 0, 0, 0, { life: 0.3, a: 2 * S, b: 5.6 * S, pic: RAYS, ...PINK, k: 0.7 * glow, spin: 1.4, soft: 0.4 })
  k.glow.add(mid, 0, 0, 0, { life: 0.5, a: 2.2 * S, b: 3.6 * S, pic: SOFT, ...PINK, k: 0.55 * glow, soft: 1 }); k.glow.add(mid, 0, 0, 0, { life: 0.8, a: 1.8 * S, b: 2.8 * S, pic: SOFT, ...TEAL, k: 0.4 * glow, soft: 1, wait: 0.06 })
  for (let i = 0; i < 3; i++) k.glow.add(mid, 0, 0, 0, { life: 0.36 + i * 0.1, a: 0.3 * S, b: (5.5 - i * 1.3) * S, pic: RING, ...hue(i), k: 0.75 * glow, fade: 0.9, wait: i * 0.05, soft: 0.2 })
  if (low) { for (let i = 0; i < 2; i++) k.glow.add(p.set(at.x, ground + 0.05, at.z), n.x, n.y, n.z, { life: 0.5, a: 0.6 * S, b: (9 - 3 * i) * S, how: FLAT, pic: i ? RING : SHOCK, ...hue(i), k: 0.7 * glow, fade: 0.8, wait: i * 0.06, soft: 0.01 }); k.stains.put(p.set(at.x, ground, at.z).clone(), n.clone(), 1.9 * S, 'scorch', { life: 50, hot: 0.4 }) }
  for (let i = 0; i < 6 * S; i++) { const w = rnd(0, 6.283), h = rnd(-0.1, 1), r = Math.sqrt(1 - h * h) * 2.4 * S, to = new V(mid.x + Math.cos(w) * r, Math.max(ground + 0.05, mid.y + h * 2.2 * S), mid.z + Math.sin(w) * r); k.later(rnd(0, 0.28), () => bolt(k, mid, to, hue(i), 0.28 * S, 0.05, 0.13, glow)) }
  for (let i = 0, m = k.some(at, 70 * S); i < m; i++) { const h = rnd(-0.2, 1), w = rnd(0, 6.283), r = Math.sqrt(1 - h * h), s = rnd(4, 15) * S ** 0.5; k.glow.add(mid, Math.cos(w) * r * s, h * s, Math.sin(w) * r * s, { life: rnd(0.3, 1.1), a: rnd(0.02, 0.045), b: 0.008, how: STREAK, long: 0.03, pic: SPARK, ...hue(i), k: glow, fall: 8, drag: 1.7, floor: ground + 0.02, bounce: 0.4, fade: 0.5, soft: 0.03 }) }
  for (let i = 0; i < 9; i++) { const w = i * 0.7 + any(0.3), s = rnd(1, 3.4) * S, c = i & 1; k.smoke.add(mid, Math.cos(w) * s, rnd(0.6, 2) * S, Math.sin(w) * s, { life: rnd(0.6, 1.1) * (big ? 1.4 : 1), a: 0.7 * S, b: rnd(1.3, 2) * S, pic: PUFF[i & 1] + 6, many: 26, r: c ? 0.3 : 0.12, g: c ? 0.13 : 0.24, bl: c ? 0.32 : 0.3, k: 0.34, drag: 2.4, windy: 0.8, spin: any(0.8), rise: 0.1, soft: 0.6, floor: ground }) }
  if (big) k.later(0.12, () => paw(k, p.copy(mid).setY(mid.y + 1.1).clone(), 1.5, glow))
}
/** The print of a paw, in light, turned to whoever looks. */
function paw(k: Kit, at: V, size: number, glow: number) {
  const e = k.eye.matrixWorld.elements; right.set(e[0], e[1], e[2]); up.set(e[4], e[5], e[6])
  for (const [x, y, s] of [[0, -0.28, 1.02], [-0.24, -0.42, 0.62], [0.24, -0.42, 0.62], [-0.74, 0.22, 0.52], [-0.27, 0.62, 0.58], [0.27, 0.62, 0.58], [0.74, 0.22, 0.52]] as const) {
    p.copy(at).addScaledVector(right, x * size).addScaledVector(up, y * size); const vx = (right.x * x + up.x * y) * 0.7, vy = (right.y * x + up.y * y) * 0.7 + 0.5, vz = (right.z * x + up.z * y) * 0.7
    k.glow.add(p, vx, vy, vz, { life: 1.15, a: s * size * 0.8, b: s * size * 1.15, pic: SOFT, ...PINK, k: 0.9 * glow, fade: 0.7, drag: 1 }); k.glow.add(p, vx, vy, vz, { life: 1, a: s * size * 0.42, b: s * size * 0.6, pic: SOFT, r: 13, g: 10, bl: 15, k: 0.9 * glow, fade: 0.7, drag: 1 })
  }
}
/** The ground goes on burning where the big one hit, in every frame. `left` is how many seconds it still has, `wide` how far it reaches. */
export function embers(k: Kit, at: V, left: number, wide: number, dt: number) {
  const much = Math.min(1, left / 0.8), glow = dim(), off = k.eye.position.distanceTo(at); k.flares.add(p.copy(at).setY(at.y + 0.6), 1.5 * much, 7 * much, 9 * much, wide * 2.2)
  k.glow.add(p.copy(at).setY(at.y + 0.04), 0, 1, 0, { life: 0.001, a: wide * 2, b: wide * 2, how: FLAT, pic: SOFT, ...TEAL, k: 0.32 * much, fade: 0, soft: 0.01 }); k.glow.add(p, 0, 1, 0, { life: 0.001, a: wide * 2.05, b: wide * 2.05, how: FLAT, pic: RING, ...PINK, k: 0.5 * much, fade: 0, soft: 0.01 })
  for (let i = Math.random(), m = dt * 75 * much * (off > 30 ? 0.4 : 1); i < m; i++) { const w = rnd(0, 6.283), r = Math.sqrt(Math.random()) * wide * 0.92, tall = rnd(0.24, 0.5) * (1.25 - r / wide * 0.6); p.set(at.x + Math.cos(w) * r, at.y + 0.02, at.z + Math.sin(w) * r); k.glow.add(p, any(0.1), 1, any(0.1), { life: rnd(0.22, 0.42), a: tall * 0.7, b: tall, how: JET, long: rnd(1.8, 2.8), pic: pick(SIDE, 4), ...(Math.random() < 0.22 ? PINK : TEAL), k: 0.55 * glow, fade: 0.8, rot: Math.random() < 0.5 ? 0 : 3, soft: 0.1 }) }
  if (Math.random() < dt * 26) { const w = rnd(0, 6.283), r = Math.random() * wide; k.glow.add(p.set(at.x + Math.cos(w) * r, at.y + 0.1, at.z + Math.sin(w) * r), any(0.4), rnd(0.8, 2.2), any(0.4), { life: rnd(0.6, 1.3), a: 0.045, b: 0.01, pic: EMBER, ...hue(+(Math.random() < 0.4)), drag: 0.6, wobble: 0.4 }) }
  if (Math.random() < dt * 9) { const w = rnd(0, 6.283); p.set(at.x + Math.cos(w) * wide * 0.7, at.y + 0.25, at.z + Math.sin(w) * wide * 0.7); k.glow.add(p, 0, 0, 0, { life: 0.09, a: 0.5, b: 0.8, pic: ARC, ...TEAL, rot: any(3), k: glow }) }
}
/** Three claws through the air. `at` is before the eye, `side` which way they go. */
export function claws(k: Kit, eye: V, dir: V, side: number) {
  right.set(-dir.z, 0, dir.x).normalize(); up.crossVectors(right, dir).normalize()
  for (let c = 0; c < 3; c++) { let had = false; for (let i = 0; i <= 7; i++) { const t = i / 7, x = (t - 0.5) * 1.5 * side, y = 0.3 - t * 0.55 + (c - 1) * 0.13, z = 1.15 + Math.sin(t * Math.PI) * 0.35; b.copy(eye).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(dir, z); if (had) k.beams.add(a, b, c === 1 ? 13 : 2, c === 1 ? 2 : 10, c === 1 ? 9 : 13, 0.05 * Math.sin(t * Math.PI) + 0.012, 0.1 + t * 0.12, 0, 0, 0.9); a.copy(b); had = true } }
}

/** What bodies stir up: slides, feet, landings and water. */
import { JET, STREAK } from './bits.ts'
import { any, CROWN, DROP, GLINT, KICK, pick, PUFF, rnd, SPARK, SPRAY, V, type Kit } from './kit.ts'
import { chip, rings, sparks } from './impacts.ts'
import { dustOf, surfaceOf } from './surface.ts'

const p = new V(), v = new V()

/** Dust that runs out from a spot on the ground. */
export function dust(k: Kit, at: V, mat: string, many: number, speed: number, thick: number) {
  const c = mat ? dustOf(mat) : [0.6, 0.57, 0.52]
  for (let i = 0; i < many; i++) { const a = (i / many) * 6.283 + any(0.4), s = speed * rnd(0.6, 1.1); k.smoke.add(v.set(at.x + Math.cos(a) * 0.15, at.y + 0.1, at.z + Math.sin(a) * 0.15), Math.cos(a) * s, rnd(0.1, 0.5), Math.sin(a) * s, { life: rnd(0.6, 1.4), a: 0.34, b: rnd(0.8, 1.4), pic: i % 3 ? KICK + 9 : PUFF[0] + 12, many: i % 3 ? 23 : 20, rot: i % 3 ? any(0.15) : NaN, r: c[0], g: c[1], bl: c[2], k: thick * rnd(0.5, 0.85), drag: 4, windy: 0.5, soft: 0.25 }) }
}
/** How much dust comes off a floor under a boot. */
const LOOSE: Partial<Record<string, number>> = { sand: 1, dirt: 0.9, snow: 0.9, grass: 0.35, stone: 0.38, brick: 0.4, plaster: 0.5, wood: 0.24, cloth: 0.2 }
/** Coming down after a jump. `hard` from 0 to 1. */
export function land(k: Kit, at: V, mat: string, hard: number) {
  const l = LOOSE[surfaceOf(mat)] ?? 0.1; if (surfaceOf(mat) === 'water') { wade(k, at, 0.6); return }
  if (l * hard > 0.03) dust(k, at, mat, 4 + Math.round(hard * 6), 1.4 + hard * 2.2, Math.min(0.5, l * (0.25 + hard * 0.7)))
  if (l > 0.3 && hard > 0.5) for (let i = 0; i < 6; i++) chip(k, 'grain', p.copy(at).setY(at.y + 0.04), any(2), rnd(1, 2.6), any(2), dustOf(mat) as [number, number, number], at.y)
}
/** One foot comes down. */
export function step(k: Kit, at: V, mat: string, speed: number, wet: number) {
  if (wet > 0.03) { wade(k, p.copy(at).setY(at.y + wet).clone(), 0.28 + speed * 0.03); return }
  const l = LOOSE[surfaceOf(mat)] ?? 0; if (l < 0.3 || k.eye.position.distanceTo(at) > 32) return
  const c = dustOf(mat); k.smoke.add(p.copy(at).setY(at.y + 0.07), any(0.3), 0.25, any(0.3), { life: rnd(0.5, 1), a: 0.26, b: rnd(0.55, 0.8) * (0.7 + speed * 0.05), pic: (Math.random() < 0.6 ? KICK : PUFF[1]) + 10, many: 22, rot: any(0.2), r: c[0], g: c[1], bl: c[2], k: 0.27 * l, drag: 3, windy: 0.6, soft: 0.12 })
}
/** Somebody drops into a slide: what lies loose is pushed out ahead and to both sides. `go` is how they move. */
export function slid(k: Kit, at: V, go: V, mat: string, wet: number) {
  const kind = surfaceOf(mat), s = Math.hypot(go.x, go.z) || 1, x = go.x / s, z = go.z / s; if (wet > 0.03 || kind === 'water') { wade(k, p.copy(at).setY(at.y + Math.max(0, wet)).clone(), 0.55); return }
  const l = LOOSE[kind] ?? 0.1, c = dustOf(mat), sun = k.sun(p.copy(at).setY(at.y + 0.4))
  for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.42 + any(0.15), q = Math.cos(a), w = Math.sin(a), o = rnd(2.4, 4.4); k.smoke.add(p.set(at.x + x * 0.3, at.y + 0.1, at.z + z * 0.3), (x * q - z * w) * o, rnd(0.2, 0.7), (z * q + x * w) * o, { life: rnd(0.5, 0.9), a: 0.3, b: rnd(0.8, 1.2), pic: (i & 1 ? KICK : PUFF[0]) + 9, many: 23, rot: any(0.2), r: c[0], g: c[1], bl: c[2], k: 0.12 + 0.26 * l, drag: 4.5, windy: 0.5, sun, soft: 0.2 }) }
  if (kind === 'metal') { sparks(k, p.set(at.x, at.y + 0.04, at.z), v.set(x, 0.25, z), 9, 6, 1.6, at.y); k.flares.add(p, 5, 2.6, 0.8, 2, 0.08) }
}
/** Every frame of a slide: what is thrown up behind it depends on the floor. `wet` is how deep the water is. */
export function slide(k: Kit, at: V, go: V, mat: string, dt: number, wet: number) {
  const kind = surfaceOf(mat), l = LOOSE[kind] ?? 0.1, c = dustOf(mat), s = Math.hypot(go.x, go.z); if (s < 2) return
  if (wet > 0.03 || kind === 'water') { wings(k, at, at.y + Math.max(0, wet), go, s, dt); return }
  if (Math.random() < dt * 46 * Math.max(0.35, l)) k.smoke.add(p.set(at.x + any(0.2), at.y + 0.1, at.z + any(0.2)), go.x * 0.22 + any(0.5), rnd(0.2, 0.8), go.z * 0.22 + any(0.5), { life: rnd(0.5, 1.1), a: 0.36, b: rnd(0.8, 1.3), pic: (Math.random() < 0.4 ? KICK : PUFF[pick(0, 2)]) + 9, many: 23, rot: any(0.2), r: c[0], g: c[1], bl: c[2], k: 0.14 + 0.28 * l, drag: 2.6, windy: 0.7, soft: 0.2 })
  // Knee pads and buckles on stone or steel.
  const hard = kind === 'metal' ? 60 : kind === 'stone' || kind === 'brick' ? 14 : 0
  if (Math.random() < dt * hard) {
    const steel = kind === 'metal'; p.set(at.x + any(0.12), at.y + 0.03, at.z + any(0.12))
    sparks(k, p, v.set(-go.x / s * 0.35, 0.35, -go.z / s * 0.35), steel ? 5 : 2, steel ? 6.5 : 5, steel ? 2.4 : 1.3, at.y, 13, 6, 1.6, steel ? 0.045 : 0.022)
    // Where it grinds, so it is seen in the sun and from the front as well.
    if (steel) { k.glow.add(p.setY(at.y + 0.06), 0, 0, 0, { life: 0.06, a: 0.3, b: 0.42, pic: GLINT, r: 13, g: 6, bl: 1.8, k: 1, glow: 0.45, soft: 0.02 }); k.flares.add(p, 3, 1.5, 0.45, 2, 0.06) }
  }
  if (l > 0.3 && Math.random() < dt * 40) chip(k, 'grain', p.set(at.x, at.y + 0.04, at.z), go.x * 0.35 + any(1.2), rnd(0.8, 2.4), go.z * 0.35 + any(1.2), c, at.y, 1.2)
}
/** A slide through shallow water throws up a wing to each side. */
function wings(k: Kit, at: V, top: number, go: V, s: number, dt: number) {
  const x = go.x / s, z = go.z / s, sun = k.sun(p.copy(at).setY(top + 0.3)), wet = { r: 0.68, g: 0.82, bl: 0.92, heat: 1, sun }
  for (const w of [1, -1]) {
    if (Math.random() < dt * 38) k.smoke.add(p.set(at.x - z * w * 0.25, top, at.z + x * w * 0.25), -z * w * rnd(1.4, 2.6) + x * 1.4, rnd(1.4, 2.4), x * w * rnd(1.4, 2.6) + z * 1.4, { life: rnd(0.35, 0.55), a: 0.3, b: rnd(0.55, 0.8), how: JET, long: rnd(1.3, 1.8), pic: SPRAY, many: 16, ...wet, k: 0.65, fade: 0.4, fall: 5, soft: 0.05 })
    if (Math.random() < dt * 70) k.smoke.add(p.set(at.x - z * w * 0.2, top + 0.03, at.z + x * w * 0.2), -z * w * rnd(1.5, 4) + x * 2, rnd(1.5, 3.6), x * w * rnd(1.5, 4) + z * 2, { life: rnd(0.35, 0.8), a: rnd(0.02, 0.045), b: 0.014, pic: pick(DROP, 6), ...wet, fall: 11, soft: 0.02 })
  }
  if (Math.random() < dt * 16) k.smoke.add(p.set(at.x, top + 0.1, at.z), go.x * 0.2, 0.4, go.z * 0.2, { life: rnd(0.5, 0.8), a: 0.4, b: rnd(1, 1.5), pic: PUFF[pick(0, 2)] + 13, many: 19, r: 0.72, g: 0.82, bl: 0.9, k: 0.12, drag: 2.4, sun, soft: 0.2 })
  if (Math.random() < dt * 12) rings(k, p.set(at.x, top, at.z).clone(), 0.7, sun, 1, 0.8)
}
/** Something as heavy as a foot (0.3) or a body (1) meets the water. `at` is on its surface. */
export function wade(k: Kit, at: V, big: number) {
  const sun = k.sun(at), wet = { r: 0.68, g: 0.82, bl: 0.92, heat: 1, sun }, s = big
  k.smoke.add(p.copy(at).setY(at.y + 0.3 * s), 0, 0, 0, { life: 0.35 + s * 0.35, a: 0.9 * s, b: 1.5 * s, pic: CROWN, many: 16, rot: 0, ...wet, k: 0.75, fade: 0.35, soft: 0.1 })
  for (let i = 0; i < (s > 0.5 ? 5 : 1); i++) k.smoke.add(p.set(at.x + any(0.25) * s, at.y, at.z + any(0.25) * s), any(0.1) * s, 0.4, any(0.1) * s, { life: 0.4 + s * 0.3, a: 0.5 * s, b: 0.85 * s, how: JET, long: 1.35, pic: SPRAY, many: 16, ...wet, k: 0.7, fade: 0.4, soft: 0.1 })
  for (let i = 0, m = Math.round(6 + 30 * s); i < m; i++) { const a = Math.random() * 6.283, o = rnd(0.5, 2.4) * s ** 0.5; k.smoke.add(at, Math.cos(a) * o, rnd(1.4, 5.6) * s ** 0.5, Math.sin(a) * o, { life: rnd(0.4, 1), a: rnd(0.02, 0.05), b: 0.014, pic: pick(DROP, 6), ...wet, fall: 11, soft: 0.02 }) }
  if (s > 0.5) for (let i = 0; i < 4; i++) k.smoke.add(at, any(1.2), rnd(1, 2.4), any(1.2), { life: rnd(0.7, 1.3), a: 0.4, b: rnd(0.9, 1.5), pic: PUFF[i & 1] + 4, many: 28, r: 0.72, g: 0.82, bl: 0.9, k: 0.16, drag: 2.4, fall: 2, sun, soft: 0.3 })
  rings(k, at, 1.1 * s, sun, s > 0.5 ? 4 : 2, s > 0.5 ? 1 : 0.7)
}
/** Air that rushes by when we move as fast as a body can. `k` from 0 to 1. */
export function rush(k: Kit, go: V, much: number, dt: number) {
  if (much <= 0 || Math.random() > dt * 60 * much) return
  const s = go.length(), a = Math.random() * 6.283, r = rnd(1.3, 2.8), e = k.eye.matrixWorld.elements
  p.copy(k.eye.position).addScaledVector(v.copy(go).multiplyScalar(1 / s), rnd(5, 9)); p.x += (e[0] * Math.cos(a) + e[4] * Math.sin(a)) * r; p.y += (e[1] * Math.cos(a) + e[5] * Math.sin(a)) * r; p.z += (e[2] * Math.cos(a) + e[6] * Math.sin(a)) * r
  k.glow.add(p, -go.x * 0.3, -go.y * 0.3, -go.z * 0.3, { life: 0.28, a: 0.007, b: 0.004, how: STREAK, long: 0.3, pic: SPARK, r: 0.8, g: 0.86, bl: 0.95, k: 0.35 * much, rise: 0.3, fade: 0.5 })
}

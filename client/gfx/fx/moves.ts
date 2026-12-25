/** What bodies stir up: jets, slides, feet, walls, ropes and water. */
import { FLAT, JET, STREAK } from './bits.ts'
import { any, CROWN, DROP, GLINT, KICK, LICK, PACK, pick, PUFF, rnd, SHOCK, SOFT, SPARK, SPRAY, V, WISP, type Kit } from './kit.ts'
import { chip, rings, sparks } from './impacts.ts'
import { dustOf, surfaceOf } from './surface.ts'

const p = new V(), n = new V(), DOWN = new V(0, -1, 0), v = new V()
type RGB = { r: number; g: number; b: number }

/** Fire from one nozzle for one frame, in the colours of the side. It lights the wearer and blows on the ground. */
export function thrust(k: Kit, at: V, back: V, c: RGB, dt: number, own: boolean) {
  const flick = rnd(0.86, 1.14), far = k.eye.position.distanceTo(at), w = (own ? 0.13 : 0.23) * flick, turned = Math.random() < 0.5 ? 0 : 3
  k.glow.add(at, back.x, back.y, back.z, { life: 0.001, a: w, b: w, how: JET, long: 3.9 * rnd(0.9, 1.12), pic: PACK, r: 1.4 + c.r * 14, g: 2.9 + c.g * 10.5, bl: 0.5 + c.b * 15.5, glow: 0.45, k: own ? 0.6 : 1, fade: 0, soft: 0.12, rot: turned })
  k.glow.add(at, back.x, back.y, back.z, { life: 0.001, a: w * 1.1, b: w * 1.1, how: JET, long: rnd(1.6, 2.8), pic: pick(LICK, 2), r: 3 + c.r * 9, g: 3.8 + c.g * 5.5, bl: 0.8 + c.b * 9.6, k: own ? 0.35 : 0.7, fade: 0, soft: 0.12, rot: 3 - turned })
  k.glow.add(p.copy(at).addScaledVector(back, 0.05), 0, 0, 0, { life: 0.001, a: w * 2.6, b: w * 2.6, pic: SOFT, r: 0.8 + c.r * 4.6, g: 1.2 + c.g * 3.8, bl: 0.2 + c.b * 5, k: own ? 0.3 : 0.75, fade: 0, soft: 0.1 })
  if (!own && far < 45) k.bend(p.copy(at).addScaledVector(back, 0.75), false, 0.75, 0.75, 0.001, 0.45)
  // Its light starts well below the pack, or the wearer would glow instead of the ground.
  k.flares.add(p.copy(at).addScaledVector(back, 0.95), 0.8 + c.r * 3.6, 1 + c.g * 3.6, 1.2 + c.b * 3.6, 5)
  if (Math.random() < dt * 40) k.glow.add(p.copy(at).addScaledVector(back, rnd(0.2, 0.6)), back.x * rnd(5, 9) + any(0.9), back.y * rnd(5, 9), back.z * rnd(5, 9) + any(0.9), { life: rnd(0.12, 0.35), a: 0.014, b: 0.006, how: STREAK, long: 0.02, pic: SPARK, r: 9, g: 5, bl: 2.4, drag: 2 })
  if (Math.random() < dt * 30) k.smoke.add(p.copy(at).addScaledVector(back, rnd(0.6, 1)), back.x * 3 + any(0.6), back.y * rnd(2, 4), back.z * 3 + any(0.6), { life: rnd(0.6, 1.3), a: 0.22, b: rnd(0.7, 1.2), pic: PUFF[pick(0, 2)] + 4, many: 28, r: 0.62, g: 0.61, bl: 0.6, k: own ? 0.07 : 0.12, drag: 2.8, windy: 1, spin: any(1), rise: 0.2 })
  // What the fire blows off the ground.
  if (far > 40 || Math.random() > dt * 26) return
  const t = k.cast(p.copy(at), DOWN, 3.6, n); if (t > 3.6) return
  p.y -= t - 0.12; const hard = 1 - t / 3.8, a = Math.random() * 6.283, s = rnd(2.4, 4.6) * hard
  k.smoke.add(p, Math.cos(a) * s, 0.25, Math.sin(a) * s, { life: rnd(0.6, 1.2), a: 0.2, b: rnd(0.7, 1.2), pic: Math.random() < 0.5 ? KICK : PUFF[0], many: 32, rot: 0, r: 0.6, g: 0.57, bl: 0.52, k: 0.24 * hard, drag: 3.2, windy: 0.6, soft: 0.25, rise: 0.12 })
}
/** The kick of a jet that starts. */
export function boost(k: Kit, at: V, c: RGB) {
  const t = k.cast(p.copy(at).setY(at.y + 0.3), DOWN, 2.4, n)
  k.glow.add(p.copy(at).setY(at.y + 0.5), 0, 1, 0, { life: 0.22, a: 0.4, b: 2.4, how: FLAT, pic: SHOCK, r: 0.5 + c.r * 3, g: 0.6 + c.g * 3, bl: 0.7 + c.b * 3, k: 0.5, soft: 0.1 }); k.flares.add(p, 2.5 + c.r * 9, 2.5 + c.g * 9, 3 + c.b * 9, 6.5, 0.2)
  if (t < 2.4) dust(k, p.copy(at).setY(at.y + 0.3 - t), '', 7, 3.4, 0.32)
}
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
/** Every frame of a slide: what is thrown up behind it depends on the floor. */
export function slide(k: Kit, at: V, go: V, mat: string, dt: number) {
  const kind = surfaceOf(mat), l = LOOSE[kind] ?? 0.1, c = dustOf(mat), s = Math.hypot(go.x, go.z); if (s < 2) return
  if (Math.random() < dt * 46 * Math.max(0.35, l)) k.smoke.add(p.set(at.x + any(0.2), at.y + 0.1, at.z + any(0.2)), go.x * 0.22 + any(0.5), rnd(0.2, 0.8), go.z * 0.22 + any(0.5), { life: rnd(0.7, 1.5), a: 0.36, b: rnd(0.9, 1.7), pic: (Math.random() < 0.4 ? KICK : PUFF[pick(0, 2)]) + 9, many: 23, rot: any(0.2), r: c[0], g: c[1], bl: c[2], k: 0.14 + 0.3 * l, drag: 2.6, windy: 0.7, soft: 0.2 })
  // Steel on stone or steel.
  if ((kind === 'metal' || kind === 'stone' || kind === 'brick') && Math.random() < dt * (kind === 'metal' ? 42 : 16)) sparks(k, p.set(at.x + any(0.12), at.y + 0.03, at.z + any(0.12)), v.set(-go.x / s * 0.3, 0.35, -go.z / s * 0.3), 2, 4, 1.2, at.y)
  if (l > 0.3 && Math.random() < dt * 40) chip(k, 'grain', p.set(at.x, at.y + 0.04, at.z), go.x * 0.35 + any(1.2), rnd(0.8, 2.4), go.z * 0.35 + any(1.2), c, at.y, 1.2)
}
/** Every frame of a run along a wall. `out` is the wall's normal. */
export function scrape(k: Kit, at: V, out: V, go: V, mat: string, dt: number) {
  const c = dustOf(mat), kind = surfaceOf(mat)
  if (Math.random() < dt * 34) k.smoke.add(at, out.x * 0.6 + go.x * 0.12, rnd(-0.6, 0.2), out.z * 0.6 + go.z * 0.12, { life: rnd(0.6, 1.2), a: 0.2, b: rnd(0.6, 1.1), pic: PUFF[pick(0, 2)] + 4, many: 28, r: c[0] * 0.85, g: c[1] * 0.85, bl: c[2] * 0.85, k: 0.48, drag: 3, windy: 0.5, spin: any(1), soft: 0.1 })
  if ((kind === 'metal' || kind === 'stone' || kind === 'brick') && Math.random() < dt * 40) sparks(k, at, v.copy(out).multiplyScalar(0.4).addScaledVector(go, 0.06), 3, 4, 1.1, k.floor(at))
  if (Math.random() < dt * 14) chip(k, 'lump', at, out.x + any(0.5), any(0.5), out.z + any(0.5), c, -99, 0.7)
}
/** Every frame on a rope: the trolley glows and throws sparks. */
export function zip(k: Kit, at: V, go: V, dt: number) {
  const s = Math.hypot(go.x, go.y, go.z); if (s < 1) return
  k.glow.add(at, 0, 0, 0, { life: 0.001, a: 0.42, b: 0.42, pic: SOFT, r: 9, g: 4, bl: 1, k: 0.45 + Math.random() * 0.4, fade: 0, soft: 0.05, glow: 0.5 })
  if (Math.random() < dt * 75) sparks(k, at, v.set(-go.x / s, 0.1, -go.z / s), 3, 6, 1, -99, 14, 5.6, 1.3, 0.034)
  if (Math.random() < dt * 14) k.smoke.add(at, any(0.2), 0.3, any(0.2), { life: 0.7, a: 0.04, b: 0.25, pic: WISP, many: 32, r: 0.6, g: 0.6, bl: 0.6, k: 0.25, windy: 0.6 })
  if (Math.random() < dt * 9) { k.flares.add(at, 4, 2, 0.6, 3, 0.06); k.glow.add(at, 0, 0, 0, { life: 0.05, a: 0.2, b: 0.4, pic: GLINT, r: 10, g: 6, bl: 2.4, soft: 0.02 }) }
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

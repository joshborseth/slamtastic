/** A bullet meets something solid. Every kind of surface answers in its own way. */
import { FLAT, JET, STREAK } from './bits.ts'
import { any, CROWN, EMBER, FRONT, GLINT, JETS, KICK, pick, PUFF, RING, rnd, SHARD, SHOCK, SOFT, SPARK, SPIKES, SPRAY, V, type Kit } from './kit.ts'
import { spawn } from './air.ts'
import type { MarkKind } from './marks.ts'
import { dustOf, surfaceOf, type Surface } from './surface.ts'

const p = new V(), out = new V(), back = new V(), v = new V(), up = new V()
type RGB = readonly [number, number, number]
/** How much each surface gives: dust in the air, a jet of it, solid bits, sparks, and the hole that stays. */
type Way = { dust: number; jet: number; chips: number; sparks: number; mark: MarkKind | ''; size: [number, number]; chip: 'lump' | 'splinter' | 'shard' | 'flake' | 'grain' | 'leaf' }
const WAYS: Record<Surface, Way> = {
  stone: { dust: 1, jet: 1, chips: 7, sparks: 4, mark: 'stone', size: [0.25, 0.37], chip: 'lump' },
  brick: { dust: 1.1, jet: 1.05, chips: 8, sparks: 2, mark: 'stone', size: [0.25, 0.37], chip: 'lump' },
  plaster: { dust: 1.5, jet: 1.15, chips: 8, sparks: 0, mark: 'plaster', size: [0.28, 0.42], chip: 'flake' },
  metal: { dust: 0.28, jet: 0, chips: 0, sparks: 14, mark: 'metal', size: [0.24, 0.32], chip: 'lump' },
  wood: { dust: 0.55, jet: 0.65, chips: 9, sparks: 0, mark: 'wood', size: [0.3, 0.42], chip: 'splinter' },
  sand: { dust: 1.1, jet: 1.5, chips: 10, sparks: 0, mark: 'sand', size: [0.3, 0.42], chip: 'grain' },
  dirt: { dust: 0.9, jet: 1.35, chips: 11, sparks: 0, mark: 'dirt', size: [0.28, 0.4], chip: 'grain' },
  grass: { dust: 0.5, jet: 1.1, chips: 12, sparks: 0, mark: 'dirt', size: [0.12, 0.18], chip: 'leaf' },
  snow: { dust: 1.4, jet: 1.4, chips: 6, sparks: 0, mark: 'sand', size: [0.16, 0.24], chip: 'grain' },
  glass: { dust: 0.35, jet: 0.35, chips: 14, sparks: 0, mark: 'glass', size: [0.26, 0.4], chip: 'shard' },
  leaves: { dust: 0.2, jet: 0, chips: 9, sparks: 0, mark: '', size: [0, 0], chip: 'leaf' },
  cloth: { dust: 0.6, jet: 0.4, chips: 5, sparks: 0, mark: 'cloth', size: [0.13, 0.18], chip: 'flake' },
  water: { dust: 0, jet: 0, chips: 0, sparks: 0, mark: '', size: [0, 0], chip: 'grain' },
}
export function chip(k: Kit, kind: Way['chip'], at: V, x: number, y: number, z: number, c: RGB, floor: number, big = 1) {
  const t = rnd(0.55, 1.1), r = c[0] * t, g = c[1] * t, b = c[2] * t
  if (kind === 'splinter') { const l = rnd(0.05, 0.15) * big; k.chips.add(at, x, y, z, rnd(1.6, 3.4), 11, 0.5, floor + 0.006, 0.3, l, l * 0.13, l * 0.08, rnd(9, 26), r * 1.3, g * 1.25, b * 1.15) }
  else if (kind === 'shard') { const l = rnd(0.018, 0.06) * big; k.chips.add(at, x, y, z, rnd(1.4, 3), 12, 0.3, floor + 0.004, 0.25, l, l * 0.8, 0.003, rnd(10, 30), 0.35 * t, 0.45 * t, 0.48 * t, 1) }
  else if (kind === 'flake') { const l = rnd(0.02, 0.07) * big; k.chips.add(at, x * 0.7, y * 0.7, z * 0.7, rnd(1.6, 3.2), 8, 1.4, floor + 0.004, 0.18, l, l * 0.75, l * 0.18, rnd(6, 18), r * 1.25, g * 1.25, b * 1.25) }
  else if (kind === 'leaf') { const l = rnd(0.03, 0.075) * big; k.chips.add(at, x * 0.6, y * 0.6 + 0.5, z * 0.6, rnd(1.2, 2.6), 2.6, 3, floor + 0.01, 0, l, l * 0.5, 0.004, rnd(3, 9), r, g, b, 0.08) }
  else { const l = (kind === 'grain' ? rnd(0.008, 0.028) : rnd(0.014, 0.05)) * big; k.chips.add(at, x, y, z, rnd(1, 2.8), 12, 0.35, floor + l * 0.35, kind === 'grain' ? 0.12 : 0.36, l, l * rnd(0.6, 1), l * rnd(0.5, 0.9), rnd(8, 30), r, g, b) }
}
/** Sparks that fly off, fall, bounce and die. */
export function sparks(k: Kit, at: V, way: V, n: number, speed: number, wide: number, floor: number, r = 11, g = 5.4, b = 1.5, long = 0.022) {
  for (let i = 0; i < n; i++) {
    const s = rnd(0.25, 1) ** 1.3 * speed
    k.glow.add(at, way.x * s + any(wide), way.y * s + any(wide) + 0.4, way.z * s + any(wide), { life: rnd(0.14, 0.75), a: rnd(0.008, 0.016), b: 0.004, how: STREAK, long, pic: SPARK, r, g, bl: b, heat: 0.7, glow: 0.4, fall: 11, drag: 1.1, floor: floor + 0.01, bounce: 0.45, fade: 0.5, soft: 0.02 })
  }
}

/** Places that were hit just now, and how many rounds still hang there as dust. */
const hung = Array.from({ length: 8 }, () => ({ at: new V(), much: 0, last: 0 }))
/** How thick the dust of one more round may be: it adds to what hangs there already, or a burst into one spot would hide what we shoot at. */
function thin(at: V) {
  for (const h of hung) { h.much *= Math.exp(Math.min(0, h.last - spawn.now) / 0.9); h.last = spawn.now }
  const h = hung.find(x => x.much > 0.05 && x.at.distanceToSquared(at) < 0.5) ?? hung.reduce((a, b) => (b.much < a.much ? b : a)), k = 1 / (1 + 0.45 * h.much)
  h.at.copy(at); h.much++; return k
}

/** `way` is how the bullet flew, `tint` the paint on what it hit, `power` 1 for a rifle. */
export function impact(k: Kit, at: V, n: V, mat: string, way: V, tint = 0xffffff, power = 1) {
  const kind = surfaceOf(mat), w = WAYS[kind], c = dustOf(mat, tint), far = k.eye.position.distanceTo(at)
  if (kind === 'water') { water(k, at, power); return }
  p.copy(at).addScaledVector(n, 0.02); const sun = k.sun(back.copy(at).addScaledVector(n, 0.15)), floor = k.floor(p), wall = Math.abs(n.y) < 0.6
  // Most of it comes back along the wall's normal, some goes on the way a ball would bounce.
  back.copy(way).addScaledVector(n, -2 * way.dot(n)); out.copy(n).multiplyScalar(1.4).add(back).normalize()
  const dust = { r: c[0], g: c[1], bl: c[2], sun }, less = thin(at)
  if (w.mark && far < 70) k.holes.put(at, n, rnd(...w.size) * (0.75 + power * 0.25), kind === 'metal' && power > 1.4 ? 'dent' : w.mark, { hot: kind === 'metal' ? 1 : 0, up: kind === 'wood' && wall ? up.set(0, 1, 0) : undefined, life: 45, tint: kind === 'metal' || kind === 'glass' || kind === 'cloth' ? undefined : [0.42 + c[0], 0.42 + c[1], 0.42 + c[2]] })
  // One bright instant, so the eye goes there.
  if (kind === 'metal') {
    k.glow.add(p, 0, 0, 0, { life: 0.06, a: 0.22, b: 0.36, pic: pick(FRONT, 4), r: 11, g: 6.2, bl: 2.2, k: 0.9, soft: 0.02 })
    k.glow.add(p, 0, 0, 0, { life: 0.1, a: 0.5, b: 0.7, pic: SOFT, r: 3, g: 1.3, bl: 0.35, k: 0.6, soft: 0.15 }); k.flares.add(p, 5, 2.8, 1, 3.5, 0.09)
  } else if (w.sparks) k.glow.add(p, 0, 0, 0, { life: 0.045, a: 0.13, b: 0.2, pic: GLINT, r: 7, g: 4.2, bl: 1.8, k: 0.8, soft: 0.02 })
  sparks(k, p, out, k.some(p, w.sparks * power), kind === 'metal' ? 8.5 : 5, kind === 'metal' ? 2.6 : 1.6, floor)
  if (kind === 'metal') for (let i = 0; i < 3; i++) k.glow.add(p, out.x * rnd(1, 3) + any(1.4), rnd(1, 3.4), out.z * rnd(1, 3) + any(1.4), { life: rnd(0.6, 1.2), a: 0.016, b: 0.007, pic: EMBER, r: 10, g: 4, bl: 0.9, heat: 1, fall: 9, drag: 1, floor: floor + 0.01, bounce: 0.4, fade: 0.4, soft: 0.02 })
  if (w.jet) {
    // Streams of dust to every side at once, then a thin cloud that is soon gone: whoever is shot at must not vanish in it.
    const big = w.jet * (0.7 + power * 0.3)
    for (let i = 0; i < (wall ? 2 : 1); i++) k.smoke.add(v.copy(p).addScaledVector(n, 0.05 + i * 0.12), n.x * i * 1.4, n.y * i * 1.4, n.z * i * 1.4, { life: rnd(0.4, 0.55) + i * 0.14, a: (0.54 - i * 0.15) * big, b: rnd(0.68, 0.84) * (1 - i * 0.2) * big, pic: SPIKES[i] + 2, many: 14, ...dust, k: (0.74 - i * 0.24) * less, drag: 4, soft: 0.04, fall: i })
    k.smoke.add(p, out.x * 0.4, out.y * 0.4, out.z * 0.4, { life: rnd(0.34, 0.5), a: 0.27 * big, b: rnd(0.36, 0.5) * big, how: JET, long: rnd(2.2, 3), pic: JETS[pick(0, 2)] + 3, many: 29, ...dust, k: 0.5 * less, drag: 3, rot: Math.random() < 0.5 ? 0 : 3, soft: 0.05 })
    if (!wall) k.smoke.add(v.copy(p).addScaledVector(n, 0.1 * w.jet), 0, 0, 0, { life: rnd(0.7, 1), a: 0.35 * w.jet, b: 0.62 * w.jet, pic: KICK, many: 32, rot: 0, ...dust, k: 0.34 * less, soft: 0.1 })
  }
  for (let i = 0; i < k.some(p, 2) && w.dust > 0.1; i++) k.smoke.add(p, out.x * rnd(0.8, 2.6) + any(0.4), out.y * rnd(0.8, 2.6) + any(0.4), out.z * rnd(0.8, 2.6) + any(0.4), { life: rnd(0.6, 1.3), a: 0.4 * w.dust ** 0.5, b: rnd(0.6, 1) * w.dust ** 0.5, pic: PUFF[i & 1] + 11, many: 21, ...dust, k: 0.2 * Math.min(1.25, w.dust) * less, drag: 4, spin: any(0.7), windy: 0.8, soft: 0.25, fall: kind === 'sand' || kind === 'dirt' ? 0.3 : 0 })
  // Grit that shoots out in straight lines.
  if (w.dust > 0.3) for (let i = 0, m = k.some(p, 9); i < m; i++) { const s = rnd(4, 11); k.smoke.add(p, out.x * s + any(6), out.y * s + any(6), out.z * s + any(6), { life: rnd(0.08, 0.22), a: rnd(0.014, 0.03), b: 0.03, how: STREAK, long: rnd(0.035, 0.06), pic: PUFF[1] + 20, ...dust, k: 0.55, drag: 6, soft: 0.02 }) }
  if (far < 50) for (let i = 0, m = k.some(p, w.chips * (0.6 + power * 0.4)); i < m; i++) { const s = rnd(0.8, 6); chip(k, w.chip, p, out.x * s + any(1.5), out.y * s + any(1.2) + 0.9, out.z * s + any(1.5), c, floor) }
  if (kind === 'glass') for (let i = 0; i < 5; i++) k.glow.add(p, out.x * rnd(0.5, 3) + any(1.2), rnd(0, 2), out.z * rnd(0.5, 3) + any(1.2), { life: rnd(0.12, 0.4), a: 0.03, b: 0.06, pic: i & 1 ? GLINT : SHARD, r: 2.2, g: 2.8, bl: 3, k: 0.4 + sun * 0.6, fall: 9, spin: any(9) })
}

/** Something small hits the water: a crown, a thin column and rings. */
export function water(k: Kit, at: V, power: number) {
  const s = 0.55 + power * 0.35, sun = k.sun(at), wet = { r: 0.68, g: 0.82, bl: 0.92, heat: 1, sun }
  p.copy(at).setY(at.y + 0.17 * s); k.smoke.add(p, 0, 0, 0, { life: 0.45, a: 0.5 * s, b: 0.75 * s, pic: CROWN, many: 16, rot: 0, ...wet, k: 0.8, fade: 0.35, soft: 0.05 })
  p.y = at.y; k.smoke.add(p, 0, 1, 0, { life: 0.55, a: 0.24 * s, b: 0.42 * s, how: JET, long: 2.7, pic: SPRAY, many: 16, ...wet, k: 0.8, fade: 0.4, soft: 0.05 })
  rings(k, at, 0.9 * s, sun, 2)
  for (let i = 0; i < 9; i++) k.smoke.add(p, any(0.9), rnd(1.6, 4.4) * s, any(0.9), { life: rnd(0.35, 0.75), a: rnd(0.02, 0.045), b: 0.015, pic: 448 + (i % 6), ...wet, fall: 11, soft: 0.02 })
}
/** Rings that run out over the water. */
export function rings(k: Kit, at: V, size: number, sun: number, n = 2, strong = 1) {
  const m = 0.03 + sun * 0.16
  for (let i = 0; i < n; i++) k.glow.add(v.copy(at).setY(at.y + 0.02), 0, 1, 0, { life: rnd(1, 1.4), a: size * 0.25, b: size * rnd(1.5, 2.1), how: FLAT, pic: i & 1 ? SHOCK : RING, r: m, g: m * 1.05, bl: m * 1.1, k: strong * (1 - i * 0.22), rise: 0.05, wait: i * 0.16, soft: 0.01 })
}

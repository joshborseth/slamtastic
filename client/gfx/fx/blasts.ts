/** Things that go off: the grenade, and the bomb. */
import { uniforms } from '../materials.ts'
import { FACE, FLAT, JET, STREAK } from './bits.ts'
import { any, BLAST, EMBER, FLAME, JETS, KICK, pick, PUFF, RAYS, rnd, SHOCK, SOFT, SPARK, STAR, V, type Kit } from './kit.ts'
import { chip } from './impacts.ts'
import { dustOf, surfaceOf } from './surface.ts'

const p = new V(), n = new V(), d = new V(), DOWN = new V(0, -1, 0)
const SOOT = { r: 0.095, g: 0.086, bl: 0.08 }
/** Smoke of burning fuel. Unlike soot it stays black when it gets old. */
const BLACK = { r: 0.05, g: 0.046, bl: 0.043 }
/** Smoke rolls out of the shade, and its upper parts pass light down. */
const SHADE = 0.24

/** A fragment that draws a tail of smoke behind it. The whole way is known when it starts, so each puff is born where it will pass. */
function comet(k: Kit, at: V, x: number, y: number, z: number, life: number, size: number, sun: number) {
  const steps = Math.round(life * 26 * Math.max(1, size * 2.4))
  for (let i = 1; i < steps; i++) { const t = (i / steps) * life, e = 1 - i / steps; p.set(at.x + x * t, at.y + y * t - 5.5 * t * t, at.z + z * t); k.smoke.add(p, x * 0.05 + any(0.15), any(0.2), z * 0.05 + any(0.15), { life: rnd(0.5, 1.1), a: size * 0.8 * e + 0.1, b: size * (0.9 + 1.4 * e), pic: PUFF[i & 1] + 8, many: 24, r: 0.17, g: 0.155, bl: 0.145, k: 0.42 * e + 0.1, windy: 0.7, spin: any(1), sun, wait: t, soft: 0.2 }) }
  k.glow.add(at, x, y, z, { life, a: size * 0.5, b: size * 0.12, how: STREAK, long: 0.035, pic: EMBER, r: 12, g: 5, bl: 1.2, fall: 11, fade: 0.5, heat: 0.8 })
}

/** `big` is 1 for a grenade. `mat` is the ground it goes off on. `oily` is a blast with black smoke that stays: that of a grenade is gone in a second, so nobody is lost behind it in a fight. */
export function explosion(k: Kit, at: V, big: number, mat = 'concrete', comets = 5, oily = false) {
  const t = k.cast(p.copy(at).setY(at.y + 0.3), DOWN, 2.5, n), low = t < 2.5, ground = low ? at.y + 0.3 - t : at.y, floor = low ? ground : k.floor(at), c = dustOf(mat), kind = surfaceOf(mat), sun = Math.max(SHADE, k.sun(d.copy(at).setY(at.y + 1.2)))
  const mid = new V(at.x, Math.max(at.y, ground + 0.6 * big), at.z), S = 5.4 * big, soil = { r: c[0] * 0.42, g: c[1] * 0.4, bl: c[2] * 0.38, sun }
  // At night the eyes are wide open, and the light of a day's blast would leave nothing but white.
  const sky = uniforms.uGlow.value, lamp = big * Math.min(1, Math.max(0.35, (sky.r + sky.g + sky.b) / 2.2))
  k.flares.add(mid, 380 * lamp, 210 * lamp, 80 * lamp, 20 + 10 * big, 0.3); k.flares.add(mid, 42 * lamp, 16 * lamp, 3.6 * lamp, 13 * big, 1.1); k.jolt(at, 7 * big)
  k.bend(mid, true, S * 0.5, S * 3.4, 0.32, 1.3); k.bend(p.copy(mid).setY(mid.y + 0.7 * big), false, S * 0.8, S * 1.3, 1.5, 0.8, 0.9)
  // An instant of white, then the ball of fire that turns into smoke.
  k.glow.add(mid, 0, 0, 0, { life: 0.08, a: S * 1.3, b: S * 2, pic: SOFT, r: 15, g: 10, bl: 5, soft: 1 })
  k.glow.add(mid, 0, 0, 0, { life: 0.1, a: S * 0.7, b: S * 1.35, pic: STAR, r: 14, g: 8.5, bl: 3.6, soft: 0.4 })
  k.glow.add(mid, 0, 0, 0, { life: 0.13, a: S * 0.8, b: S * 1.8, pic: RAYS, r: 7, g: 3.4, bl: 1.1, k: 0.7, soft: 0.4 })
  const soot = oily ? BLACK : SOOT, stay = oily ? { r: 0.075, g: 0.069, bl: 0.064 } : { r: 0.27, g: 0.255, bl: 0.24 }, fire = { ...soot, heat: 7.5, sun, many: 64, pic: BLAST, soft: 0.7, floor: ground }
  k.smoke.add(mid, 0, 1.1, 0, { life: oily ? 2.3 : 1.05, a: S * 0.85, b: S * 1.2, rot: any(0.25), ...fire, windy: 0.8 })
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + any(0.6); k.smoke.add(p.set(mid.x + Math.cos(a) * 0.55 * big, mid.y + any(0.3) * big, mid.z + Math.sin(a) * 0.55 * big), Math.cos(a) * 3.4 * big, rnd(0.8, 3) * big, Math.sin(a) * 3.4 * big, { life: oily ? 1.5 + i * 0.6 : 0.7 + i * 0.15, a: S * 0.45, b: S * rnd(0.6, 0.85), rot: any(3), ...fire, drag: 2.4, windy: 0.6, wait: i * 0.02 }) }
  for (let i = 0; i < 5; i++) { d.set(any(1), rnd(0, 1), any(1)).normalize(); k.smoke.add(mid, d.x * 4 * big, d.y * 4 * big, d.z * 4 * big, { life: rnd(0.55, 0.95), a: S * 0.22, b: S * 0.46, pic: FLAME, many: 32, ...soot, k: 0.9, heat: 5.5, drag: 4, spin: any(1), sun, soft: 0.5 }) }
  if (low) {
    // The pressure runs out over the ground and takes the dust with it.
    k.glow.add(p.set(at.x, ground + 0.05, at.z), n.x, n.y, n.z, { life: 0.26, a: S * 0.4, b: S * 2.9, how: FLAT, pic: SHOCK, r: 2.6, g: 1.9, bl: 1.3, k: 0.5, soft: 0.01 })
    for (let i = 0, m = 16; i < m; i++) { const a = (i / m) * 6.283 + any(0.2), s = rnd(7, 11) * big; k.smoke.add(p.set(at.x + Math.cos(a) * 0.4, ground + 0.28 * big, at.z + Math.sin(a) * 0.4), Math.cos(a) * s, 0.1, Math.sin(a) * s, { life: rnd(1.1, 2), a: 0.9 * big, b: rnd(1.9, 3) * big, pic: i % 3 ? PUFF[i & 1] + 10 : KICK + 6, many: 22, rot: i % 3 ? NaN : 0, ...soil, r: c[0] * 0.8, g: c[1] * 0.8, bl: c[2] * 0.8, k: 0.27, drag: 3.6, windy: 0.5, soft: 0.45 }) }
    // Earth thrown up in tongues.
    const earth = kind === 'metal' || kind === 'wood' ? 4 : 8
    for (let i = 0; i < earth; i++) { const a = (i / earth) * 6.283 + any(0.3), out = rnd(0.55, 1.5); d.set(Math.cos(a) * out, 1, Math.sin(a) * out).normalize(); k.smoke.add(p.set(at.x + Math.cos(a) * 0.7 * big, ground, at.z + Math.sin(a) * 0.7 * big), d.x * 1.2, d.y * 1.2, d.z * 1.2, { life: rnd(0.7, 1.25), a: 0.5 * big, b: rnd(0.8, 1.2) * big, how: JET, long: rnd(2.2, 3.4), pic: JETS[i & 1], many: 32, ...soil, k: 0.5, wait: 0.05, rise: 0.12, drag: 1.5, soft: 0.3, rot: i & 2 ? 0 : 3 }) }
    const to = p.set(at.x, ground, at.z).clone(), face = n.clone(); k.stains.put(to, face, 3.6 * big, 'scorch', { life: 70, hot: 1.4 })
  }
  // Smoke that stays, rolls and drifts off. It is thickest while the fire still burns and thins from then on, so the cloud never goes all at once.
  for (let i = 0; i < 7; i++) { const up = i / 7; k.smoke.add(p.set(mid.x + any(1.5) * big, mid.y + up * 1.7 * big, mid.z + any(1.5) * big), any(0.9), rnd(0.5, 1) + up * 1.6 + (oily ? 0 : 1.1), any(0.9), { life: oily ? 2.6 + i * 0.36 : 1.1 + i * 0.2, a: S * 0.4, b: S * rnd(0.6, 1), pic: PUFF[i & 1] + 4, many: 28, ...stay, k: (0.62 - 0.1 * up) * (oily ? 1 : 0.55), drag: 0.7, windy: 1.5, spin: any(0.45), rise: 0.12, fade: 1, wait: 0.2 + i * 0.05, sun, soft: 0.8, floor: ground }) }
  for (let i = 0, m = k.some(at, 54); i < m; i++) { d.set(any(1), rnd(-0.1, 1), any(1)).normalize(); const s = rnd(5, 19) * big ** 0.5; k.glow.add(mid, d.x * s, d.y * s, d.z * s, { life: rnd(0.3, 1.2), a: rnd(0.02, 0.04), b: 0.008, how: STREAK, long: 0.026, pic: SPARK, r: 12, g: 5.6, bl: 1.5, heat: 0.8, fall: 11, drag: 1.3, floor: floor + 0.02, bounce: 0.4, fade: 0.4, soft: 0.05 }) }
  for (let i = 0; i < 16; i++) k.glow.add(p.set(mid.x + any(1), mid.y + rnd(0, 1.2), mid.z + any(1)), any(1.6), rnd(0.6, 2.4), any(1.6), { life: rnd(1.4, 3.2), a: rnd(0.02, 0.045), b: 0.01, pic: EMBER, r: 10, g: 3.6, bl: 0.7, heat: 0.8, drag: 1, wobble: 0.5, windy: 1, rise: 0.1, wait: rnd(0.1, 0.4) })
  for (let i = 0, m = k.some(at, 26); i < m; i++) { d.set(any(1), rnd(0.35, 1.3), any(1)).normalize(); const s = rnd(4, 12) * big ** 0.5; chip(k, kind === 'wood' ? 'splinter' : 'lump', mid, d.x * s, d.y * s, d.z * s, [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], floor, rnd(1.4, 3.6)) }
  for (let i = 0; i < comets; i++) { const a = i * 1.256 + any(0.4), s = rnd(4, 7.5) * big ** 0.5; comet(k, mid, Math.cos(a) * s, rnd(4, 8) * big ** 0.5, Math.sin(a) * s, rnd(0.6, 1), 0.32 * big, sun) }
}

/** The bomb takes the whole site with it: a flash that empties the sky, one blast after another, a ball of fire that climbs into the head of a black pillar, and a foot that goes on burning. */
export function boom(k: Kit, at: V, mat = 'concrete') {
  const ground = Math.max(k.floor(at), at.y - 1), sun = Math.max(SHADE, k.sun(d.copy(at).setY(at.y + 3))), c = dustOf(mat), foot = new V(at.x, ground, at.z); k.shake = 1
  explosion(k, at, 2.5, mat, 0, true)
  k.glow.add(p.copy(at).setY(at.y + 2), 0, 0, 0, { life: 0.22, a: 22, b: 40, pic: SOFT, r: 16, g: 12, bl: 8, k: 0.9, soft: 3 })
  k.glow.add(p.set(at.x, ground + 0.1, at.z), 0, 1, 0, { life: 0.7, a: 4, b: 58, how: FLAT, pic: SHOCK, r: 3, g: 2.2, bl: 1.6, k: 0.6, soft: 0.01 }); k.bend(p, true, 6, 70, 0.9, 2.4); k.bend(p.setY(at.y + 5), false, 9, 14, 4, 1.4, 1.5)
  k.flares.add(p.copy(at).setY(at.y + 3), 5200, 3000, 1300, 60, 0.7)
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + any(0.4), r = rnd(2, 4.6), to = new V(at.x + Math.cos(a) * r, at.y + rnd(0, 2.2), at.z + Math.sin(a) * r); k.later(0.1 + i * 0.16 + any(0.04), () => { explosion(k, to, rnd(1.1, 1.7), mat, 0, true); k.shake = Math.max(k.shake, 0.7) }) }
  // A low ring of pale dust runs out over the ground and leaves the pillar standing alone.
  for (let i = 0; i < 42; i++) { const a = (i / 42) * 6.283 + any(0.07), s = rnd(29, 37); k.smoke.add(p.set(at.x + Math.cos(a) * 2, ground + 0.7, at.z + Math.sin(a) * 2), Math.cos(a) * s, 0.25, Math.sin(a) * s, { life: rnd(3, 4.6), a: 1.5, b: rnd(3.4, 4.8), pic: i % 3 ? PUFF[i & 1] : KICK, rot: i % 3 ? NaN : 0, many: 32, r: c[0], g: c[1], bl: c[2], k: 0.62, drag: 2.3, windy: 0.7, sun, soft: 1, floor: ground, wait: rnd(0, 0.08), spin: any(0.2) }) }
  // The ball of fire that climbs, rolls over and becomes the head of the pillar.
  for (let i = 0; i < 9; i++) { const a = i * 2.4, o = i ? rnd(1.4, 2.6) : 0; k.smoke.add(p.set(at.x + Math.cos(a) * o * 0.4, at.y + 2, at.z + Math.sin(a) * o * 0.4), Math.cos(a) * o * 1.5, rnd(11, 14) - o, Math.sin(a) * o * 1.5, { life: rnd(3.2, 4.4), a: 3.6, b: rnd(6.5, 8.5), pic: BLAST, many: 64, rot: any(3), ...BLACK, heat: 8, k: 0.95, drag: 0.85, windy: 1.2, wait: 0.12 + i * 0.05, sun, soft: 1.5 }) }
  // Black smoke that the foot feeds as long as it burns. The later it leaves, the thinner it is.
  for (let i = 0; i < 46; i++) { const h = i / 46, black = rnd(0.035, 0.065) + h * 0.03; k.smoke.add(p.set(at.x + any(1.5), ground + rnd(0.6, 1.8), at.z + any(1.5)), any(0.9), rnd(6.5, 9) - h * 5, any(0.9), { life: rnd(3.8, 5), a: rnd(2, 3) + h * 0.8, b: rnd(5, 7.5) - h * 1.5, pic: PUFF[i & 1] + 4, many: 28, r: black * 1.08, g: black, bl: black * 0.95, k: 0.85 - h * 0.35, drag: 0.55, windy: 1.5, spin: any(0.25), rise: 0.06, fade: 0.65, wait: 0.35 + h * 5.2, sun, soft: 0.9 }) }
  // Its fire: one in the middle that dies down, and pieces of the site that burn around it.
  for (let i = 0; i < 36; i++) { const h = i / 36, by = i % 3 ? 0 : 1, a = i * 1.9, r = by ? rnd(2.8, 5) : rnd(0, 1.7), much = (by ? 0.8 : 1.4) * (1 - h * 0.35); k.smoke.add(p.set(at.x + Math.cos(a) * r, ground + 0.5 * much, at.z + Math.sin(a) * r), any(0.4), rnd(2.2, 4) * much, any(0.4), { life: rnd(1, 1.6), a: 1.8 * much, b: rnd(2.8, 4) * much, pic: FLAME, many: 32, ...BLACK, heat: 6, k: 0.9, drag: 0.8, windy: 0.8, spin: any(0.4), wait: 0.3 + h * 5.4, sun, soft: 0.6 }) }
  for (let i = 0; i < 5; i++) k.later(0.7 + i * 0.75, () => k.flares.add(foot.clone().setY(ground + 1.6), 130 - i * 18, 52 - i * 7, 11, 15, 1.5))
  // What is thrown up: pieces with tails of smoke, lumps that bounce, and embers that sail off with the wind.
  for (let i = 0; i < 9; i++) { const a = i * 0.698 + any(0.25), s = rnd(7, 14); comet(k, at, Math.cos(a) * s, rnd(9, 16), Math.sin(a) * s, rnd(1.2, 1.9), 0.75, sun) }
  for (let i = 0, m = k.some(at, 24); i < m; i++) { const a = rnd(0, 6.283), s = rnd(3, 13); chip(k, i % 4 ? 'lump' : 'splinter', p.set(at.x, at.y + 0.6, at.z), Math.cos(a) * s, rnd(8, 18), Math.sin(a) * s, [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], ground, rnd(5, 11)) }
  for (let i = 0; i < 64; i++) { const a = rnd(0, 6.283), s = rnd(0.5, 6); k.glow.add(p.set(at.x + any(1.5), at.y + rnd(0.5, 2.5), at.z + any(1.5)), Math.cos(a) * s, rnd(3, 13), Math.sin(a) * s, { life: rnd(2.2, 5), a: rnd(0.06, 0.13), b: 0.03, pic: EMBER, r: 11, g: 4.2, bl: 0.8, heat: 0.7, drag: 0.9, wobble: 1.2, windy: 1.6, rise: 0.05, fade: 0.5, wait: rnd(0.2, 3) }) }
}

/** Whether the light of a grenade is on. It blinks faster as its time runs out. */
export const lit = (age: number) => Math.sin(age * age * 9 + age * 6) > 0.4
/** A grenade in the air: a thin line of smoke behind it, and a light that gets faster. Called every frame. */
export function trail(k: Kit, from: V, to: V, age: number) {
  const l = from.distanceTo(to); if (l > 0.02 && l < 3) for (let s = Math.random() * 0.1; s < l; s += 0.1) k.smoke.add(p.copy(from).lerp(to, s / l), any(0.06), 0.1, any(0.06), { life: rnd(0.5, 0.8), a: 0.07, b: rnd(0.2, 0.3), pic: PUFF[pick(0, 2)] + 13, many: 19, r: 0.72, g: 0.71, bl: 0.69, k: 0.32, windy: 0.6, spin: any(1), rise: 0.1 })
  const on = lit(age)
  k.glow.add(to, 0, 0, 0, { life: 0.001, a: on ? 0.34 : 0.14, b: 0.3, pic: SOFT, r: 9, g: 1.6, bl: 0.4, k: on ? 0.9 : 0.4, fade: 0, how: FACE, soft: 0.05 })
  if (on) k.flares.add(to, 3.4, 0.6, 0.15, 2.5)
}

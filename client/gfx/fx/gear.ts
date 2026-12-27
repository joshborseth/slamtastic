/** Equipment: how each kind flies, so that everybody can tell what is coming, and what the stun, the smoke and the stim do when they go off. */
import { MathUtils } from 'three'
import * as L from '../../../shared/layout.ts'
import { FACE, FLAT, STREAK } from './bits.ts'
import { clamp } from '../../sums.ts'
import { any, ARC, GLINT, pick, PUFF, RAYS, RING, rnd, SHOCK, SOFT, SPARK, SPECK, STAR, V, type Kit } from './kit.ts'
import { sparks } from './impacts.ts'

const p = new V(), q = new V()
/** A line of light behind something that flies. Its pieces overlap, so it burns evenly, and it covers what is behind it, so it shows before a bright sky. */
const line = (k: Kit, from: V, to: V, l: number, r: number, g: number, b: number, wide: number, life: number) => { if (Math.random() < l / 0.35) k.beams.add(q.copy(to).addScaledVector(p.copy(from).sub(to), 1.3 / l), to, r, g, b, wide, life) }
const COLD = { r: 6, g: 9, bl: 15 }

/** How far a semtex is through its beep, from 0 to 1. The light is on for the first part of it. */
const beep = (age: number) => (age * 2.6 + age * age * 2.4) % 1, BEEP = 0.42
/** Whether the light on something is on, `age` seconds after it was thrown. It blinks faster and faster as its time runs out. */
export const lit = (kind: number, age: number) => (kind === L.T_SEMTEX ? beep(age) < BEEP : Math.sin(age * age * 9 + age * 6) > 0.4)
/** Something in the air, or lying there, called every frame. A frag draws a thin line of dark smoke and blinks orange, a semtex burns a red line and beeps, a stun leaves cold sparks and a smoke a thick white tail. */
export function trail(k: Kit, kind: number, from: V, to: V, age: number) {
  // What we have just let go of is right before our eye: there its light would fill the picture. What lies at our feet later on still warns us.
  const off = to.distanceTo(k.eye.position), far = Math.max(clamp((off - 1) / 6), clamp((age - 0.4) / 0.2)), l = from.distanceTo(to), moves = l > 0.02 && l < 3 && off > 1.4, every = (gap: number, put: (at: V) => void) => { if (moves) for (let s = Math.random() * gap; s < l; s += gap) put(p.copy(from).lerp(to, s / l)) }
  if (kind === L.T_SMOKE) {
    every(0.12, at => k.smoke.add(at, any(0.25), rnd(0, 0.3), any(0.25), { life: rnd(0.5, 0.8), a: 0.12, b: rnd(0.34, 0.5), pic: PUFF[pick(0, 2)] + 8, many: 24, r: 0.78, g: 0.79, bl: 0.8, k: 0.55, windy: 0.6, drag: 2, spin: any(1.2), rise: 0.06 }))
    return
  }
  if (kind === L.T_STUN) {
    every(0.16, at => k.glow.add(at, any(0.7), any(0.5), any(0.7), { life: rnd(0.2, 0.45), a: rnd(0.05, 0.1), b: 0.02, pic: pick(0, 2) ? GLINT : SPECK, ...COLD, k: 1, glow: 0.5, drag: 2, fall: 1.5 }))
    if (moves) line(k, from, to, l, 2.4, 4.6, 9, 0.05, 0.26)
    k.glow.add(to, 0, 0, 0, { life: 0.001, a: 0.3, b: 0.3, pic: SOFT, r: 3, g: 5.4, bl: 10, k: 0.8 * far, glow: 0.4, fade: 0, how: FACE, soft: 0.05 }); return
  }
  const on = lit(kind, age)
  if (kind === L.T_SEMTEX) {
    if (moves) line(k, from, to, l, 5, 0.12, 0.05, 0.1, 0.42)
    k.glow.add(to, 0, 0, 0, { life: 0.001, a: on ? 0.62 : 0.2, b: 0.5, pic: SOFT, r: 12, g: 0.6, bl: 0.25, k: (on ? 1 : 0.6) * far, glow: 0.35, fade: 0, how: FACE, soft: 0.05 })
    if (on) {
      // A white heart and a ring that runs out from it with every beep: a red light alone is lost on somebody in red.
      const f = beep(age) / BEEP, still = { life: 0.001, fade: 0, how: FACE, soft: 0.02 }
      k.glow.add(to, 0, 0, 0, { ...still, a: 0.62, b: 0.5, pic: GLINT, r: 14, g: 8, bl: 5, k: far, glow: 0.5 }); k.glow.add(to, 0, 0, 0, { ...still, a: 0.25 + 0.85 * f, b: 0.25 + 0.85 * f, pic: RING, r: 11, g: 2.4, bl: 0.7, k: (1 - f) ** 0.6 * far, glow: 0.35 }); k.flares.add(p.copy(to).setY(to.y + 0.1), 6 * far, 0.35 * far, 0.12 * far, 3)
    }
    return
  }
  every(0.1, at => k.smoke.add(at, any(0.06), 0.1, any(0.06), { life: rnd(0.5, 0.8), a: 0.09, b: rnd(0.24, 0.34), pic: PUFF[pick(0, 2)] + 9, many: 23, r: 0.1, g: 0.095, bl: 0.09, k: 0.62, windy: 0.6, spin: any(1), rise: 0.1 }))
  k.glow.add(to, 0, 0, 0, { life: 0.001, a: on ? 0.5 : 0.2, b: 0.3, pic: SOFT, r: 11, g: 3.6, bl: 0.5, k: (on ? 1 : 0.6) * far, glow: 0.4, fade: 0, how: FACE, soft: 0.05 }); if (on) k.flares.add(to, 4 * far, 1.1 * far, 0.15 * far, 2.5)
}
/** A semtex finds hold: it bites with a few sparks. */
export function stick(k: Kit, at: V) { k.glow.add(at, 0, 0, 0, { life: 0.12, a: 0.3, b: 0.55, pic: RING, r: 10, g: 0.8, bl: 0.3, soft: 0.05 }); sparks(k, at, p.set(0, 1, 0), 7, 2.5, 2.4, k.floor(at), 11, 2, 0.5) }

/** The stun goes off: hard, white and over at once, so it is seen by everybody and blinds nobody. */
export function stun(k: Kit, at: V) {
  const floor = k.floor(at), low = at.y - floor < 1.4, mid = new V(at.x, Math.max(at.y, floor + 0.35), at.z); k.jolt(at, 3); k.flares.add(mid, 190, 250, 380, 15, 0.16); k.flares.add(mid, 14, 20, 34, 9, 0.5); k.bend(mid, true, 1.4, 15, 0.34, 1.5)
  k.glow.add(mid, 0, 0, 0, { life: 0.09, a: 2.6, b: 3.6, pic: STAR, r: 12, g: 14, bl: 17, soft: 0.3 }); k.glow.add(mid, 0, 0, 0, { life: 0.16, a: 2.2, b: 4.4, pic: RAYS, ...COLD, k: 0.8, soft: 0.3 }); k.glow.add(mid, 0, 0, 0, { life: 0.12, a: 3, b: 4, pic: SOFT, ...COLD, k: 0.7, soft: 0.6 })
  // Two rings: one runs over the ground as far as it reaches, the other stands in the air.
  if (low) for (let i = 0; i < 2; i++) k.glow.add(p.set(at.x, floor + 0.05, at.z), 0, 1, 0, { life: 0.42 - i * 0.1, a: 1, b: 14 - i * 5, how: FLAT, pic: i ? SHOCK : RING, r: 2.6, g: 4, bl: 7, k: 0.75, fade: 0.8, wait: i * 0.05, soft: 0.01 })
  k.glow.add(mid, 0, 0, 0, { life: 0.3, a: 0.8, b: 6.5, pic: RING, r: 1.8, g: 2.8, bl: 5, k: 0.5, fade: 0.9, soft: 0.2 })
  for (let i = 0, m = k.some(at, 44); i < m; i++) { const y = rnd(-0.4, 1), a = Math.random() * 6.283, q = Math.sqrt(1 - Math.min(1, y * y)), s = rnd(4, 15); k.glow.add(mid, Math.cos(a) * q * s, y * s, Math.sin(a) * q * s, { life: rnd(0.15, 0.55), a: rnd(0.014, 0.03), b: 0.006, how: STREAK, long: 0.024, pic: SPARK, ...COLD, fall: 10, drag: 2.4, floor: floor + 0.02, bounce: 0.4, fade: 0.5, soft: 0.03 }) }
  for (let i = 0; i < 7; i++) k.glow.add(p.copy(mid).add(v3(1.1)), 0, 0, 0, { life: rnd(0.07, 0.16), a: rnd(0.5, 1.1), b: rnd(0.6, 1.3), pic: ARC, ...COLD, rot: any(3), wait: rnd(0, 0.22), soft: 0.1 })
  for (let i = 0; i < 5; i++) { const a = i * 1.256 + any(0.4); k.smoke.add(mid, Math.cos(a) * 2.6, rnd(0.2, 0.9), Math.sin(a) * 2.6, { life: rnd(0.45, 0.75), a: 0.5, b: rnd(1, 1.5), pic: PUFF[i & 1] + 8, many: 24, r: 0.74, g: 0.77, bl: 0.82, k: 0.2, drag: 4, windy: 0.6, spin: any(0.7), soft: 0.3 }) }
}
const w = new V(), v3 = (n: number) => w.set(any(n), any(n) * 0.7, any(n))
/** Somebody whom a stun has caught, in every frame that it lasts: small arcs run over them, front and back, so both sides see who cannot run. `at` is between the feet, `h` how tall they stand. */
export function dazed(k: Kit, at: V, h: number, dt: number) {
  if (Math.random() < dt * 60) { const a = Math.random() * 6.283; k.glow.add(p.set(at.x + Math.cos(a) * 0.3, at.y + rnd(0.35, 0.95) * h, at.z + Math.sin(a) * 0.3), 0, 0, 0, { life: rnd(0.06, 0.13), a: rnd(0.32, 0.6), b: rnd(0.36, 0.66), pic: ARC, ...COLD, k: 1, glow: 0.35, rot: any(3), soft: 0.02 }) }
  if (Math.random() < dt * 30) k.glow.add(p.set(at.x, at.y + h * rnd(0.55, 0.8), at.z), 0, 0, 0, { life: 0.1, a: 0.9, b: 1.1, pic: SOFT, r: 1.1, g: 2.1, bl: 4.6, k: 0.5, glow: 0.7, soft: 0.4 })
  if (Math.random() < dt * 9) k.glow.add(p.set(at.x + any(0.25), at.y + h * rnd(0.6, 1), at.z + any(0.25)), any(0.8), rnd(0.2, 1.4), any(0.8), { life: rnd(0.25, 0.5), a: 0.03, b: 0.01, pic: SPARK, how: STREAK, long: 0.03, ...COLD, fall: 5 })
  k.flares.add(p.set(at.x, at.y + h * 0.7, at.z), 0.7, 1.2, 2.4, 1.8)
}
/** The same as it is for those eyes themselves: sparks crawl along the edge of what they see, and the middle stays free. */
export function reels(k: Kit, dt: number) {
  if (Math.random() > dt * 15) return
  const a = Math.random() * 6.283, x = Math.cos(a) * rnd(0.8, 1.05), y = Math.sin(a) * rnd(0.42, 0.56), e = k.eye.matrixWorld.elements; p.copy(k.eye.position); p.x += e[0] * x + e[4] * y - e[8] * 0.75; p.y += e[1] * x + e[5] * y - e[9] * 0.75; p.z += e[2] * x + e[6] * y - e[10] * 0.75
  k.glow.add(p, 0, 0, 0, { life: rnd(0.07, 0.15), a: rnd(0.26, 0.4), b: rnd(0.3, 0.45), pic: ARC, r: 3, g: 4.6, bl: 8, k: 0.6, rot: any(3), soft: 0 })
}
/** A semtex that clings to those eyes themselves: the ring of every beep runs out past both sides of what they see, however wide that is, and the middle stays free. Told once the camera stands, or it would trail behind it. */
export function pinned(k: Kit, age: number) {
  if (!lit(L.T_SEMTEX, age)) return
  // So close that no wall comes between. What is near the eye is drawn paler, more so the wider it is, which is taken back here.
  const f = beep(age) / BEEP, { position: at, quaternion, projectionMatrix } = k.eye, far = 0.35, wide = (far / projectionMatrix.elements[0]) * (1.88 + 0.77 * f), pale = MathUtils.smoothstep(far, 0.15, Math.max(0.3, wide * 0.7))
  k.glow.add(p.set(0, 0, -far).applyQuaternion(quaternion).add(at), 0, 0, 0, { life: 0.001, a: wide, b: wide, pic: RING, r: 9, g: 0.5, bl: 0.2, k: 0.42 / pale * (1 - f) ** 0.5, glow: 0.35, fade: 0, how: FACE, soft: 0 })
  k.flares.add(p.copy(at).setY(at.y - 0.35), 7 * (1 - f), 0.4 * (1 - f), 0.15 * (1 - f), 3)
}
/** The can bursts: jets of white to every side, and the cloud is behind them. */
export function burst(k: Kit, at: V) {
  k.flares.add(at, 14, 13, 12, 5, 0.12); k.glow.add(at, 0, 0, 0, { life: 0.08, a: 0.5, b: 0.9, pic: STAR, r: 8, g: 7.4, bl: 6.6, soft: 0.1 }); const floor = k.floor(at), sun = Math.max(0.2, k.sun(p.copy(at).setY(at.y + 0.6)))
  for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + any(0.2), s = rnd(4, 8); k.smoke.add(p.set(at.x + Math.cos(a) * 0.2, Math.max(at.y, floor + 0.25), at.z + Math.sin(a) * 0.2), Math.cos(a) * s, rnd(0.2, 1.8), Math.sin(a) * s, { life: rnd(0.6, 1), a: 0.4, b: rnd(1.1, 1.7), pic: PUFF[i & 1] + 6, many: 26, r: 0.74, g: 0.75, bl: 0.76, k: 0.5, drag: 4, spin: any(0.6), sun, soft: 0.3 }) }
}
/** Somebody has taken a stim: a glint, and warm light that rises off them for a moment. */
export function stim(k: Kit, at: V, h = 1.8) {
  // Before the chest, on our side of it, or the body would hide it.
  p.set(at.x, at.y + h * 0.72, at.z); p.addScaledVector(q.copy(k.eye.position).sub(p).setY(0).normalize(), 0.42); k.flares.add(p, 5, 6, 2, 3, 0.35)
  k.glow.add(p, 0, 0, 0, { life: 0.34, a: 0.5, b: 0.95, pic: GLINT, r: 10, g: 12, bl: 4, k: 1, glow: 0.5, soft: 0.02, spin: 2 }); k.glow.add(p, 0, 0, 0, { life: 0.4, a: 0.5, b: 1, pic: SOFT, r: 2.4, g: 3.4, bl: 0.9, k: 0.6, glow: 0.5, soft: 0.1 })
  for (let i = 0; i < 12; i++) { const a = i * 0.524 + any(0.2); k.glow.add(p.set(at.x + Math.cos(a) * 0.34, at.y + rnd(0.2, 1) * h, at.z + Math.sin(a) * 0.34), 0, rnd(0.7, 1.7), 0, { life: rnd(0.4, 0.8), a: 0.09, b: 0.03, pic: i & 1 ? SPECK : GLINT, r: 7, g: 8.4, bl: 2.4, k: 1, glow: 0.4, wait: rnd(0, 0.18), rise: 0.15, soft: 0.02 }) }
}

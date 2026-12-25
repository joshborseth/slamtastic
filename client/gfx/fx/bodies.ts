/** Hits on people: what flies, what sprays, and what it leaves on the walls. And the moment somebody goes down. */
import { FACE, FLAT, JET, STREAK } from './bits.ts'
import { any, BURST, DROP, GLINT, HEX, LICK, pick, PUFF, RAYS, RING, rnd, SHARD, SOFT, SPRAY, STAR, THREAD, V, type Kit } from './kit.ts'
import { sparks } from './impacts.ts'

const p = new V(), n = new V(), d = new V(), side = new V()
const RED = { r: 0.2, g: 0.004, bl: 0.005 }, DEEP_RED = { r: 0.15, g: 0.003, bl: 0.004 }, DRY = [0.5, 0.3, 0.3] as const
type RGB = { r: number; g: number; b: number }

/** `way` is how the round flew, `much` the damage, `head` a hit to the head, `last` the one that did it. */
export function blood(k: Kit, at: V, way: V, much: number, head: boolean, last: boolean) {
  const big = (0.7 + Math.min(1, much / 70) * 0.5) * (head ? 1.35 : 1) * (last ? 1.25 : 1), sun = k.sun(at), floor = k.floor(at), wet = { ...RED, heat: 0.7, sun }
  // The side the round came in on, and the way out.
  p.copy(at).addScaledVector(way, -0.1); k.smoke.add(p, -way.x * 0.5, 0.2, -way.z * 0.5, { life: 0.24, a: 0.3 * big, b: 0.6 * big, pic: BURST + 1, many: 15, ...wet, k: 0.95, fade: 0.45, soft: 0.05 })
  k.smoke.add(at, way.x * 2.4, way.y * 2 + 0.3, way.z * 2.4, { life: 0.32, a: 0.3 * big, b: 0.48 * big, how: JET, long: 2.2, pic: SPRAY + 1, many: 15, ...wet, k: 0.95, fade: 0.4, soft: 0.05, rot: Math.random() < 0.5 ? 0 : 3 })
  for (let i = 0; i < (head || last ? 3 : 1); i++) k.smoke.add(at, way.x * rnd(0.6, 2.6) + any(0.5), rnd(0, 0.7), way.z * rnd(0.6, 2.6) + any(0.5), { life: rnd(0.3, 0.6), a: 0.2 * big, b: rnd(0.36, 0.58) * big, pic: PUFF[i & 1] + 9, many: 23, r: 0.2, g: 0.008, bl: 0.008, k: 0.4, drag: 4.5, spin: any(1.4), sun })
  for (let i = 0, m = k.some(at, (head ? 16 : 8) * (last ? 1.7 : 1)); i < m; i++) {
    const s = rnd(1, 7), long = Math.random() < 0.55
    k.smoke.add(at, way.x * s + any(1.5), way.y * s + rnd(-0.5, 2.6), way.z * s + any(1.5), { life: rnd(0.35, 0.95), a: long ? rnd(0.014, 0.03) : rnd(0.016, 0.042), b: 0.012, how: long ? STREAK : FACE, long: 0.03, pic: long ? pick(THREAD, 6) : pick(DROP, 6), ...DEEP_RED, heat: 1, sun, fall: 12, drag: 0.5, floor: floor + 0.01, soft: 0.02 })
  }
  if (head && last) for (let i = 0; i < 9; i++) k.chips.add(at, way.x * rnd(0, 4) + any(2), rnd(1, 4.5), way.z * rnd(0, 4) + any(2), rnd(2, 4), 12, 0.3, floor + 0.008, 0.15, rnd(0.015, 0.045), rnd(0.012, 0.03), rnd(0.01, 0.02), rnd(8, 22), 0.24, 0.02, 0.018, 0.7)
  // What goes through lands on whatever stands behind, a moment later.
  const shots = last ? 4 : much > 45 || head ? 2 : Math.random() < 0.7 ? 1 : 0
  for (let i = 0; i < shots; i++) {
    d.copy(way); d.x += any(0.12 + i * 0.12); d.y += any(0.12) - 0.05 - i * 0.12; d.z += any(0.12 + i * 0.12); d.normalize()
    const t = k.cast(p.copy(at), d, 4.5, n); if (t > 4.5) continue
    const to = p.clone().addScaledVector(d, t), face = n.clone(), run = d.clone(), size = rnd(0.5, 0.8) * (i ? 0.55 : 1) * big * (0.65 + t * 0.12)
    k.later(t / 11, () => k.stains.put(to, face, size, 'splat', { up: run, life: 50, tint: DRY }))
    if (Math.abs(n.y) < 0.4 && i === 0 && last) { const low = to.clone().setY(to.y - size * 0.45), down = new V(0, 1, 0); k.later(t / 11 + 0.15, () => k.stains.put(low, face, size * 0.8, 'drips', { up: down, life: 50, grow: 1.6, tint: DRY })) }
  }
  if (floor > -90) for (let i = 0; i < (last ? 3 : 1); i++) { const to = new V(at.x + way.x * rnd(0.2, 1.8) + any(0.5), floor, at.z + way.z * rnd(0.2, 1.8) + any(0.5)); if (k.cast(p.copy(to).setY(floor + 0.3), side.set(0, -1, 0), 0.5, n) < 0.5) k.later(rnd(0.3, 0.5), () => k.stains.put(to, UP, rnd(0.25, 0.55) * big, 'drops', { life: 45, tint: DRY })) }
}
const UP = new V(0, 1, 0)

/** The plates take the round: a piece of light in the colours of who wears them. */
export function armour(k: Kit, at: V, way: V, c: RGB, much: number, broke: boolean) {
  const m = 0.7 + Math.min(1, much / 60) * 0.6; p.copy(at).addScaledVector(way, -0.12)
  k.glow.add(p, -way.x, -way.y, -way.z, { life: 0.17, a: 0.2 * m, b: 0.46 * m, how: FLAT, pic: HEX, r: c.r * 4, g: c.g * 4, bl: c.b * 4, k: 0.85, soft: 0.02 })
  k.glow.add(p, 0, 0, 0, { life: 0.06, a: 0.2, b: 0.34 * m, pic: GLINT, r: 2 + c.r * 7, g: 2 + c.g * 7, bl: 2 + c.b * 7, k: 0.9, soft: 0.02 })
  k.flares.add(p, c.r * 5 + 0.6, c.g * 5 + 0.6, c.b * 5 + 0.6, 3.5, 0.1)
  for (let i = 0; i < (broke ? 16 : 5); i++) { const s = rnd(1.5, broke ? 8 : 5); k.glow.add(p, -way.x * s * 0.5 + any(s * 0.6), rnd(0, 2.6), -way.z * s * 0.5 + any(s * 0.6), { life: rnd(0.18, 0.5), a: rnd(0.07, 0.16), b: 0.04, pic: SHARD, r: 1 + c.r * 6, g: 1 + c.g * 6, bl: 1 + c.b * 6, fall: 7, drag: 2.5, spin: any(14), fade: 0.5, soft: 0.02 }) }
}

/** Somebody goes down. The ring says it is over, in the colour of whose side they were on. `mine` is ours to enjoy. */
export function kill(k: Kit, at: V, way: V, c: RGB, mine: boolean) {
  const m = mine ? 1 : 0.6, far = k.eye.position.distanceTo(at), big = 1 + Math.min(1.6, far / 32), hue = { r: 0.5 + c.r * 7, g: 0.5 + c.g * 7, bl: 0.5 + c.b * 7, soft: 0.05 }
  k.bend(at, true, 0.5 * big, 3.4 * big, 0.3, 0.6 * m); k.flares.add(at, c.r * 12 + 1, c.g * 12 + 1, c.b * 12 + 1, 7.5, 0.32)
  k.glow.add(at, 0, 0, 0, { life: 0.34, a: 0.3 * big, b: 2.5 * big, pic: RING, ...hue, glow: 0.6, k: 0.85 * m, fade: 0.8 })
  k.glow.add(at, 0, 0, 0, { life: 0.42, a: 0.2 * big, b: 1.7 * big, pic: RING, ...hue, k: 0.45 * m, fade: 0.9, wait: 0.07 })
  k.glow.add(at, 0, 0, 0, { life: 0.12, a: 0.7 * big, b: 1.35 * big, pic: STAR, r: 3 + c.r * 8, g: 3 + c.g * 8, bl: 3 + c.b * 8, k: m, soft: 0.05 })
  k.glow.add(at, 0, 0, 0, { life: 0.2, a: 1.2 * big, b: 2.4 * big, pic: RAYS, ...hue, k: 0.5 * m, spin: 1.5 })
  k.glow.add(at, 0, 0, 0, { life: 0.26, a: 2 * big, b: 3 * big, pic: SOFT, r: c.r * 2, g: c.g * 2, bl: c.b * 2, k: 0.6 * m, soft: 0.5 })
  for (let i = 0, q = Math.round((mine ? 30 : 16)); i < q; i++) {
    const s = rnd(2.5, 9), a = (i / q) * 6.283 + any(0.2), y = any(1); d.set(Math.cos(a), y, Math.sin(a)).normalize()
    k.glow.add(p.copy(at).addScaledVector(d, 0.15), d.x * s + way.x * 2, d.y * s + 1.4, d.z * s + way.z * 2, { life: rnd(0.3, 0.85), a: rnd(0.1, 0.26) * big ** 0.6, b: 0.05, pic: SHARD, ...hue, glow: 0.6, fall: 6, drag: 2.4, spin: any(16), fade: 0.5 })
  }
  sparks(k, at, UP, mine ? 14 : 8, 4, 5, k.floor(at), 1 + c.r * 9, 1 + c.g * 9, 1 + c.b * 9, 0.03)
}

/** The pack of somebody who went down goes on for a moment, badly. Called every frame, `age` seconds after the fall. */
export function failing(k: Kit, at: V, back: V, age: number, dt: number) {
  const left = 1 - age / 1.7; if (left <= 0) return
  // It fires in fits.
  const fit = Math.sin(age * 31) + Math.sin(age * 47 + 1.3) > 0.2 + age * 0.7 ? 1 : 0
  if (fit) {
    k.glow.add(at, back.x, back.y, back.z, { life: 0.001, a: 0.13 * left + 0.03, b: 0.1, how: JET, long: rnd(2, 4), pic: pick(LICK, 2), r: 9, g: 4, bl: 1.6, k: 0.8, fade: 0, soft: 0.05 })
    k.flares.add(at, 9 * left, 4.5 * left, 1.8 * left, 4)
    if (Math.random() < dt * 60) sparks(k, at, back, 2, 6, 2.2, k.floor(at))
  }
  if (Math.random() < dt * 34 * left) k.smoke.add(at, back.x * 0.8 + any(0.3), rnd(0.4, 1), back.z * 0.8 + any(0.3), { life: rnd(0.8, 1.6), a: 0.1, b: rnd(0.45, 0.8), pic: PUFF[pick(0, 2)], many: 32, r: 0.13, g: 0.125, bl: 0.12, k: 0.55, drag: 1.6, windy: 1, spin: any(1) })
}
/** What spreads under a body that has come to rest. */
export function pool(k: Kit, at: V) { const t = k.cast(p.copy(at).setY(at.y + 0.6), side.set(0, -1, 0), 3, n); if (t < 3) k.stains.put(p.addScaledVector(side, t), n, rnd(1.2, 1.8), 'pool', { life: 60, grow: 5, tint: DRY }) }

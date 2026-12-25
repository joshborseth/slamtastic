/** Hits on people: what flies, what sprays, and what it leaves on the walls. */
import { FACE, JET, STREAK } from './bits.ts'
import { any, BURST, DROP, LICK, pick, PUFF, rnd, SPRAY, THREAD, V, type Kit } from './kit.ts'
import { sparks } from './impacts.ts'

const p = new V(), n = new V(), d = new V(), side = new V()
const RED = { r: 0.2, g: 0.004, bl: 0.005 }, DEEP_RED = { r: 0.15, g: 0.003, bl: 0.004 }, DRY = [0.5, 0.3, 0.3] as const

/** `way` is how the round flew, `much` the damage, `head` a hit to the head, `last` the one that did it. */
export function blood(k: Kit, at: V, way: V, much: number, head: boolean, last: boolean) {
  const big = (0.7 + Math.min(1, much / 70) * 0.5) * (head ? 1.35 : 1) * (last ? 1.25 : 1), sun = k.sun(at), floor = k.floor(at), wet = { ...RED, heat: 0.7, sun }
  // The side the round came in on, and the way out.
  p.copy(at).addScaledVector(way, -0.2); k.smoke.add(p, -way.x * 0.5, 0.2, -way.z * 0.5, { life: 0.24, a: 0.3 * big, b: 0.6 * big, pic: BURST + 3, many: 13, ...wet, k: 0.95, fade: 0.45, soft: 0.05 })
  k.smoke.add(at, way.x * 2.4, way.y * 2 + 0.3, way.z * 2.4, { life: 0.32, a: 0.3 * big, b: 0.48 * big, how: JET, long: 2.2, pic: SPRAY + 1, many: 15, ...wet, k: 0.95, fade: 0.4, soft: 0.05, rot: Math.random() < 0.5 ? 0 : 3 })
  for (let i = 0; i < (head || last ? 3 : 1); i++) k.smoke.add(at, way.x * rnd(0.6, 2.6) + any(0.5), rnd(0, 0.7), way.z * rnd(0.6, 2.6) + any(0.5), { life: rnd(0.3, 0.6), a: 0.2 * big, b: rnd(0.36, 0.58) * big, pic: PUFF[i & 1] + 9, many: 23, r: 0.2, g: 0.008, bl: 0.008, k: 0.4, drag: 4.5, spin: any(1.4), sun })
  for (let i = 0, m = k.some(at, (head ? 16 : 8) * (last ? 1.7 : 1)); i < m; i++) {
    const s = rnd(1, 7), long = Math.random() < 0.55
    k.smoke.add(at, way.x * s + any(1.5), way.y * s + rnd(-0.5, 2.6), way.z * s + any(1.5), { life: rnd(0.35, 0.95), a: long ? rnd(0.014, 0.03) : rnd(0.016, 0.042), b: 0.012, how: long ? STREAK : FACE, long: 0.03, pic: long ? pick(THREAD, 6) : pick(DROP, 6), ...DEEP_RED, heat: 1, sun, fall: 12, drag: 0.5, floor: floor + 0.01, soft: 0.02 })
  }
  // The last one hangs in the air for as long as it takes them to fall.
  if (last) k.smoke.add(p, way.x * 0.7, 0.35, way.z * 0.7, { life: 0.55, a: 0.3 * big, b: 0.8 * big, pic: PUFF[0] + 9, many: 23, r: 0.2, g: 0.008, bl: 0.008, k: 0.38, drag: 3, spin: any(0.8), sun, soft: 0.1 })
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

/** The vest takes the round: dust out of the cloth and grit, thrown back toward whoever fired, and now and then a spark off the plate. `last` is the one that did it. */
export function vest(k: Kit, at: V, way: V, much: number, last: boolean) {
  const m = 0.75 + Math.min(1, much / 60) * 0.5, cloth = { r: 0.46, g: 0.41, bl: 0.34, sun: k.sun(at) }; p.copy(at).addScaledVector(way, -0.22); d.copy(way).multiplyScalar(-1)
  k.smoke.add(p, d.x * rnd(0.5, 1.2) + any(0.3), rnd(0.1, 0.5), d.z * rnd(0.5, 1.2) + any(0.3), { life: rnd(0.3, 0.42), a: 0.13 * m, b: 0.42 * m, pic: PUFF[pick(0, 2)] + 11, many: 21, ...cloth, k: 0.26, drag: 4, spin: any(1.2), soft: 0.05 })
  for (let i = 0, q = k.some(at, last ? 9 : 5); i < q; i++) { const s = rnd(2, 6.5); k.smoke.add(p, d.x * s + any(3), d.y * s + rnd(-1, 3), d.z * s + any(3), { life: rnd(0.09, 0.24), a: rnd(0.012, 0.024), b: 0.02, how: STREAK, long: rnd(0.03, 0.05), pic: PUFF[1] + 20, ...cloth, k: 0.7, drag: 5, soft: 0.02 }) }
  if (last || Math.random() < 0.4) sparks(k, p, d, last ? 5 : 3, 4, 1.8, k.floor(at), 9, 5, 1.8, 0.016)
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

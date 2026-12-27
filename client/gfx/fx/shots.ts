/** What leaves a gun: the flash, its light and smoke, the tracer and the spent brass. */
import { JET, STREAK } from './bits.ts'
import { any, BIG, FRONT, pick, PUFF, rnd, SIDE, SOFT, SPARK, V, WIDE, WISP, type Kit } from './kit.ts'
import { spawn } from './air.ts'
import { settings } from '../../settings.ts'

/** How each gun burns: pictures of the flash from the side, its length and width in metres, the star seen from the front, smoke, sparks, and how brightly it lights the place. */
type Fire = { side: number; sides: number; long: number; wide: number; star: number; smoke: number; sparks: number; light: number; line: number }
const FIRE: Fire[] = [
  { side: SIDE, sides: 4, long: 0.52, wide: 0.19, star: 0.26, smoke: 1, sparks: 3, light: 1, line: 1 },
  { side: SIDE, sides: 4, long: 0.32, wide: 0.13, star: 0.19, smoke: 0.7, sparks: 2, light: 0.75, line: 0.8 },
  { side: BIG, sides: 2, long: 0.95, wide: 0.52, star: 0.42, smoke: 3, sparks: 9, light: 2.2, line: 2 },
  { side: SIDE, sides: 4, long: 0.68, wide: 0.24, star: 0.32, smoke: 1.6, sparks: 4, light: 1.4, line: 1.3 },
  { side: SIDE, sides: 4, long: 0.28, wide: 0.13, star: 0.18, smoke: 0.7, sparks: 2, light: 0.7, line: 0.8 },
  { side: WIDE, sides: 2, long: 0.8, wide: 0.46, star: 0.32, smoke: 2.6, sparks: 12, light: 1.8, line: 0.6 },
  { side: SIDE, sides: 4, long: 0.66, wide: 0.24, star: 0.3, smoke: 1.3, sparks: 5, light: 1.25, line: 1.25 },
  { side: SIDE, sides: 4, long: 0.45, wide: 0.17, star: 0.24, smoke: 0.9, sparks: 3, light: 0.95, line: 0.95 },
  { side: SIDE, sides: 4, long: 0.36, wide: 0.14, star: 0.2, smoke: 0.75, sparks: 2, light: 0.8, line: 0.85 },
]
/** With a suppressor hardly any fire comes out, but more smoke. */
const HUSHED = FIRE.map(f => ({ ...f, long: f.long * 0.28, wide: f.wide * 0.42, star: f.star * 0.34, smoke: f.smoke * 1.3, sparks: 0, light: f.light * 0.1 }))
const GREY = { r: 0.62, g: 0.61, bl: 0.6 }, HOT = { r: 11, g: 5.6, bl: 1.7 }, at = new V()

/** Our own gun gets hot. It cools when it rests, and then it smokes. */
export class Barrel {
  private heat = 0; private last = -9; private next = 0; private aim = 0; private tip = new V()
  /** `at` is the muzzle in the world. `aim` is how far we look down the sights, where smoke would be in the way. */
  shot(k: Kit, at: V, aim: number) { this.tip.copy(at).applyMatrix4(k.eye.matrixWorldInverse); this.aim = aim; this.heat = Math.min(26, this.heat + (spawn.now - this.last < 0.4 ? 1 : 0.4)); this.last = spawn.now }
  update(k: Kit, dt: number) {
    const rest = spawn.now - this.last; if (rest < 0 || rest > 6) { this.heat = 0; this.last = -9 }
    this.heat = Math.max(0, this.heat - dt * (rest > 0.2 ? 4.5 : 1))
    if (k.gun && this.heat > 5) k.bend(at.copy(this.tip).applyMatrix4(k.eye.matrixWorld), false, 0.5, 0.5, 0.001, Math.min(0.5, this.heat * 0.035) * (1 - this.aim))
    if (!k.gun || this.heat < 5 || this.aim > 0.5 || rest < 0.12 || spawn.now < this.next) return
    this.next = spawn.now + 0.13
    // Up is up for the smoke, however the gun is held.
    const e = k.gun.root.matrixWorld.elements, l = Math.hypot(e[0], e[1], e[2]) || 1
    k.nearSmoke.add(at.set(any(0.004), 0, 0), e[1] / l * 0.16 + any(0.02), e[5] / l * 0.16, e[9] / l * 0.16 + any(0.02), { life: rnd(0.9, 1.4), a: 0.035, b: rnd(0.12, 0.17), pic: WISP + 4, many: 26, how: JET, long: 2.6, ...GREY, k: Math.min(0.3, this.heat * 0.022) * (1 - this.aim), rise: 0.15, fade: 0.6, drag: 0.6 })
  }
}

/** Fire at a muzzle. `held` is our own gun, seen from behind it. `aim` is how far we look down its sights, `hush` says that a suppressor is on it. */
export function flash(k: Kit, p: V, dir: V, gun: number, held: boolean, aim = 0, hush = false) {
  const list = hush ? HUSHED : FIRE, f = list[gun] ?? list[0], far = k.eye.position.distanceTo(p), burst = rnd(0.82, 1.18)
  // Our own flash shines from some way ahead, or it would bleach the gloves and the rail. That of others is dimmer: a street that flickers gold at every burst of a friend tires the eye.
  const soft = settings.dimFlashes ? 0.3 : 1, l = (held ? 20 * (1 - aim * 0.6) : 11 * (1 - aim * 0.7)) * soft, ahead = held ? Math.max(0.1, Math.min(1.5, k.cast(p, dir, 2, at) - 0.6)) : 0.25; at.copy(p).addScaledVector(dir, ahead); k.flares.add(at, l * f.light * burst, l * 0.6 * f.light * burst, l * 0.28 * f.light * burst, (held ? 7 : 5) + 4 * f.light, 0.075)
  if (held) {
    if (!k.gun) { k.smoke.add(at, dir.x * 2, dir.y * 2 + 0.2, dir.z * 2, { life: 0.7, a: 0.1, b: 0.7, pic: PUFF[0], many: 32, ...GREY, k: 0.2, drag: 3, windy: 1 }); return }
    // Down the sights only a lick of fire low at the muzzle, and no smoke: nothing may hide what we shoot at.
    // From the hip the muzzle is right beside the crosshair, so it is kept small there too, and the star is gone after two pictures: whoever stands behind it is seen between any two rounds.
    const s = burst * (0.56 - aim * 0.16), dim = (1 - aim * 0.3) * soft, low = -0.055 * aim
    at.set(0, low, -0.015); k.nearGlow.add(at, 0, 0, -1, { life: 0.055, a: f.wide * s, b: f.wide * s * 1.15, how: JET, long: f.long / f.wide, pic: pick(f.side, f.sides), ...HOT, k: 1.05 * dim, fade: 0.45, rot: Math.random() < 0.5 ? 0 : 3 })
    at.set(0, low, -0.04 - f.long * 0.12); if (aim < 0.6) k.nearGlow.add(at, 0, 0, -0.5, { life: 0.033, a: f.star * s, b: f.star * s * 1.2, pic: pick(FRONT, 4), ...HOT, k: 0.75 * (1 - aim) * soft, fade: 0.6 })
    if (aim < 0.6) k.nearGlow.add(at, 0, 0, 0, { life: 0.07, a: f.star * 1.7 * s, b: f.star * 2.1 * s, pic: SOFT, r: 3.4, g: 1.5, bl: 0.45, k: 0.4 * (1 - aim) * soft })
    // The brake vents to both sides, which shows beside the gun when the sight hides the muzzle.
    if (aim > 0.3 && !hush) for (let side = -1; side < 2; side += 2) { const w = Math.min(0.15, f.wide) * rnd(0.3, 0.6); k.nearGlow.add(at.set(side * 0.012, -0.03, -0.01), side, any(0.18), 0, { life: 0.05, a: w, b: w * 1.3, how: JET, long: rnd(1.3, 1.9), pic: pick(f.side, f.sides), ...HOT, k: 0.7 * aim * soft, fade: 0.5, rot: side < 0 ? 0 : 3 }) }
    at.set(0, low, -0.04 - f.long * 0.12)
    for (let i = 0; i < f.sparks; i++) k.nearGlow.add(at, any(1.6), any(1.6) * (1 - aim) - rnd(0.6, 1.6) * aim, -rnd(2, 7), { life: rnd(0.05, 0.13), a: 0.007, b: 0.003, how: STREAK, long: 0.018, pic: SPARK, ...HOT, drag: 5 })
    // One small puff from the hip, gone before the next but one.
    if (aim < 0.6) k.nearSmoke.add(at.set(0, 0, -0.08), any(0.12), 0.1 + any(0.06), -rnd(0.6, 1.4), { life: rnd(0.18, 0.3) * (1 + f.smoke * 0.12), a: f.star * 0.45, b: f.star * (0.8 + f.smoke * 0.2), pic: pick(0, 2) ? PUFF[0] : PUFF[1], many: 32, ...GREY, k: (0.07 + f.smoke * 0.035) * (1 - aim), drag: 5, spin: any(1.5), rise: 0.08 })
    at.copy(p).addScaledVector(dir, 0.7)
  } else {
    // From afar it is drawn larger to be seen at all, but never so large that it hides who fires.
    const s = burst * (1.05 + Math.min(0.7, far / 45)) * (1 - aim * 0.6), dim = 1 - aim * 0.5
    at.copy(p); k.glow.add(at, dir.x, dir.y, dir.z, { life: 0.055, a: f.wide * s, b: f.wide * s * 1.2, how: JET, long: f.long / f.wide, pic: pick(f.side, f.sides), ...HOT, k: 1.2 * dim, fade: 0.45, rot: Math.random() < 0.5 ? 0 : 3, soft: 0.05 })
    at.addScaledVector(dir, f.long * 0.25); k.glow.add(at, 0, 0, 0, { life: 0.05, a: f.star * s, b: f.star * s * 1.25, pic: pick(FRONT, 4), ...HOT, k: dim, fade: 0.6, soft: 0.05 })
    k.glow.add(at, 0, 0, 0, { life: 0.075, a: f.star * 2.2 * s, b: f.star * 2.8 * s, pic: SOFT, r: 3, g: 1.4, bl: 0.45, k: 0.4 * dim * dim, soft: 0.3 })
    if (far < 35) for (let i = 0; i < f.sparks; i++) k.glow.add(at, dir.x * rnd(3, 9) + any(2), dir.y * 6 + any(2), dir.z * rnd(3, 9) + any(2), { life: rnd(0.06, 0.16), a: 0.012, b: 0.004, how: STREAK, long: 0.02, pic: SPARK, ...HOT, drag: 4 })
  }
  // The smoke that stays where it was fired.
  if (far < 45 && aim < 0.5) for (let i = 0; i < Math.ceil(f.smoke / 2); i++) k.smoke.add(at, dir.x * rnd(1, 3) + any(0.25), dir.y * 2 + rnd(0.05, 0.4), dir.z * rnd(1, 3) + any(0.25), { life: rnd(0.5, 1), a: 0.09, b: rnd(0.4, 0.65) * (0.7 + f.smoke * 0.2), pic: PUFF[i & 1], many: 32, ...GREY, k: held ? 0.09 * (1 - aim) : 0.11, drag: 3.4, windy: 1, spin: any(0.6), rise: 0.08, soft: 0.3 })
}

/** The way a round took. `foe` rounds burn red. Only the ones of heavy rifles leave a trail. */
export function tracer(k: Kit, from: V, to: V, gun: number, foe: boolean, mine: boolean) {
  const f = FIRE[gun] ?? FIRE[0], l = from.distanceTo(to); if (l < 2.5) return
  const [r, g, b] = foe ? [12, 2.6, 0.4] : [10, 5.4, 1.7], thick = 0.1 * f.line
  if (gun === 2) {
    k.beams.add(from, to, r * 1.3, g * 1.3, b * 1.3, 0.09, 0.13, 0, 0, 1)
    k.beams.add(from, to, 0.85, 0.85, 0.87, 0.045, 1.3, 0, 0, mine ? 0.42 : 0.55, true)
    return
  }
  if (mine) {
    // Seen along its way it would be a bar across the picture: ours starts some way out, thin and quick.
    if (l > 7) k.beams.add(at.copy(from).lerp(to, 3.5 / l), to, r, g, b, thick * 0.45, l / 420 + 0.03, 420, Math.min(l * 0.35, 6), 1)
    return
  }
  const speed = 260, long = Math.min(l * 0.5, 7)
  k.beams.add(from, to, r, g, b, thick, l / speed + 0.02, speed, long, 1)
  k.beams.add(from, to, r * 0.5, g * 0.45, b * 0.4, thick * 0.5, 0.12, 0, 0, 0.3)
}
/** A round that flies past our head: a hot line close by, and the air it pushes. */
export function near(k: Kit, p: V, dir: V) {
  k.glow.add(p, dir.x * 90, dir.y * 90, dir.z * 90, { life: 0.07, a: 0.02, b: 0.01, how: STREAK, long: 0.035, pic: SPARK, r: 10, g: 3.4, bl: 1, k: 0.8 })
}
/** The spent brass leaves the gun. */
export function eject(k: Kit, p: V, out: V, gun: number, go: V) {
  k.brass.throw(p, out, gun, go)
}

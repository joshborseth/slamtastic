/** What belongs to the player: the sights, where it hurts from, health, the gun in hand, what there is to throw, and what can be done here.
 *  The middle of the screen belongs to the enemy: whatever has to stand near it is small, below the sights, and gone at once. */
import { bits, PERKS } from '../../shared/gear.ts'
import { GUN_NAMES } from '../gfx/guns.ts'
import { ALARM, FIGHT, HOT, INK, LEAN, NIGHT, OURS, SOFT, THEIR_NAME, WHITE, type Ink } from './ink.ts'
import { drawCook, drawCross, type Cross } from './cross.ts'
import { ease, part, say } from './say.ts'
import type { Frame } from './types.ts'

/** Which ways the marks of a hit point: outward to the corners, or level for one of ours. */
const TICKS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const, BARS = [[1, 0], [-1, 0]] as const
const RED = 0xff3a24, DULL = 0x8b9499, BAD = 0xff6552, RAD = Math.PI / 180
/** How high the plates beside the rounds are, in steps. */
const TALL = 2.9
/** For so many seconds of a life its perks can be read. */
const NEW = 5
export class Body {
  private hurts: { yaw: number; age: number; power: number }[] = []
  private hitAge = 9; private head = false; private dead = false; private vain = false; private mate = false
  private living = false; private calm = 0; private lastHp = 100; private struck = 9; private shown = 1
  private gap = 20; private cross = 0; private legs = 0; private full = 9; private rested = 1; private gun = -1; private held = 9; private ammo = 0; private filled = 9; private few = 0
  start() { this.lived = 0; this.hurts = []; this.gun = -1; this.held = 0; this.hitAge = 9; this.lastHp = 100; this.shown = 1 }
  hit(head: boolean, dead: boolean) { if (this.hitAge < 0.2 && this.dead && !dead) return; this.hitAge = 0; this.head = head; this.dead = dead; this.vain = this.mate = false }
  /** It met one of ours, who feels it with friendly fire: two level bars in our own colour, nothing like the mark of a hit. */
  friend() { this.hitAge = 0; this.head = this.dead = false; this.vain = this.mate = true }
  /** A round that met somebody who cannot be hurt yet. */
  blocked() { if (this.hitAge < 0.16 && !this.vain) return; this.hitAge = 0; this.head = this.dead = this.mate = false; this.vain = true }
  /** From where it hurt, and how much. Shots from one side stay one mark. */
  hurt(yaw: number, power: number) {
    const near = this.hurts.find(h => Math.abs(turn(h.yaw - yaw)) < 0.3); if (near) { near.yaw = yaw; near.power = Math.min(1, near.power * Math.max(0, 1 - near.age) + power); near.age = 0; return }
    this.hurts.push({ yaw, age: 0, power }); if (this.hurts.length > 4) this.hurts.shift()
  }

  /** `strong` is how much of what stands in the corners may be seen. */
  frame(d: Ink, f: Frame, dt: number, cross: Cross, strong: number, cap: (a: 'use' | 'jump' | 'reload') => string) {
    const live = f.alive && !f.over; this.shown = part(this.shown, live ? 1 : 0, dt, live ? 14 : 8); d.fade *= this.shown
    this.struck += dt; this.held += dt; this.filled += dt
    // While the killcam runs nobody comes here, so what hurt the last life would still be told in the next.
    if (f.alive && !this.living) this.hurts = []; this.living = f.alive
    for (const h of this.hurts) h.age += dt; if (this.hurts.length && this.hurts[0].age > 2) this.hurts.shift()
    if (this.shown < 0.01) { this.hitAge = 9; this.lived = 0; return }
    if (f.scope) this.lens(d)
    this.run(d, f, dt); this.wounds(d, f); this.frags(d, f); this.sights(d, f, dt, cross); this.middle(d, f, dt, cap); d.fade *= strong; this.life(d, f, dt); this.perks(d, f, dt); this.arms(d, f, dt)
  }

  private sights(d: Ink, f: Frame, dt: number, own: Cross) {
    const { E, px } = d, x = Math.round((1 + f.aim.x) * d.W / 2), y = Math.round((1 - f.aim.y) * d.H / 2), wish = f.scope || f.ads > 0.6 || f.carry ? 0 : Math.max(0, 1 - f.sprint * (own.moves ? 0.75 : 0.4) - f.ads * 1.4)
    this.cross = part(this.cross, wish, dt, wish < this.cross ? 40 : 22); this.gap = part(this.gap, Math.min(5.8 * E, (f.spread * d.H) / 2 + f.sprint * 0.6 * E), dt, 45)
    if (this.cross > 0.02) drawCross(d, own, x, y, E, this.gap, f.target ? THEIR_NAME : 0, this.cross)
    if (f.cook >= 0) drawCook(d, x, y, E, f.cook)
    // A hit is four ticks: white, yellow for the head, red and larger when they went down. Full size in the very frame of the shot, and gone before it is in the way.
    const age = this.hitAge, full = this.dead ? 0.12 : 0.07, long = this.dead ? 0.35 : this.mate ? 0.3 : 0.16; this.hitAge += dt; if (age > long) return
    const a = age < full ? 1 : 1 - (age - full) / (long - full), s = E * (1 + 0.35 * Math.max(0, 1 - age / 0.05)) * (this.dead ? 1.12 : this.mate ? 1.3 : this.vain ? 0.72 : 1), thick = Math.max(2, (this.dead ? 0.21 : this.head ? 0.19 : 0.16) * E), c = this.dead ? RED : this.head ? HOT : this.mate ? OURS : this.vain ? DULL : WHITE
    for (const [w, col, m] of [[2 * px, 0, 0.55 * a], [0, c, a]] as const) for (const [i, j] of this.mate ? BARS : TICKS) { const p = 0.44 * s - w * 0.35, q = 0.98 * s + w * 0.35; d.line(x + i * p, y + j * p, x + i * q, y + j * q, thick + w, col, m) }
    if (this.dead && this.head) { const k = age / long; d.arc(x, y, (0.7 + 1.1 * ease(k)) * E, (0.82 + 1.1 * ease(k)) * E, 0, 4, RED, 1 - k) }
  }

  /** Red arcs far enough out to leave the fight in the middle free. The harder the hit, the thicker. */
  private wounds(d: Ink, f: Frame) {
    const { E } = d, x = d.W / 2, y = d.H / 2, r = Math.min(15.4 * E, d.H * 0.33)
    for (const h of this.hurts) {
      if (h.age > 1.6) continue
      const a = h.age < 0.9 ? 1 : 1 - (h.age - 0.9) / 0.7, mid = -(h.yaw - f.me.yaw) - Math.PI / 2, pop = 1 + 0.09 * (1 - ease(h.age / 0.14)), t = (0.34 + 0.42 * h.power) * E, half = (23 + 9 * h.power) * RAD
      d.arc(x, y, r * pop - t * 1.35, r * pop + t * 1.35, mid, half * 1.1, 0x240200, 0.42 * a, t * 0.9, true); d.arc(x, y, r * pop - t * 0.5, r * pop + t * 0.5, mid, half, RED, a, 1.5, true)
    }
  }

  /** A grenade lies near: its sign at the edge of the middle, on the side it lies. Red and beating when it is close enough to kill. */
  private frags(d: Ink, f: Frame) {
    const { E } = d, r = Math.min(10.6 * E, d.H * 0.24)
    for (const g of f.frags) {
      const kill = g.far < 3, at = -(g.yaw - f.me.yaw) - Math.PI / 2, cos = Math.cos(at), sin = Math.sin(at), x = d.W / 2 + cos * r, y = d.H / 2 + sin * r, a = Math.min(1, (7.6 - g.far) / 0.8), beat = kill ? 1.12 + 0.12 * Math.sin(performance.now() / 45) : 1, c = kill ? ALARM : WHITE
      d.sign('disc', x, y, 2.7 * E * beat, kill ? 0x4a0a02 : NIGHT, 0.78 * a, 0); d.arc(x, y, 1.27 * E * beat, 1.4 * E * beat, 0, 4, c, a, 1.2); d.sign('frag', x, y, 1.5 * E * beat, WHITE, a, 0); d.sign('dart', x + cos * 2.05 * E * beat, y + sin * 2.05 * E * beat, 0.9 * E, c, a, 1, at + Math.PI / 2)
    }
  }

  /** What is left for a tactical sprint: a thin line below the sights, there only while it is used or comes back. A slide cancel fills it at once, and that is seen. */
  private run(d: Ink, f: Frame, dt: number) {
    if (f.legs > this.rested + 0.12) this.full = 0; this.rested = f.legs; this.full += dt
    const wish = f.flat || (f.legs < 0.995 && f.sprint > 0.5) || this.full < 0.5 ? 1 : f.legs < 0.995 ? 0.45 : 0; this.legs = part(this.legs, wish * (1 - f.ads), dt, wish ? 16 : 6); if (this.legs < 0.02) return
    const { E, px } = d, w = Math.round(8.4 * E), h = Math.max(2, Math.round(0.17 * E)), x = Math.round(d.W / 2 - w / 2), y = Math.round(d.H / 2 + 8.6 * E), flash = Math.max(0, 1 - this.full / 0.45), a = this.legs, on = w * f.legs
    d.slab(x - px, y - px, w + 2 * px, h + 2 * px, NIGHT, 0.5 * a); d.slab(x + (w - on) / 2, y, on, h, f.legs < 0.25 && !flash ? ALARM : INK, a); if (flash > 0) d.slab(x - px, y - px, w + 2 * px, h + 2 * px, HOT, flash * a)
  }

  /** Health steps back while nothing is wrong. */
  private life(d: Ink, f: Frame, dt: number) {
    const { E } = d, x = d.X, base = d.H - d.Y, hp = Math.ceil(f.hp), low = f.hp < 36; this.calm = f.hp > 99.5 ? this.calm + dt : 0
    if (hp < this.lastHp - 1) this.struck = 0; this.lastHp = hp
    const a = this.calm > 2.5 ? Math.max(0.55, 1 - (this.calm - 2.5) * 1.2) : 1, c = low ? BAD : INK, w = 13.6 * E, h = 0.62 * E, k = this.struck / 0.3, mid = base - h - 1.75 * E, beat = low ? 1 + 0.16 * Math.max(0, Math.sin(performance.now() / 95)) : 1
    d.sign('cross', x + 0.85 * E, mid, 1.15 * E * beat, c, a); d.text('count', say(hp), x + 1.9 * E, mid, k < 0.5 ? 0xff5a46 : c, a, 0, 1 + 0.18 * (1 - ease(k)))
    d.slab(x, base - h, w, h, NIGHT, 0.66 * a, LEAN); this.was = part(Math.max(this.was, f.hp / 100), f.hp / 100, dt, 5); if (this.was > f.hp / 100 + 0.005) d.slab(x, base - h, w * this.was, h, BAD, 0.6 * a, LEAN); d.slab(x, base - h, (w * f.hp) / 100, h, low ? ALARM : INK, a, LEAN)
    for (let i = 1; i < 4; i++) d.slab(x + (w * i) / 4 - 0.07 * E, base - h, 0.14 * E, h, NIGHT, 0.75 * a, LEAN)
  }
  private was = 1
  private lived = 9
  /** The perks of this life, above our health while it is young. */
  private perks(d: Ink, f: Frame, dt: number) {
    this.lived += dt; if (this.lived > NEW || !f.perks) return
    const { E } = d, h = 1.85 * E, a = Math.min(ease(this.lived / 0.2), (NEW - this.lived) / 0.4), list = bits(f.perks); let y = d.H - d.Y - 4.6 * E - list.length * (h + 0.16 * E)
    for (const [n, i] of list.entries()) { const w = 2.6 * E + d.wide('body', PERKS[i].name), x = d.X - (1 - ease((this.lived - n * 0.05) / 0.2)) * 2 * E; d.slab(x, y, w + 0.6 * E, h, NIGHT, 0.7 * a, LEAN); d.sign(`perk${i}`, x + 1.35 * E, y + h / 2, 1.35 * E, HOT, a); d.text('body', PERKS[i].name, x + 2.5 * E, y + h / 2, INK, a); y += h + 0.16 * E }
  }

  /** Rounds large, everything else small: from the right the rounds, what is thrown, the other gun. The gun itself shows when it was just taken up, then it leaves. */
  private arms(d: Ink, f: Frame, dt: number) {
    const { E } = d, r = d.W - d.X, base = d.H - d.Y, w = 13.6 * E, h = 0.62 * E, busy = f.reload >= 0
    if (this.gun !== f.gun) { this.gun = f.gun; this.held = 0; this.ammo = f.ammo }
    if (f.ammo !== this.ammo) { if (f.ammo > this.ammo) this.filled = 0; this.ammo = f.ammo }
    if (f.carry) { this.few = 0; const cw = d.wide('word', 'CORE', 0.8) + 5 * E; d.slab(r - cw, base - 2.9 * E, cw, 2.9 * E, FIGHT, 0.95, LEAN); d.sign('core', r - cw + 2 * E, base - 1.45 * E, 2 * E, 0x1a0f00, 1, 0); d.text('word', 'CORE', r - 1.1 * E, base - 1.45 * E, 0x1a0f00, 1, 1, 0.8, 0); return }
    const low = f.ammo <= Math.max(1, f.mag * 0.25), c = low ? BAD : INK, mid = base - h - 1.95 * E, m = say(f.mag); this.few = part(this.few, low && !busy ? 1 : 0, dt, 14)
    const mw = d.text('lead', m, r, mid + 0.6 * E, SOFT, 1, 1, 0.92); d.line(r - mw - 0.52 * E, mid + 1.15 * E, r - mw - 0.24 * E, mid + 0.05 * E, 0.13 * E, SOFT, 0.7)
    d.text('big', say(f.ammo), r - mw - 0.75 * E, mid, c, busy ? 0.4 : 1, 1, 1 + 0.16 * (1 - ease(this.filled / 0.2)))
    // One stroke for each round, or for each few.
    const many = Math.min(40, f.mag), step = (w + 0.12 * E) / many, left = Math.ceil((f.ammo / f.mag) * many)
    if (busy) { d.slab(r - w, base - h, w, h, NIGHT, 0.66, LEAN); d.slab(r - w, base - h, w * f.reload, h, HOT, 1, LEAN) }
    else for (let i = 0; i < many; i++) d.slab(r - w + i * step, base - h, step - 0.12 * E, h, i < left ? (low ? ALARM : INK) : NIGHT, i < left ? 1 : 0.6, LEAN)
    let l = r - w - 0.9 * E; l -= this.pouch(d, f.lethal, l, base, f.back, 0, dt); l -= this.pouch(d, f.tac, l, base, f.back, 1, dt)
    if (f.spare < 90) { const o = `arm${f.spare}`, ow = Math.max(3.2 * E, d.across(o, 1.5 * E) + 1.4 * E); d.slab(l - ow, base - TALL * E, ow, TALL * E, NIGHT, 0.5, LEAN); d.flipped(o, l - ow / 2, base - (TALL / 2) * E, 1.5 * E, WHITE, 0.8); l -= ow + 0.22 * E }
    if (f.bag) { const bw = 3.2 * E; d.slab(l - bw, base - TALL * E, bw, TALL * E, FIGHT, 1, LEAN); d.sign('bomb', l - bw / 2, base - (TALL / 2) * E, 1.9 * E, 0x1a0f00, 1, 0) }
    const a = this.held < 2.4 ? ease(this.held / 0.12) : Math.max(0, 1 - (this.held - 2.4) / 0.5); if (a <= 0) return
    const y = mid - 3.9 * E, wide = d.across(`held${f.gun}`, 4.55 * E); d.flipped(`held${f.gun}`, r - wide / 2 + (1 - ease(this.held / 0.16)) * 2 * E, y, 4.55 * E, WHITE, a); d.text('bold', GUN_NAMES[f.gun], r - wide - 0.7 * E, y, INK, a, 1)
  }
  private bags = [0, 0]; private bagAge = [9, 9]
  /** Something to throw on a plate of its own, with a mark for each that is left. What Restock brings back fills up its mark. Returns how much room it took. */
  private pouch(d: Ink, p: Frame['lethal'], r: number, base: number, back: number, slot: 0 | 1, dt: number) {
    if (!p) { this.bags[slot] = 0; return 0 }
    const { E } = d, w = 3 * E, h = TALL * E, x = r - w / 2, out = p.n === 0; if (p.n > this.bags[slot]) this.bagAge[slot] = 0; this.bags[slot] = p.n; this.bagAge[slot] += dt; const flash = Math.max(0, 1 - this.bagAge[slot] / 0.5)
    d.slab(r - w, base - h, w, h, NIGHT, out ? 0.36 : 0.62, LEAN); if (flash > 0) d.slab(r - w, base - h, w, h, HOT, 0.7 * flash, LEAN); d.sign(p.icon, x + 0.05 * E, base - h / 2 - 0.22 * E, 1.7 * E, INK, out ? 0.32 : 1)
    const many = Math.max(p.of, p.n), step = Math.min(0.95 * E, (w - 0.8 * E) / many), y = base - 0.5 * E; for (let i = 0; i < many; i++) { const bx = x + (i - many / 2) * step + 0.02 * E; d.slab(bx, y, step - 0.14 * E, 0.22 * E, i < p.n ? INK : 0x59646d, i < p.n ? 1 : 0.7, LEAN); if (i === p.n && back > 0) d.slab(bx, y, (step - 0.14 * E) * back, 0.22 * E, HOT, 1, LEAN) }
    return w + 0.22 * E
  }

  /** Below the sights: what to press. Out of rounds comes first, because it kills. */
  private middle(d: Ink, f: Frame, dt: number, cap: (a: 'use' | 'jump' | 'reload') => string) {
    const { E } = d, x = d.W / 2, p = f.prompt
    if (this.few > 0.02 && !f.carry) {
      const dry = f.ammo === 0, y = f.scope ? d.H * 0.8 : d.H / 2 + (7 + 4 * f.ads) * E, a = this.few * (dry ? 0.86 + 0.14 * Math.sin(performance.now() / 90) : 0.92), c = dry ? BAD : HOT, pic = cap('reload'), kw = pic ? d.across(pic, 1.45 * E) + 0.45 * E : 0, w = kw + d.wide('bold', 'Reload', 1.08)
      d.slab(x - w / 2 - 0.7 * E, y - 1.05 * E, w + 1.4 * E, 2.1 * E, NIGHT, (dry ? 0.7 : 0.5) * a, LEAN); if (pic) d.own(pic, x - w / 2 + (kw - 0.45 * E) / 2, y, 1.45 * E, a); d.text('bold', 'Reload', x - w / 2 + kw, y, c, a, 0, 1.08)
    }
    this.asked = part(this.asked, p ? 1 : 0, dt, p ? 24 : 16); if (p) this.last = p; const l = this.last; if (!l || this.asked < 0.02) return
    const y = d.H * 0.675 + (1 - this.asked) * 0.5 * E, pic = cap(l.action as 'use'), kw = pic ? d.across(pic, 1.6 * E) + 0.6 * E : 0, w = kw + d.wide('lead', l.text, 0.9), h = 2.5 * E, a = this.asked
    d.slab(x - w / 2 - 0.9 * E, y - h / 2, w + 1.8 * E, h, NIGHT, 0.68 * a, LEAN); if (pic) d.own(pic, x - w / 2 + (kw - 0.6 * E) / 2, y, 1.6 * E, a); d.text('lead', l.text, x - w / 2 + kw, y, INK, a, 0, 0.9)
    if (l.hold >= 0) { d.slab(x - w / 2 - 1.1 * E, y + h / 2 + 0.16 * E, w + 1.8 * E, 0.34 * E, NIGHT, 0.7 * a, LEAN); d.slab(x - w / 2 - 1.1 * E, y + h / 2 + 0.16 * E, (w + 1.8 * E) * Math.min(1, l.hold), 0.34 * E, HOT, a, LEAN) }
  }
  private asked = 0; private last: Frame['prompt'] = null

  /** Through a scope: the dark around it and its fine lines. */
  private lens(d: Ink) {
    d.lens(); const x = d.W / 2, y = d.H / 2, u = d.H * 0.0042, thick = 1.5 * u, thin = Math.max(1, 0.26 * u)
    for (const [i, j] of [[-1, 0], [1, 0], [0, 1]]) d.line(x + i * 13 * u, y + j * 13 * u, x + i * 78 * u, y + j * 78 * u, thick, 0x060606)
    for (const [i, j] of [[-1, 0], [1, 0], [0, 1]]) d.line(x + i * 3 * u, y + j * 3 * u, x + i * 13 * u, y + j * 13 * u, thin, 0x060606); d.line(x, y - 78 * u, x, y - 3 * u, thin, 0x060606)
    for (const [k, l] of [[9.5, 1.8], [6.5, 1.3]]) { for (const s of [-1, 1]) d.line(x + s * k * u, y - l * u, x + s * k * u, y + l * u, thin, 0x060606); d.line(x - (k === 9.5 ? 1.3 : 1.8) * u, y + k * u, x + (k === 9.5 ? 1.3 : 1.8) * u, y + k * u, thin, 0x060606) }
    d.arc(x, y, 0, 0.7 * u, 0, 4, 0xff2a14)
  }
}
const turn = (a: number) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI

/** What belongs to the player: the sights, where it hurts from, health, the gun in hand, the jet, and what can be done here.
 *  The middle of the screen belongs to the enemy: whatever has to stand near it is small, below the sights, and gone at once. */
import { GUN_NAMES } from '../gfx/guns.ts'
import { ALARM, FIGHT, HOT, INK, LEAN, NIGHT, SOFT, THEIR_NAME, WHITE, type Ink } from './ink.ts'
import { ease, part, say } from './say.ts'
import type { Frame } from './types.ts'

const RED = 0xff3a24, DULL = 0x8b9499, RAD = Math.PI / 180
export class Body {
  private hurts: { yaw: number; age: number; power: number }[] = []
  private hitAge = 9; private head = false; private dead = false; private vain = false
  private calm = 0; private lastHp = 100; private struck = 9; private shown = 1
  private gap = 20; private cross = 0; private fuel = 0; private gun = -1; private held = 9; private ammo = 0; private filled = 9; private few = 0
  start() { this.hurts = []; this.gun = -1; this.held = 0; this.hitAge = 9; this.lastHp = 100; this.shown = 1 }
  hit(head: boolean, dead: boolean) { if (this.hitAge < 0.2 && this.dead && !dead) return; this.hitAge = 0; this.head = head; this.dead = dead; this.vain = false }
  /** A round that met somebody who cannot be hurt yet. */
  blocked() { if (this.hitAge < 0.16 && !this.vain) return; this.hitAge = 0; this.head = this.dead = false; this.vain = true }
  /** From where it hurt, and how much. Shots from one side stay one mark. */
  hurt(yaw: number, power: number) {
    const near = this.hurts.find(h => Math.abs(turn(h.yaw - yaw)) < 0.3); if (near) { near.yaw = yaw; near.power = Math.min(1, near.power * Math.max(0, 1 - near.age) + power); near.age = 0; return }
    this.hurts.push({ yaw, age: 0, power }); if (this.hurts.length > 4) this.hurts.shift()
  }

  /** `clear` is 0 to 1: how much of this may be seen, for the way into and out of films. */
  frame(d: Ink, f: Frame, dt: number, dot: boolean, cap: (a: 'use' | 'jump' | 'reload') => string) {
    const live = f.alive && !f.over; this.shown = part(this.shown, live ? 1 : 0, dt, live ? 14 : 8); d.fade *= this.shown
    this.struck += dt; this.held += dt; this.filled += dt
    for (const h of this.hurts) h.age += dt; if (this.hurts.length && this.hurts[0].age > 2) this.hurts.shift()
    if (this.shown < 0.01) { this.hitAge = 9; return }
    if (f.scope) this.lens(d)
    this.jet(d, f, dt); this.wounds(d, f); this.frags(d, f); this.sights(d, f, dt, dot); this.life(d, f, dt); this.arms(d, f, dt); this.middle(d, f, dt, cap)
  }

  private sights(d: Ink, f: Frame, dt: number, dot: boolean) {
    const { E, px } = d, x = Math.round((1 + f.aim.x) * d.W / 2), y = Math.round((1 - f.aim.y) * d.H / 2), wish = f.scope || f.ads > 0.6 || f.carry ? 0 : Math.max(0, 1 - f.sprint * 0.75 - f.ads * 1.4)
    this.cross = part(this.cross, wish, dt, wish < this.cross ? 40 : 22); this.gap = part(this.gap, Math.min(5.8 * E, (f.spread * d.H) / 2 + f.sprint * 0.6 * E), dt, 45)
    if (this.cross > 0.02) {
      const c = f.target ? THEIR_NAME : WHITE, a = this.cross, l = Math.round(0.62 * E), g = Math.round(this.gap), t = Math.max(2, Math.round(E / 7.4)), s = Math.floor(t / 2)
      for (const [w, col, k] of [[px, 0, 0.6 * a], [0, c, a]] as const) {
        d.slab(x + g - w, y - s - w, l + 2 * w, t + 2 * w, col, k); d.slab(x - g - l - w + (t & 1), y - s - w, l + 2 * w, t + 2 * w, col, k)
        d.slab(x - s - w, y + g - w, t + 2 * w, l + 2 * w, col, k); d.slab(x - s - w, y - g - l - w + (t & 1), t + 2 * w, l + 2 * w, col, k)
        if (dot) d.slab(x - s - w, y - s - w, t + 2 * w, t + 2 * w, col, k)
      }
    }
    // A hit is four ticks: white, yellow for the head, red and larger when they went down. Full size in the very frame of the shot, and gone before it is in the way.
    const age = this.hitAge, full = this.dead ? 0.12 : 0.07, long = this.dead ? 0.35 : 0.16; this.hitAge += dt; if (age > long) return
    const a = age < full ? 1 : 1 - (age - full) / (long - full), s = E * (1 + 0.35 * Math.max(0, 1 - age / 0.05)) * (this.dead ? 1.12 : this.vain ? 0.72 : 1), thick = Math.max(2, (this.dead ? 0.21 : this.head ? 0.19 : 0.16) * E), c = this.dead ? RED : this.head ? HOT : this.vain ? DULL : WHITE
    for (const [w, col, m] of [[2 * px, 0, 0.55 * a], [0, c, a]] as const) for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) { const p = 0.44 * s - w * 0.35, q = 0.98 * s + w * 0.35; d.line(x + i * p, y + j * p, x + i * q, y + j * q, thick + w, col, m) }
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
      d.sign('disc', x, y, 2.7 * E * beat, kill ? 0x4a0a02 : NIGHT, 0.78 * a, 0); d.arc(x, y, 1.27 * E * beat, 1.4 * E * beat, 0, 4, c, a, 1.2); d.sign('arm21', x, y, 1.8 * E * beat, WHITE, a, 0); d.sign('dart', x + cos * 2.05 * E * beat, y + sin * 2.05 * E * beat, 0.9 * E, c, a, 1, at + Math.PI / 2)
    }
  }

  /** The fuel lies as an arc to the left of the sights while it is used or fills up again. */
  private jet(d: Ink, f: Frame, dt: number) {
    const wish = f.fuel < 0.995 || f.burning ? 1 : 0; this.fuel = part(this.fuel, wish, dt, wish ? 30 : 5); if (this.fuel < 0.02) return
    const { E } = d, x = d.W / 2, y = d.H / 2, r = 7.2 * E, a = this.fuel * (f.burning ? 0.95 : 0.7) * (1 - 0.8 * f.ads), half = 25 * RAD, t = 0.15 * E, low = f.fuel < 0.2
    d.arc(x, y, r - t * 1.7, r + t * 1.7, Math.PI, half + 0.01, NIGHT, 0.55 * a, 1.2); const on = half * Math.max(0, f.fuel)
    if (on > 0.004) d.arc(x, y, r - t, r + t, Math.PI - half + on, on, low ? ALARM : f.burning ? HOT : INK, a, 1.2)
  }

  /** Health steps back while nothing is wrong. */
  private life(d: Ink, f: Frame, dt: number) {
    const { E } = d, x = inset(d), base = d.H * 0.965, hp = Math.ceil(f.hp), low = f.hp < 36; this.calm = f.hp > 99.5 ? this.calm + dt : 0
    if (hp < this.lastHp - 1) this.struck = 0; this.lastHp = hp
    const a = this.calm > 2.5 ? Math.max(0.6, 1 - (this.calm - 2.5) * 1.2) : 1, c = low ? 0xff6552 : INK, w = 13.6 * E, h = 0.62 * E, k = this.struck / 0.3, mid = base - h - 1.85 * E
    const beat = low ? 1 + 0.16 * Math.max(0, Math.sin(performance.now() / 95)) : 1
    d.sign('cross', x + 0.75 * E, mid, 1.3 * E * beat, c, a); d.text('count', say(hp), x + 1.75 * E, mid, k < 0.5 ? 0xff5a46 : c, a, 0, 1 + 0.18 * (1 - ease(k)))
    for (let i = 0; i < 4; i++) { const l = x + (i * (w + 0.18 * E)) / 4, q = (w - 0.54 * E) / 4, full = Math.max(0, Math.min(1, (f.hp / 100) * 4 - i)); d.slab(l, base - h, q, h, NIGHT, 0.62 * a, LEAN); if (full > 0) d.slab(l, base - h, q * full, h, low ? ALARM : INK, a, LEAN) }
    if (f.streak > 1) { const hot = f.streak >= 5, n = say(f.streak), l = x + w + 1.1 * E, wide = 2.35 * E + d.wide('lead', n, 0.84), y = base - 1.72 * E; d.slab(l, y, wide, 1.72 * E, hot ? HOT : NIGHT, hot ? 1 : 0.6, LEAN); d.sign('flame', l + 1.05 * E, y + 0.86 * E, 1.1 * E, hot ? 0x0b0f14 : FIGHT, 1, hot ? 0 : 0.85); d.text('lead', n, l + 1.8 * E, y + 0.88 * E, hot ? 0x0b0f14 : INK, 1, 0, 0.84, hot ? 0 : 0.85) }
  }

  /** Rounds large, everything else small. The gun itself shows when it was just taken up, then it leaves. */
  private arms(d: Ink, f: Frame, dt: number) {
    const { E } = d, r = d.W - inset(d), base = d.H * 0.965, w = 13.6 * E, h = 0.62 * E, busy = f.reload >= 0
    if (this.gun !== f.gun) { this.gun = f.gun; this.held = 0; this.ammo = f.ammo }
    if (f.ammo !== this.ammo) { if (f.ammo > this.ammo) this.filled = 0; this.ammo = f.ammo }
    if (f.carry) { d.sign('core', r - 1.3 * E, base - 1.3 * E, 2.6 * E, FIGHT, 1, 1); d.text('lead', 'Core', r - 3.1 * E, base - 1.25 * E, INK, 1, 1); this.few = 0; return }
    const low = f.ammo <= Math.max(1, f.mag * 0.25), c = low ? 0xff6552 : INK, mid = base - h - 1.95 * E, m = say(f.mag); this.few = part(this.few, low && !busy ? 1 : 0, dt, 14)
    const mw = d.text('lead', m, r, mid + 0.6 * E, SOFT, 1, 1, 0.92); d.line(r - mw - 0.52 * E, mid + 1.15 * E, r - mw - 0.24 * E, mid + 0.05 * E, 0.13 * E, SOFT, 0.7)
    const n = say(f.ammo), x = r - mw - 0.75 * E, aw = d.wide('big', '00'); d.text('big', n, x, mid, c, busy ? 0.4 : 1, 1, 1 + 0.16 * (1 - ease(this.filled / 0.2)))
    for (let i = 0; i < Math.max(1, f.nades); i++) d.sign('arm21', x - Math.max(aw, d.wide('big', n)) - (1 + i * 1.15) * E, mid + 0.1 * E, 1.9 * E, WHITE, f.nades ? 1 : 0.28)
    // One stroke for each round, or for each few.
    const many = Math.min(40, f.mag), step = (w + 0.12 * E) / many, left = Math.ceil((f.ammo / f.mag) * many)
    if (busy) { d.slab(r - w, base - h, w, h, NIGHT, 0.62, LEAN); d.slab(r - w, base - h, w * f.reload, h, HOT, 1, LEAN) }
    else for (let i = 0; i < many; i++) d.slab(r - w + i * step, base - h, step - 0.12 * E, h, i < left ? (low ? ALARM : INK) : NIGHT, i < left ? 1 : 0.6, LEAN)
    const a = this.held < 2.4 ? ease(this.held / 0.12) : Math.max(0, 1 - (this.held - 2.4) / 0.5)
    if (a > 0) { const y = mid - 3.9 * E, wide = d.across(`held${f.gun}`, 4.55 * E); d.flipped(`held${f.gun}`, r - wide / 2 + (1 - ease(this.held / 0.16)) * 2 * E, y, 4.55 * E, WHITE, a); d.text('bold', GUN_NAMES[f.gun], r - wide - 0.7 * E, y, INK, a, 1) }
    // The other one waits beside it.
    const o = `arm${f.spare}`, ow = Math.max(3, d.across(o, 1.3 * E) / E + 1.2) * E, ox = r - w - 0.9 * E - ow; d.slab(ox, base - 1.72 * E, ow, 1.72 * E, NIGHT, 0.5, LEAN); d.flipped(o, ox + ow / 2, base - 0.86 * E, 1.3 * E, WHITE, 0.75)
    if (f.bag) { const bx = ox - 3.1 * E; d.slab(bx, base - 1.72 * E, 2.6 * E, 1.72 * E, FIGHT, 1, LEAN); d.sign('bomb', bx + 1.45 * E, base - 0.86 * E, 1.35 * E, 0x1a0f00, 1, 0) }
  }

  /** Below the sights: what to press. Out of rounds comes first, because it kills. */
  private middle(d: Ink, f: Frame, dt: number, cap: (a: 'use' | 'jump' | 'reload') => string) {
    const { E } = d, x = d.W / 2, p = f.prompt
    if (this.few > 0.02 && !f.carry) {
      const dry = f.ammo === 0, y = f.scope ? d.H * 0.8 : d.H / 2 + (7 + 4 * f.ads) * E, a = this.few * (dry ? 0.86 + 0.14 * Math.sin(performance.now() / 90) : 0.92), c = dry ? 0xff6552 : HOT, pic = cap('reload'), kw = pic ? d.across(pic, 1.45 * E) + 0.45 * E : 0, w = kw + d.wide('bold', 'Reload', 1.08)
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
/** How far things stay away from the left and right edge. On very wide screens they come closer together. */
export const inset = (d: Ink) => Math.max(0.017 * d.W, (d.W - 2 * d.H) / 2)

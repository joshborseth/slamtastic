/** Everybody who plays, one side on the left and one on the right: how they are, what they hold, and how it goes for them. */
import { bits, PERKS } from '../../../shared/gear.ts'
import { DARK, FIGHT, HOT, INK, NIGHT, SOFT, WHITE, type Ink } from '../../hud/ink.ts'
import { ease, part, say } from '../../hud/say.ts'
import { sideColour } from './bar.ts'
import type { Player, Pocket, Shown } from './types.ts'

const WIDE = 16.2, FIRST = 1.95, SECOND = 1.6
export class Cards {
  /** What is left of everybody as it is drawn, what they have just lost, and how far their card stands out. */
  private hp = new Map<number, { now: number; was: number; out: number; got: number; age: number }>()
  clear() { this.hp.clear() }
  frame(d: Ink, s: Shown, dt: number) {
    const { E } = d, h = (FIRST + SECOND + 0.36) * E
    for (const team of [0, 1]) {
      const l = s.players.filter(p => p.team === team), y = Math.round(d.H * 0.6 - (l.length * h) / 2); if (!l.length) continue
      const w = WIDE * E, x = team ? d.W - d.X - w : d.X, c = sideColour(team), at = (off: number) => (team ? x + w - off : x + off); d.slab(x, y - 2 * E, w, 1.7 * E, NIGHT, 0.82); d.text('bold', s.sides[team], at(0.6 * E), y - 1.15 * E, c, 1, team, 1.05); d.text('tiny', 'K / D', at(w - 0.6 * E), y - 1.1 * E, SOFT, 0.9, 1 - team)
      l.forEach((p, i) => this.card(d, s, p, x, y + i * h, dt))
    }
  }
  private card(d: Ink, s: Shown, p: Player, x0: number, y: number, dt: number) {
    const { E } = d, me = p.seat === s.seat, right = p.team === 1, w = WIDE * E, a = FIRST * E, b = SECOND * E, c = sideColour(p.team), key = 1.7 * E; let q = this.hp.get(p.seat); if (!q) this.hp.set(p.seat, (q = { now: p.hp, was: p.hp, out: 0, got: p.kills, age: 9 }))
    q.now = part(q.now, p.up ? p.hp : 0, dt, 22); q.was = p.hp > q.was ? p.hp : part(q.was, q.now, dt, 3.5); q.out = part(q.out, me ? 1 : 0, dt, 14); q.age += dt; if (p.kills !== q.got) { if (p.kills > q.got) q.age = 0; q.got = p.kills }
    // Everything is measured from the outer edge, so the right side is the left one in a mirror.
    const x = x0 + (right ? -1 : 1) * q.out * 0.9 * E, from = (off: number, wide = 0) => (right ? x + w - off - wide : x + off), box = (off: number, top: number, wide: number, high: number, col: number, al: number) => d.slab(from(off, wide), top, wide, high, col, al), align = right ? 1 : 0, live = p.up ? 1 : 0.45
    box(0, y, w, a + b, NIGHT, p.up ? 0.82 : 0.62); const room = w - key; if (p.up) { box(key, y, (room * q.was) / 100, a, WHITE, 0.75); box(key, y, (room * q.now) / 100, a, p.hp < 35 ? FIGHT : c, 0.9) } if (q.age < 0.5) box(key, y, room, a, WHITE, 0.7 * (1 - ease(q.age / 0.5)))
    box(0, y, key, a + b, p.up ? c : DARK, p.up ? 1 : 0.7); d.text('lead', say(p.key), from(key / 2), y + (a + b) / 2, WHITE, p.up ? 1 : 0.5, 0.5, 0.95)
    let off = key + 0.65 * E; const mid = y + a / 2, sign = (n: string, size: number, col: number, al = 1) => { const wide = Math.max(size * 0.8, d.across(n, size)); d.sign(n, from(off + wide / 2), mid, size, col, al); off += wide + 0.35 * E }
    if (!p.up) sign('skull', 1.15 * E, SOFT); if (p.carry) sign(s.mode === 1 ? 'bomb' : 'core', 1.35 * E, HOT)
    d.text('bold', p.name, from(off), mid, WHITE, p.up ? 1 : 0.6, align, Math.min(1.12, (room - 6.8 * E) / Math.max(1, d.wide('bold', p.name))))
    const kd = from(w - 0.6 * E), dw = d.wide('body', say(p.deaths)), kw = d.wide('bold', say(p.kills), 1.12); if (!p.up && p.spawn > 0) d.text('bold', p.spawn.toFixed(1), from(w - 5 * E), mid, HOT, 1, 0.5)
    if (right) { d.text('bold', say(p.kills), kd, mid, WHITE, 1, 0, 1.12); d.text('body', '/', kd + kw + 0.45 * E, mid, SOFT, 0.9, 0.5); d.text('body', say(p.deaths), kd + kw + 0.9 * E, mid, INK, 0.9) } else { d.text('body', say(p.deaths), kd, mid, INK, 0.9, 1); d.text('body', '/', kd - dw - 0.45 * E, mid, SOFT, 0.9, 0.5); d.text('bold', say(p.kills), kd - dw - 0.9 * E, mid, WHITE, 1, 1, 1.12) }
    const low = y + a + b / 2, gun = `arm${p.gun}`, gw = d.across(gun, 1.4 * E), gx = from(key + 0.6 * E + gw / 2); if (right) d.flipped(gun, gx, low, 1.4 * E, INK, live); else d.sign(gun, gx, low, 1.4 * E, INK, live)
    // Perks, then what there is to throw, toward the middle of the picture.
    let to = w - 0.5 * E; const put = (n: string, col: number, al: number) => { d.sign(n, from(to - 0.6 * E), low, 1.2 * E, col, al * live); to -= 1.38 * E }
    const pocket = (k: Pocket) => { if (k) for (let i = 0; i < k.of; i++) put(k.icon, i < k.n ? INK : SOFT, i < k.n ? 1 : 0.22) }; pocket(p.lethal); pocket(p.tac); to -= 0.35 * E; for (const i of bits(p.perks)) if (i < PERKS.length && to > key + gw + 2 * E) put(`perk${i}`, SOFT, 0.8)
    if (p.streak > 2 && p.up) { const sw = 3.2 * E; box(w + 0.12 * E, y, sw, a, HOT, 1); d.sign('flame', from(w + 0.95 * E), mid, 1.2 * E, DARK, 1, 0); d.text('bold', say(p.streak), from(w + 2.3 * E), mid, DARK, 1, 0.5, 1.12, 0) }
    if (q.out > 0.02) { const t = Math.max(2, Math.round(0.14 * E)); for (const [px, py, pw, ph] of [[0, -t, w, t], [0, a + b, w, t], [w, -t, t, a + b + 2 * t], [-t, -t, t, a + b + 2 * t]] as const) box(px, y + py, pw, ph, WHITE, q.out) }
  }
}

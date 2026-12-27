/** Our own hits. By the server's own rules the page knows whom a shot meets as it leaves the gun, and shows it in that very frame. The server's word settles it.
 *  Only a kill waits for that word: a hit it does not confirm was a tick too many, a kill would be a lie. */
import * as L from '../../shared/layout.ts'
import { due, type Seen, type Snapshot } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { mix, V } from './util.ts'
import { around, leapt, place } from './walk.ts'

/** Which way and how far the farthest foot is from the middle, as `pose` in core/fight.blood has it. */
const stride = (s: Seen) => { const v = Math.hypot(s.vx, s.vz); return v < 0.01 ? 0 : (s.slide ? L.SLIDE_LEGS : -Math.min(L.STRIDE_MOST, v * L.STRIDE)) / v }

const P = L.Pose, { SEATS } = L, spot = new V()
/** Everyone who is not on side `team` (-1: everyone) as they stood at `tick`, one body for each seat, the way the rules remember it. Who is not there has no height. */
export function stood(out: Float32Array, snaps: readonly Snapshot[], tick: number, team: number, free: (s: Seen) => boolean) {
  out.fill(0, 0, SEATS * L.PoseWords)
  if (!snaps.length) return
  const [a, b, k, late] = around(snaps, tick)
  for (const s of b.seen) {
    if (s.team === team || !s.alive || !free(s)) continue
    const p = a.seen.find(x => x.seat === s.seat) ?? s, at = place(spot, p, s, k, late), o = s.seat * L.PoseWords
    out[o + P.x] = at.x; out[o + P.y] = at.y; out[o + P.z] = at.z; out[o + P.h] = mix(leapt(p, s) ? s.h : p.h, s.h, k); const f = stride(p), t = stride(s); out[o + P.lx] = mix(p.vx * f, s.vx * t, k); out[o + P.lz] = mix(p.vz * f, s.vz * t, k)
  }
}

export class Hits {
  /** Hits the server has not answered yet. */
  private open: { seq: number; seat: number; much: number }[] = []
  constructor(private g: Game) {}
  /** Tells the rules who can be hit by our move `seq`. False when nobody can. */
  aim(seq: number) {
    const g = this.g, s = g.last; if (!s || s.match[L.Match.phase] !== 1 || !g.alive) return false
    // Whoever is down by the last word, or will be by what is still on its way, only stands in the picture any more.
    const free = (x: Seen) => { if (x.seat === g.me) return false; const now = s.seen.find(y => y.seat === x.seat); return !!now?.alive && now.hp > this.dealt(x.seat) }, then = due(s, seq) - 1 - L.GRACE, spared = s.match[L.Match.ff] ? -1 : g.team
    stood(g.rules.them.f, g.snaps, g.tick, spared, free)
    // On a long line somebody can still stand in our picture who has long been behind cover. The server does not count that, so it does not show either.
    if (then > g.tick) { stood(g.rules.later.f, g.snaps, then, spared, free); g.rules.hide() }
    return true
  }
  private dealt(seat: number) { let n = 0; for (const o of this.open) if (o.seat === seat) n += o.much; return n }
  /** A shot of ours, or the blade, met somebody. */
  guess(seq: number, seat: number, much: number, x: number, y: number, z: number, zone: number) {
    const g = this.g, at = g.last!.seen.find(s => s.seat === seat); if (at?.safe) { g.calls.blocked(); return }
    if (at?.carry) much *= L.HARDY
    this.open.push({ seq, seat, much })
    const e = { kind: L.E_HIT, a: g.me, b: seat, v: Math.floor(much), x, y, z, nx: zone, ny: 0, nz: 0 }; g.calls.struck(e); g.news.struck(e, g.me)
  }
  /** The server's word on all our shots up to `s.ack`: marks what has been shown already, and forgets what it did not confirm. */
  settle(s: Snapshot) {
    if (!this.open.length) return
    for (const e of s.events) if (e.kind === L.E_HIT && e.a === this.g.me && e.b !== e.a) { const i = this.open.findIndex(o => o.seat === e.b && o.seq <= s.ack); if (i >= 0) { this.open.splice(i, 1); e.told = true } }
    this.open = this.open.filter(o => o.seq > s.ack)
  }
}

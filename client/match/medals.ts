/** Looks at how each of our kills was made, and hands out points and medals for it. Only what wins matches earns one. */
import * as L from '../../shared/layout.ts'
import { inSpot } from '../../shared/map.ts'
import type { Happening } from '../../shared/net.ts'
import { CHAIN, Debts } from '../../shared/record.ts'
import type { Game } from '../game.ts'
import { MEDALS, type Icon, type Medal } from '../hud/icons.ts'
import { floats, V } from './util.ts'

const P = L.Player, M = L.Match
/** The knock of a kill is heard alone. What it was worth comes after it, one medal at a time. */
const BEAT = 0.21
const HOW: Record<number, string> = { [L.HOW_BLOW]: 'Melee', [L.HOW_FRAG]: 'Frag', [L.HOW_SEMTEX]: 'Semtex' }
export class Medals {
  private due: { m: Medal; at: number }[] = []
  /** The step of our last kill, and how many it was in one run and in this round. */
  private at = -1e9; private row = 0; private round_ = 0; private assists = -1
  /** Nobody has fallen since it went live. Whoever comes in later has not seen the first one. */
  private first = false
  private debts = new Debts()
  constructor(private g: Game) {}
  private get now() { return this.g.last!.tick }
  /** A round is about to begin, and there it goes. */
  round() { this.at = -1e9; this.debts.clear(); this.round_ = 0 }
  live() { this.first = true }
  won(m: Medal) {
    this.g.calls.caller.won(m); const g = this.g, name = MEDALS[m][0], last = this.due[this.due.length - 1]?.at ?? 0
    g.story.medals.set(name, (g.story.medals.get(name) ?? 0) + 1); this.due.push({ m, at: Math.max(g.time + BEAT, last + BEAT) })
  }
  /** What stands beside a kill in the feed: through a wall, on the head. */
  signs(e: Happening): Icon[] { const out: Icon[] = []; if (e.v < L.GUNS && e.a !== e.b) { if (this.through(e)) out.push('through'); if (e.nx === 2) out.push('head') } return out }
  /** Whether something rounds go through stood between the two. */
  private through(e: Happening) {
    const g = this.g, eyes = (seat: number, up: number) => { const o = g.people.get(seat); return seat === g.me ? new V(g.rules.own.f[P.x], g.rules.own.f[P.y] + up, g.rules.own.f[P.z]) : o ? new V(o.at.x, o.at.y + up, o.at.z) : null }, from = eyes(e.a, 1.5), to = eyes(e.b, 1.2)
    if (!from || !to) return false; const way = to.sub(from), far = way.length(); return far > 1 && g.rules.cast(from, way.divideScalar(far), far - 0.5, new V(), L.CLIP) < far - 0.5
  }
  /** Whether this pays back a friend who fell a moment ago, on either side. */
  traded(e: Happening) { return this.g.side(e.a) !== this.g.side(e.b) && this.debts.paid(e.a, e.b, this.now) }

  /** One of the players went down. */
  fell(e: Happening) {
    const g = this.g, { me } = g, first = this.first, trade = this.traded(e), against = g.side(e.a) !== g.side(e.b)
    if (against) this.first = false; this.debts.fell(e.a, e.b, this.now, against)
    if (e.a !== me || e.b === me) return
    if (!against) { g.hud.points(-50, 'Teammate killed'); return }
    const m = g.last!.match, list: Medal[] = []
    this.row = this.now - this.at <= CHAIN ? this.row + 1 : 1; this.at = this.now; this.round_++; const n = Math.min(4, this.row), all = g.who.filter(w => w.team !== g.team).length, ace = g.mode === L.M_FUSE && all > 2 && this.round_ === all
    if (ace) list.push('ace'); else if (n > 1) list.push((['double', 'triple', 'quad'] as const)[n - 2])
    if (first && !g.warm) list.push('first')
    if (trade) list.push('trade')
    // By now nobody may be left to hold it: what counts is who had the hill until this kill.
    const { hill } = g.calls.caller; if (g.mode === L.M_ZONE && !g.warm && hill < 2 && this.within(2, this.zone, e.x, e.y, e.z)) list.push(hill === g.team ? 'hold' : 'break')
    const stops = g.mode === L.M_DUNK && !!g.people.get(e.b)?.seen?.carry; if (stops) list.push('stop')
    if (g.mode === L.M_TEAM && m[M.phase] === 3) list.push('winner')
    list.sort((a, b) => MEDALS[b][2] - MEDALS[a][2]).slice(0, 3).forEach(m => this.won(m))
    g.hud.points(stops || this.counts(e) ? 125 : 100, HOW[e.v] ?? (e.nx === 2 ? 'Headshot' : 'Kill'))
  }
  /** The rules give a little more for a kill at the hill or at a zone that still stands: one of the two has to be in it. */
  private counts(e: Happening) {
    const g = this.g, m = g.last!.match, { f } = g.rules.own, at = (kind: number, nth: number) => this.within(kind, nth, e.x, e.y, e.z) || this.within(kind, nth, f[P.x], f[P.y], f[P.z])
    return g.mode === L.M_ZONE ? at(2, this.zone) : g.mode === L.M_CTRL && [M.cap_a, M.cap_b].some((k, nth) => floats(m)[k] < 1 && at(9, nth))
  }
  /** The hill that was open in this step. Where it moves on with the step, the news has the next one already. */
  private get zone() { const s = this.g.last!, z = s.match[M.zone], all = this.g.map.spots.filter(q => q.kind === 2).length; return s.events.some(e => e.kind === L.E_ZONE) ? (z + all - 1) % all : z }
  /** Whether a place is inside the `nth` spot of a kind. */
  within(kind: number, nth: number, x: number, y: number, z: number) { const q = this.g.map.spots.filter(s => s.kind === kind)[nth]; return !!q && inSpot(q, x, y, z) }
  /** Brings the medals that are due. The rules count our help. */
  frame() {
    const g = this.g; for (; this.due.length && this.due[0].at <= g.time; this.due.shift()) { const { m } = this.due[0]; g.hud.medal(m); g.sound.play(`medal${MEDALS[m][2]}`) }
    const n = this.g.self.u[P.assists]; if (this.assists >= 0 && n > this.assists) this.g.hud.points(25 * (n - this.assists), 'Assist'); this.assists = n
  }
}

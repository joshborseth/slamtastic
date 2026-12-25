/** Looks at how each of our kills was made, and hands out points and medals for it. */
import * as L from '../../shared/layout.ts'
import type { Happening } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { MEDALS, type Icon, type Medal } from '../hud/icons.ts'
import { V } from './util.ts'

const P = L.Player, M = L.Match, FAR = 38, none = new V(), down = new V(0, -1, 0), at = new V()
/** The knock of a kill is heard alone. What it was worth comes after it, one medal at a time. */
const BEAT = 0.21
export class Medals {
  private due: { m: Medal; at: number }[] = []
  private times: number[] = []; private nemesis = -1; private first = true; private runs = new Map<number, number>(); private hits = new Map<number, number>(); private worst = 0; private assists = -1; private thrown: V | null = null
  constructor(private g: Game) {}
  round() { this.times = []; this.runs.clear(); this.hits.clear() }
  won(m: Medal) {
    const g = this.g, name = MEDALS[m][0], last = this.due[this.due.length - 1]?.at ?? 0
    g.story.medals.set(name, (g.story.medals.get(name) ?? 0) + 1); this.due.push({ m, at: Math.max(g.time + BEAT, last + BEAT) })
  }
  /** Somebody was hit: who hurts whom, and how much in one go. */
  hit(e: Happening) { const g = this.g; if (e.a === g.me && e.b !== e.a) this.worst = e.v; if (e.b !== e.a && g.side(e.b) === g.team && e.b !== g.me) this.hits.set(e.a, g.time) }
  /** What stands beside a kill in the feed. */
  signs(e: Happening): Icon[] { const out: Icon[] = []; if (e.v < L.GUNS && e.nx === 2) out.push('skull'); if (e.v < L.GUNS && e.nz > FAR) out.push('far'); if (e.ny >= 5) out.push('flame'); return out }

  /** One of the players went down. */
  fell(e: Happening) {
    const g = this.g, { me, self, sound } = g, first = this.first, run = this.runs.get(e.b) ?? 0
    this.first = false; this.runs.set(e.b, 0); if (e.a !== e.b) this.runs.set(e.a, e.ny)
    if (e.b === me && e.a !== me) this.nemesis = e.a
    if (e.a !== me || e.b === me) return
    const f = self.f, u = self.u, gun = e.v < L.GUNS, foe = g.people.get(e.b), list: Medal[] = [], say = (n: string, rank = 2) => sound.say(n, rank)
    this.times = [...this.times.filter(t => g.time - t < 4.5), g.time]; const n = Math.min(4, this.times.length)
    if (n > 1) { list.push((['double', 'triple', 'quad'] as const)[n - 2]); say(['double', 'triple', 'quad'][n - 2], 3) }
    if (e.ny === 5 || e.ny === 10 || e.ny === 15) { list.push(`streak${e.ny}`); say(`streak${e.ny}`) }
    if (first && !g.warm) { list.push('first'); say('first_blood') }
    if (this.nemesis === e.b) { list.push('payback'); if (n < 2) say('payback', 1); this.nemesis = -1 }
    if (run >= 5) { list.push('stop'); if (n < 2) say('stop', 1) }
    // How it was done: at most one thing about our own body, and one about the shot.
    const flying = !u[P.ground] && !u[P.wall] && !u[P.zip]
    if (u[P.zip]) { list.push('rope'); if (n < 2) say('rope') } else if (u[P.wall]) list.push('wall'); else if (f[P.slide_t] > 0) list.push('slide'); else if (flying && (u[P.jet] || f[P.boost] < 0.9)) list.push('jet')
    if (gun && e.nz > FAR) { list.push('far'); if (n < 2) say('long_shot', 1) } else if (gun && e.v === 2 && f[P.ads] < 0.4) list.push('naked')
    if (gun && e.nx === 2) list.push('head'); else if (gun && e.v !== 2 && this.worst > 99) list.push('one')
    if (g.mode === L.M_TEAM && g.last!.match[M.phase] === 3) list.push('winner')
    if (e.v === 20) list.push('blade'); if (e.v === 21) list.push('boom')
    if (gun && foe?.seen && !foe.seen.ground && !foe.seen.wall && !flying && g.cast(at.copy(foe.at).setY(foe.at.y + 0.2), down, 3, none) > 2.4) { list.push('skeet'); if (n < 2) say('skeet', 1) }
    if (gun && self.ammo === 0) list.push('last')
    if (self.alive && f[P.hp] < 20) list.push('close')
    if (g.time - (this.hits.get(e.b) ?? -9) < 1.6) list.push('save')
    if (g.mode === L.M_ZONE && foe && !list.length && this.inZone(foe.at)) list.push('guard')
    list.sort((a, b) => MEDALS[b][2] - MEDALS[a][2]).slice(0, 3).forEach(m => this.won(m))
    g.hud.points(100, e.v === 20 ? 'Blade' : e.v === 21 ? 'Grenade' : e.nx === 2 ? 'Headshot' : 'Taken down')
  }
  private inZone(p: V) { const z = this.g.map.spots.filter(s => s.kind === 2)[this.g.last!.match[M.zone]]; return !!z && Math.abs(p.x - z.at[0]) < z.size[0] && Math.abs(p.z - z.at[2]) < z.size[2] }
  /** Brings the medals that are due. The rules count our help. */
  frame() {
    const g = this.g; for (; this.due.length && this.due[0].at <= g.time; this.due.shift()) { const { m } = this.due[0]; g.hud.medal(m); g.sound.play(m.startsWith('streak') ? 'streak' : `medal${MEDALS[m][2]}`) }
    const n = this.g.self.u[P.assists]; if (this.assists >= 0 && n > this.assists) this.g.hud.points(25, 'Assist'); this.assists = n
  }
  /** The core left a hand here. */
  toss(by: number, p: V) { this.thrown = by === this.g.me ? p : null }
  scored(e: Happening) {
    if (e.b !== this.g.me) return
    this.g.hud.points(e.v * 100, e.v === 2 ? 'Dunk' : 'Thrown in')
    if (e.v === 2) this.won('dunk'); else if (this.thrown && this.thrown.distanceTo(at.set(e.x, e.y, e.z)) > 9) this.won('toss')
  }
}

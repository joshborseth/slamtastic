/** What the announcer says in a match, and when. Everything he says is decided here, so that he never says two things about the same moment, nor the same thing twice.
 *  He is short, and he is wrong to speak when it is late: whatever waits too long is not said at all. How urgent a line is decides how long that is. */
import * as L from '../../shared/layout.ts'
import { inRounds, stakeOf } from '../../shared/modes.ts'
import type { Happening } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import type { Medal } from '../hud/icons.ts'
import { floats } from '../match/util.ts'

const M = L.Match
/** The name of each mode, by number. */
const NAMES = ['hardpoint', 'search', 'overload', '', 'team', 'control']
/** How urgent: nice to know, worth knowing, act on it, act now, and what decides a match. */
const ASIDE = 0, NEWS = 1, ACT = 2, NOW = 3, END = 4, LAST = 5
/** What we did ourselves, as far as it is said. */
const OWN: Partial<Record<Medal, number>> = { double: NEWS, triple: ACT, quad: NOW, ace: NOW, clutch: END, first: NEWS, break: ASIDE, trade: ASIDE }
/** Seconds before the same thing is said again, when it can go back and forth all the time. */
const AGAIN: Record<string, number> = { hill_fight: 9, trade: 25, break: 12, core_ours: 4, core_theirs: 4, core_loose: 5, lead: 20, behind: 20, tied: 30 }
/** Seconds a team has the hill before it is said. One that is taken back at once was never lost. */
const HELD = 0.5
/** With this much left on a hill it is said that it moves. */
const MOVES = 10

export class Caller {
  private at = new Map<string, number>(); private once = new Set<string>()
  /** Who had the hill last and since when, and who was last said to have it, 3 being nobody. */
  hill = 3; private hillAt = 0; private told = 3
  /** Whether the hill is about to move, whose hands the core was in and when it left them, and whether our bomb lies about. */
  private moving = false; private core = -1; private coreAt = -9; private bombDown = false
  constructor(private g: Game) {}
  private ours(team: number) { return team === this.g.team }
  /** What is said of one side may be said of the other right after it. */
  private side(name: string, ours: boolean, rank: number) { this.at.delete(`${name}_${ours ? 'theirs' : 'ours'}`); this.say(`${name}_${ours ? 'ours' : 'theirs'}`, rank) }
  say(name: string, rank = NEWS) {
    const t = this.g.time, gap = AGAIN[name] ?? 1.5; if (t - (this.at.get(name) ?? -99) < gap) return false
    this.at.set(name, t); this.g.sound.say(name, rank); return true
  }
  /** Said once in a round. */
  private first(name: string, rank: number) { if (this.once.has(name)) return; this.once.add(name); this.say(name, rank) }

  /** A round, or the match, is about to start. */
  intro(us: number, them: number) {
    const g = this.g, m = g.last!.match, round = m[M.round], attack = this.ours(m[M.attack]), stake = g.warm ? '' : stakeOf(g.mode, us, them, m[M.limit], !!m[M.overtime])
    g.sound.side(g.team); this.hill = this.told = 3; this.core = -1; this.bombDown = false; this.once.clear(); this.at.clear()
    if (g.mode === L.M_RANGE) { this.say('range', NEWS); return }
    if (g.warm) { this.say('warm', NEWS); return }
    if (!inRounds(g.mode) || !round) this.say(NAMES[g.mode], END)
    if (!inRounds(g.mode)) return
    if (stake) this.say(stake === 'final' ? 'final' : `match_${stake}`, END)
    this.say(g.mode === L.M_CTRL ? (attack ? 'take' : 'hold') : attack ? 'attack' : 'defend', NOW)
  }

  heard(e: Happening) {
    const g = this.g, m = g.last!.match, by = g.side(e.a)
    if (e.kind === L.E_LIVE && g.mode !== L.M_RANGE) this.say('go', NEWS)
    if (g.warm || g.mode === L.M_RANGE) return
    switch (e.kind) {
      case L.E_HOLD:
        if (g.mode !== L.M_ZONE || e.a === 3) break
        if (e.a === 2) { this.say('hill_fight', NEWS); break }
        if (e.a !== this.hill) { this.hill = e.a; this.hillAt = g.time } break
      case L.E_ZONE: this.hill = this.told = 3; this.say('hill_new', NOW); break
      case L.E_GRAB:
        // From hand to hand among friends it is no news.
        if (g.mode === L.M_DUNK) { if (by !== this.core || g.time - this.coreAt > 3) this.side('core', this.ours(by), ACT); this.core = by }
        else if (this.bombDown && this.ours(by)) { this.bombDown = false; this.say('bomb_ours', ACT) }
        break
      case L.E_TOSS: this.coreAt = g.time; break
      case L.E_DROP:
        if (g.mode === L.M_DUNK) { this.coreAt = g.time; this.core = -1; this.say('core_loose', ACT) } else if (g.mode === L.M_FUSE && this.ours(m[M.attack])) { this.bombDown = true; this.say('bomb_down', ACT) }
        break
      case L.E_HOME: if (!e.a && m[M.phase] === 1) { this.core = -1; this.say('core_home', NEWS) } break
      case L.E_PLANT: this.say(`bomb_${'ab'[e.b]}`, END); break
      case L.E_DEFUSE: this.say('bomb_safe', END); break
      // The second zone ends the round, which says enough.
      case L.E_CAP: if (e.v === L.PARTS && floats(m)[e.b ? M.cap_a : M.cap_b] < 1) this.side(`zone_${'ab'[e.b]}`, this.ours(e.a), NOW); break
      case L.E_SCORE: this.scored(e); break
    }
  }
  private scored(e: Happening) {
    const g = this.g, m = g.last!.match, good = this.ours(e.a); if (!inRounds(g.mode)) { this.core = -1; this.side('goal', good, NOW); return }
    // The round that decides the match goes without: "Victory" says it all. The point is on the board once the round is no longer live.
    if (m[e.a ? M.score_b : M.score_a] + (m[M.phase] === 1 ? 1 : 0) < m[M.limit]) this.say(good ? 'round_win' : 'round_lose', END)
  }
  /** The match is over. In a series it is the map, or all of it. */
  over(winner: number) {
    const { series: s, team } = this.g, good = winner === team, whole = s && s.plan.length > 1 && winner < 2
    this.say(winner > 1 ? 'draw' : !whole ? (good ? 'win' : 'lose') : (s.wins[winner] + 1) * 2 > s.plan.length ? (good ? 'series_won' : 'series_lost') : good ? 'map_won' : 'map_lost', LAST)
  }
  /** What the clocks and the counts are worth saying. */
  frame() {
    const g = this.g, m = g.last!.match, f = floats(m); if (g.warm || g.over || m[M.phase] !== 1) return
    // A fight that changes nothing is over without a word.
    if (this.hill !== this.told && g.time - this.hillAt >= HELD && this.say(this.ours(this.hill) ? 'hill_ours' : this.ours(this.told) ? 'hill_lost' : 'hill_theirs', ACT)) this.told = this.hill
    if (g.mode === L.M_ZONE && f[M.zone_t] <= MOVES !== this.moving) { this.moving = !this.moving; if (this.moving && f[M.clock] > MOVES + 5) this.say('hill_soon', ACT) }
    // Time is up, but whoever is on the way with the core may still bring it home.
    if (g.mode === L.M_DUNK && f[M.clock] <= 0 && f[M.phase_t] > 0) this.first('last_run', NOW)
    if (g.mode === L.M_CTRL) for (const t of [0, 1]) {
      const n = m[t ? M.lives_b : M.lives_a], who = this.ours(t) ? 'ours' : 'theirs'
      if (n <= 10 && n > 0) this.first(`lives_ten_${who}`, ACT); else if (!n) this.first(`lives_out_${who}`, NOW)
    }
  }
  /** A medal of our own. */
  won(what: Medal) { const rank = OWN[what]; if (rank !== undefined) this.say(what, rank) }
}

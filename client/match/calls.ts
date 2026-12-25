/** What the player is told: hits, kills, medals, the big words and the voice. Runs the moment the server says so, before the picture catches up. */
import * as L from '../../shared/layout.ts'
import { MODES, stakeOf } from '../../shared/modes.ts'
import type { Happening } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { OURS, THEIRS } from '../gfx/things.ts'
import { Medals } from './medals.ts'
import { clamp, floats, V } from './util.ts'

const P = L.Player, M = L.Match
export class Calls {
  readonly medals: Medals
  private alone = 0; private lead = 0; private points = [false, false]; private soon = false; private over = false; private extra = false; private left = 0; private hot = 0; private few = false
  /** Who threw the grenade with that number. */
  readonly thrown = new Map<number, number>()
  /** For each seat, how often we took them down and they us. */
  private duels = new Map<number, [number, number]>()
  /** Team Deathmatch: who was said to be ahead, since when it is as it is, when something was last said, and how near each side was to the end (1 ten to go, 2 one), and which end is ours. */
  private said = 0; private since = 0; private told = -99; private near: number[] | null = null; private end = 0; private ending: number | null = null
  constructor(private g: Game) { this.medals = new Medals(g) }
  private ours(t: number) { return t === this.g.team }
  duel(seat: number) { let d = this.duels.get(seat); if (!d) this.duels.set(seat, (d = [0, 0])); return d }

  /** A round, or the match, is about to start. The way in shows the words, this says them. */
  intro() {
    const g = this.g, m = MODES[g.mode], match = g.last!.match, round = match[M.round], attack = this.ours(match[M.attack])
    const score = [match[M.score_a], match[M.score_b]], us = score[g.team], them = score[1 - g.team], stake = g.warm ? '' : stakeOf(g.mode, us, them, match[M.limit], !!match[M.overtime])
    this.alone = 0; this.few = false; this.medals.round(); g.fx.clear()
    if (g.mode === L.M_RANGE) return
    if (g.mode === L.M_FUSE) {
      if (stake === 'final') { g.sound.say('match_ours', 4); this.points = [true, true] }
      else if (stake === 'ours') { g.sound.say('match_ours', 4); this.points[0] = true }
      else if (stake === 'theirs') { g.sound.say('match_theirs', 4); this.points[1] = true }
      g.sound.say(round ? (attack ? 'attack' : 'defend') : 'fuse', 3)
    } else g.sound.say(g.warm ? 'warm' : g.mode === L.M_TEAM ? 'team' : m.name.toLowerCase(), 3)
  }

  heard(e: Happening) {
    this.g.trainer?.heard(e)
    const g = this.g, { hud, sound, me } = g, say = (n: string, r = 1) => sound.say(n, r), by = this.ours(g.side(e.a))
    if (e.kind === L.E_HIT) this.hit(e)
    if (e.kind === L.E_THROW) this.thrown.set(e.b, e.a)
    if (e.kind === L.E_KILL) {
      if (e.b === me) hud.hush()
      if (e.a === me && e.b !== me) { this.duel(e.b)[0]++; g.story.streak = Math.max(g.story.streak, e.ny); g.story.longest = Math.max(g.story.longest, e.nz); g.input.shake(0.2, 0.7, 80); g.eyes.punch() } else if (e.b === me && e.a !== me) this.duel(e.a)[1]++
      if (g.mode !== L.M_RANGE) { hud.fell({ by: g.name(e.a), byOurs: by, who: g.name(e.b), whoOurs: this.ours(g.side(e.b)), how: e.v, mine: e.a === me || e.b === me, alone: e.a === e.b, signs: this.medals.signs(e) }); this.medals.fell(e) }
      if (g.mode === L.M_TEAM && e.a === me && e.b === me && !g.warm) hud.banner('Their point', 'You took yourself down', 1900, 'bad')
    }
    if (g.warm && e.kind !== L.E_LIVE) return
    switch (e.kind) {
      case L.E_LIVE: if (g.mode !== L.M_RANGE) { sound.play('go'); say('go', 2); hud.banner(g.mode === L.M_FUSE ? (this.ours(g.last!.match[M.attack]) ? 'Attack' : 'Defend') : 'Go', '', 1000) } break
      case L.E_HOLD: {
        const n = e.a === 2 ? 'zone_fight' : e.a === 3 ? '' : this.ours(e.a) ? 'zone_ours' : 'zone_theirs'
        if (n) { say(n); sound.play(e.a === 2 ? 'contest' : this.ours(e.a) ? 'zone' : 'enemypoint') }
        if (e.v === 1 && this.ours(e.a) && g.alive) {
          const z = g.map.spots.filter(s => s.kind === 2)[e.b], f = g.rules.own.f
          if (z && Math.abs(f[P.x] - z.at[0]) < z.size[0] && Math.abs(f[P.z] - z.at[2]) < z.size[2] && f[P.y] > z.at[1] - 0.6 && f[P.y] < z.at[1] + z.size[1]) hud.points(50, 'Zone captured')
        }
        break
      }
      case L.E_ZONE: say('zone_new', 2); sound.play('zone'); hud.banner('New zone', g.map.zones[e.a] ?? '', 1800); break
      case L.E_GRAB:
        sound.play('grab')
        if (g.mode === L.M_DUNK) { say(by ? 'core_ours' : 'core_theirs'); if (e.a === me) hud.banner('You have the core', 'Take it through their ring, or fire to throw.', 2200) }
        else if (by) { say('bomb_ours'); if (e.a === me) hud.banner('You have the bomb', 'Plant at A or B', 2200) }
        break
      case L.E_TOSS: this.medals.toss(e.a, new V(e.x, e.y, e.z)); break
      case L.E_DROP: if (g.mode === L.M_DUNK) say('core_loose', 0); else if (g.mode === L.M_FUSE && this.ours(g.last!.match[M.attack])) say('bomb_down'); break
      case L.E_HOME: if (g.last!.match[M.phase] === 1 && g.mode === L.M_DUNK) say('core_home', 0); break
      case L.E_PLANT: say('bomb_set', 3); sound.play('plant'); hud.banner('Bomb planted', `Site ${'AB'[e.b]}`, 2200, by ? 'good' : 'bad'); if (e.a === me) { hud.points(100, 'Planted'); this.medals.won('plant') } break
      case L.E_DEFUSE: say('bomb_safe', 3); sound.play('defuse'); if (e.a === me) { hud.points(100, 'Defused'); this.medals.won('safe') } break
      case L.E_SCORE: this.scored(e); break
      // As a rule the page knew it with the shot. A blast, or somebody who came back a moment ago, is only known now.
      case L.E_SAFE: if (e.a === me && g.time - this.vain > 0.5) this.blocked(); break
    }
  }
  private hit(e: Happening) {
    const g = this.g, { hud, sound, me } = g, dead = e.ny === 1, head = e.nx === 2
    this.medals.hit(e)
    if (e.a === me && e.b !== me) {
      g.story.hits++; if (head) g.story.heads++
      if (dead) { hud.hit(head, true); this.tick(head, true, !e.told) } else if (!e.told) this.struck(e)
    }
    if (e.b === me) {
      const from = g.people.get(e.a)?.at, f = g.rules.own.f
      const yaw = from && e.a !== me ? Math.atan2(-(from.x - f[P.x]), -(from.z - f[P.z])) : undefined
      if (yaw !== undefined) hud.hurt(yaw, clamp(e.v / 70, 0.15, 1))
      g.eyes.hit(e.v, yaw === undefined ? 0 : yaw - g.input.yaw); sound.play('hurt', { gain: clamp(0.6 + e.v / 90, 0.6, 1.4) }); g.input.shake(0.5, 0.6, 90)
    }
  }
  /** What a hit sounds like. The knock of a kill comes after the tick of the shot that did it, which was heard already unless it is `fresh`. */
  tick(head: boolean, dead: boolean, fresh = true) { const { sound } = this.g; if (fresh) sound.play(head ? 'head' : 'hit'); if (dead) sound.play(head ? 'headkill' : 'kill') }
  /** We hit somebody: a tick in the sights and in the ears. As a rule the page knows it as the shot leaves the gun, long before the server says so. */
  struck(e: Happening) {
    const g = this.g, head = e.nx === 2, o = g.people.get(e.b)
    g.hud.hit(head, false); this.tick(head, false); if (g.rules.own.f[P.melee_t] > 0) g.sound.play('knifehit')
    if (o) o.hitAt = g.time
  }
  /** Our shot met somebody who has only just come back and cannot be hurt yet: a dull knock and a grey mark, or it would look like a miss. */
  blocked() { this.vain = this.g.time; this.g.hud.blocked(); this.g.sound.play('hit', { rate: 0.5, gain: 0.7 }) }
  private vain = -9
  private scored(e: Happening) {
    const g = this.g, good = this.ours(e.a), { hud, sound } = g
    if (g.mode === L.M_FUSE) {
      if (e.v === 3) sound.say('bomb_boom', 4); sound.say(good ? 'round_win' : 'round_lose', 3); sound.music(good ? 'round_won' : 'round_lost', true); hud.banner(good ? 'Round won' : 'Round lost', ['', 'Everyone down', 'Bomb defused', 'Bomb went off', 'Out of time'][e.v] ?? '', 3600, good ? 'good' : 'bad')
      if (good && this.alone > 1 && g.alive) { this.medals.won('clutch'); sound.say('clutch', 4) }
      return
    }
    sound.play('score'); sound.play('ring', { at: new V(e.x, e.y, e.z) }); if (e.v === 2) g.people.cry(e.b, 'cheer', g.me); sound.say(e.v === 2 ? (good ? 'dunk_ours' : 'dunk_theirs') : good ? 'throw_ours' : 'throw_theirs', 3)
    hud.banner(e.v === 2 ? 'Dunk' : 'Scored', `${g.name(e.b)} +${e.v}`, 2400, good ? 'good' : 'bad'); this.medals.scored(e)
    const at = new V(e.x, e.y, e.z), c = good ? OURS : THEIRS; g.fx.burst(at, c, 1.4); g.things.scored(at); g.fx.shake = Math.max(g.fx.shake, 0.25)
  }

  /** How hot it is: the music follows. It keeps quiet until something is at stake, so steps can be heard. */
  private heat(us: number, them: number, limit: number, clock: number, m: Uint32Array) {
    const g = this.g, phase = m[M.phase], fuse = g.mode === L.M_FUSE, planted = fuse && m[M.thing] === 3, stake = stakeOf(g.mode, us, them, limit, !!m[M.overtime]); let k = 0
    if (!g.warm && g.mode !== L.M_RANGE && !g.over) {
      if (phase === 0) k = stake === 'final' ? 0.8 : stake ? 0.62 : 0.42
      else if (phase === 1) k = Math.max(planted ? 0.45 + 0.55 * (1 - clamp(floats(m)[M.thing_t] / 40)) : clock < 30 ? 0.35 + 0.65 * (1 - clamp(clock / 30)) : 0, m[M.overtime] ? 0.85 : 0, this.alone ? 0.4 : 0, g.mode === L.M_TEAM ? clamp((Math.max(us, them) - limit + 11) / 10) * 0.7 : stake === 'final' ? 0.55 : stake ? (fuse ? 0.35 : 0.3) : 0)
    }
    if (Math.abs(k - this.hot) > 0.02 || (k === 0) !== (this.hot === 0)) { this.hot = k; g.sound.heat(k) }
  }
  /** The only one of ours still standing, against so many. */
  last(against: number) { if (this.alone) return; this.alone = against; this.g.sound.say('last', 2); this.g.hud.banner('Last one standing', against > 1 ? `One against ${['', 'one', 'two', 'three', 'four'][against]}` : '', 2000) }
  /** One of theirs still stands, and more than one of ours. */
  nearly() { if (this.few) return; this.few = true; this.g.sound.say('last_enemy', 2) }
  /** Team Deathmatch, where every kill moves the score: who is ahead, once it has stood for a moment, then ten to go, then the last one. */
  private race(us: number, them: number, limit: number, extra: boolean, end: number) {
    const { sound, hud, time } = this.g, lead = Math.sign(us - them), now = [us, them].map(n => (n >= limit - 1 ? 2 : limit >= 20 && n >= limit - 10 ? 1 : 0))
    // Whoever comes in late hears nothing old.
    if (!this.near) { this.near = now; this.lead = this.said = lead; this.end = end }
    if (end !== this.end) { this.end = end; sound.say('turned'); hud.banner('Sides changed', 'They come from the other end now', 2200) }
    for (const i of [1, 0]) if (now[i] > this.near[i]) {
      this.near[i] = now[i]; this.told = time; if (extra) continue
      if (now[i] === 2) { sound.say(i ? 'last_theirs' : 'last_ours', 4); hud.banner(i ? 'They need one more' : 'One more', i ? 'Stay up' : 'The next kill wins', 2600, i ? 'bad' : 'good') }
      else { sound.say(i ? 'ten_theirs' : 'ten_ours', 3); hud.banner(i ? 'They need ten more' : 'Ten to go', '', 2200, i ? 'bad' : 'good') }
    }
    if (lead !== this.lead) { this.lead = lead; this.since = time }
    // The first kill has its own call.
    if (Math.max(us, them) > 2 && lead !== this.said && time - this.since > 1 && time - this.told > 9) { this.said = lead; this.told = time; sound.say(lead > 0 ? 'lead' : lead < 0 ? 'behind' : 'tied') }
  }
  /** What the score and the clock are worth saying. */
  score(us: number, them: number, limit: number, clock: number, m: Uint32Array) {
    const g = this.g, { sound, hud, mode } = g
    this.medals.frame(); this.heat(us, them, limit, clock, m)
    if (g.warm || mode === L.M_RANGE) return
    if (g.over) {
      if (this.over) return
      // The news that it is over can be here before the last point is.
      if (m[M.phase] !== 3) { this.ending ??= g.time; if (g.time - this.ending < 0.4) return }
      this.over = true
      const w = g.winner >= 0 ? g.winner : m[M.winner], good = w === g.team
      sound.say(w > 1 ? 'draw' : good ? 'win' : 'lose', 5); sound.music(good ? 'win' : 'lose', true); hud.banner(w > 1 ? 'Draw' : good ? 'Victory' : 'Defeat', `${us} to ${them}`, 2600, `large ${good ? 'good' : 'bad'}`)
      return
    }
    if (m[M.phase] !== 1) return
    const lead = Math.sign(us - them)
    if (mode === L.M_TEAM) this.race(us, them, limit, !!m[M.overtime], m[M.zone])
    else if (lead !== this.lead && mode !== L.M_FUSE) { if (g.time > 8) sound.say(lead > 0 ? 'lead' : lead < 0 ? 'behind' : 'tied'); this.lead = lead }
    const point = mode === L.M_TEAM ? 1e9 : mode === L.M_ZONE ? limit - 15 : limit - (mode === L.M_DUNK ? 2 : 1)
    if (us >= point && !this.points[0]) { this.points[0] = true; sound.say('match_ours', 2) }
    if (them >= point && !this.points[1]) { this.points[1] = true; sound.say('match_theirs', 2) }
    if (m[M.overtime] && !this.extra) { this.extra = true; sound.say(mode === L.M_TEAM ? 'overtime_kill' : 'overtime', 4); hud.banner('Overtime', mode === L.M_TEAM ? 'Next kill wins' : mode === L.M_ZONE ? 'First to 10 points' : 'Next score wins', 3000) }
    const left = mode === L.M_FUSE && m[M.thing] === 3 ? 0 : Math.ceil(clock)
    if (left !== this.left) { this.left = left; if (left === 60) sound.say('minute', 2); if (left === 10) sound.say('ten', 3); if (left <= 10 && left > 0) sound.play('tick', { gain: 1.2 - left / 16 }) }
    if ((clock < 30 || us >= point || them >= point) && mode !== L.M_FUSE && !this.soon) { this.soon = true; if (clock < 30) sound.say('soon', 2) }
  }
}

/** What the player is told: hits, kills, medals, the big words and the voice. Runs the moment the server says so, before the picture catches up. */
import * as L from '../../shared/layout.ts'
import { ENDED, inRounds, stakeOf } from '../../shared/modes.ts'
import { callAt } from '../../shared/map.ts'
import type { Happening } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { OURS, THEIRS } from '../gfx/things.ts'
import { CALL, CALLS, words } from '../hud/wheel.ts'
import { Caller } from '../sound/caller.ts'
import { Medals } from './medals.ts'
import { clamp, floats, V } from './util.ts'

const P = L.Player, M = L.Match, aim = new V(), none = new V()
export class Calls {
  readonly medals: Medals; readonly caller: Caller
  private alone = 0; private lead = 0; private points = [false, false]; private soon = false; private over = false; private extra = false; private sudden = false; private left = 0; private hot = 0; private few = false
  /** Who threw the grenade with that number. */
  readonly thrown = new Map<number, number>()
  /** For each seat, how often we took them down and they us. */
  private duels = new Map<number, [number, number]>()
  /** Team Deathmatch: who was said to be ahead, since when it is as it is, when something was last said, and how near each side was to the end (1 ten to go, 2 one), and which end is ours. */
  private said = 0; private since = 0; private told = -99; private near: number[] | null = null; private end = 0
  constructor(private g: Game) { this.medals = new Medals(g); this.caller = new Caller(g) }
  /** Where one of ours came back last. */
  home: { x: number; z: number } | null = null
  private ours(t: number) { return t === this.g.team }
  /** Why we attack or defend in the round that decides. In Control whoever took more in the rounds before attacks again. */
  private decides(m: Uint32Array) {
    const attack = this.ours(m[M.attack])
    if (this.g.mode === L.M_CTRL && m[M.took_a] !== m[M.took_b]) return attack ? 'You captured more, so you attack' : 'They captured more, so you defend'
    return attack ? 'You attack. The winner takes the match' : 'You defend. The winner takes the match'
  }
  duel(seat: number) { let d = this.duels.get(seat); if (!d) this.duels.set(seat, (d = [0, 0])); return d }

  /** A round, or the match, is about to start. The way in shows the words, this says them. */
  intro() {
    const g = this.g, match = g.last!.match
    const score = [match[M.score_a], match[M.score_b]], us = score[g.team], them = score[1 - g.team], stake = g.warm ? '' : stakeOf(g.mode, us, them, match[M.limit], !!match[M.overtime])
    this.alone = 0; this.few = false; this.medals.round(); g.fx.clear(); this.caller.intro(us, them)
    if (inRounds(g.mode)) { if (stake === 'final' || stake === 'ours') this.points[0] = true; if (stake === 'final' || stake === 'theirs') this.points[1] = true }
  }

  /** What we did to each of them lately, for calling out who is nearly down. */
  private hurt = new Map<number, { n: number; at: number }>()
  /** What a short press means where we look: an enemy we have nearly down, the next hill, a bomb or a core that lies there. */
  meant() {
    const g = this.g, eye = g.view.camera.position, m = g.last!.match, mf = floats(m), way = g.eyes.way
    for (const [seat, h] of this.hurt) { const o = g.people.get(seat); if (h.n >= 60 && g.time - h.at < 4 && o?.seen?.alive && aim.set(o.at.x, o.at.y + 1.1, o.at.z).sub(eye).normalize().dot(way) > 0.985) return CALL.shot }
    const far = Math.min(90, g.cast(eye, way, 90, none)), x = eye.x + way.x * far, y = eye.y + way.y * far, z = eye.z + way.z * far, near = (px: number, pz: number) => Math.hypot(px - x, pz - z) < 3
    if (g.warm) return 0
    if (g.mode === L.M_ZONE && this.medals.within(2, (m[M.zone] + 1) % g.map.zones.length, x, y, z)) return CALL.next
    return (g.mode === L.M_DUNK || g.mode === L.M_FUSE) && m[M.thing] >= 2 && near(mf[M.thing_x], mf[M.thing_z]) ? CALL.thing : 0
  }
  /** One of ours called something, or marked an enemy. */
  marked(seat: number, call: number, danger: boolean, x: number, y: number, z: number) {
    const g = this.g; if (!call && !danger) return
    const next = call === CALL.next && g.mode === L.M_ZONE, place = next ? g.map.zones[(g.last!.match[M.zone] + 1) % g.map.zones.length] : CALLS[call]?.me ? '' : (callAt(g.map.calls, x, y, z)?.name ?? ''), text = call ? words(call, g.mode) : 'Enemy', who = g.who.find(w => w.seat === seat); if (who) g.sound.mate(text, { seat, face: who.look.face })
    g.hud.chatter.add(g.name(seat), next ? `${text} to ${place}` : place ? `${text}, ${place}` : text, danger || !!CALLS[call]?.foe)
  }

  heard(e: Happening) {
    this.g.trainer?.heard(e); this.caller.heard(e)
    const g = this.g, { hud, sound, me } = g, by = this.ours(g.side(e.a))
    if (e.kind === L.E_SHOT && e.a === me) { g.story.shots++; this.flying = g.last!.tick }
    if (e.kind === L.E_BLAST) this.flying = -1
    if (e.kind === L.E_HIT) this.hit(e)
    if (e.kind === L.E_THROW) this.thrown.set(e.b, e.a)
    if (e.kind === L.E_SPAWN && this.ours(g.side(e.a))) this.home = { x: e.x, z: e.z }
    if (e.kind === L.E_KILL) {
      if (e.b === me) hud.hush()
      if (e.a === me && !this.ours(g.side(e.b))) { this.duel(e.b)[0]++; g.story.streak = Math.max(g.story.streak, e.ny); g.story.longest = Math.max(g.story.longest, e.nz); g.input.shake(0.2, 0.7, 80); g.eyes.punch() } else if (e.b === me && !by) this.duel(e.a)[1]++
      if (g.mode !== L.M_RANGE) { hud.fell({ by: g.name(e.a), byOurs: by, who: g.name(e.b), whoOurs: this.ours(g.side(e.b)), how: e.v, mine: e.a === me || e.b === me, alone: e.a === e.b, signs: this.medals.signs(e), trade: this.medals.traded(e) }); this.medals.fell(e) }
      if (g.mode === L.M_TEAM && e.a === me && e.b === me && !g.warm) hud.banner('Their point', 'Your own death gave them a point', 1900, 'bad')
    }
    if (g.warm && e.kind !== L.E_LIVE) return
    switch (e.kind) {
      case L.E_LIVE: this.medals.live(); if (g.mode !== L.M_RANGE) { sound.play('go'); hud.banner(inRounds(g.mode) ? (this.ours(g.last!.match[M.attack]) ? 'Attack' : 'Defend') : 'Go', '', 1000) } break
      case L.E_HOLD: {
        if (e.a !== 3 && (g.mode !== L.M_CTRL || e.a === 2 || e.a === g.last!.match[M.attack])) sound.play(e.a === 2 ? 'contest' : this.ours(e.a) ? 'zone' : 'enemypoint')
        if (e.v === 1 && this.ours(e.a) && this.stands(2, e.b)) hud.points(50, 'Hill captured')
        break
      }
      case L.E_CAP: this.captured(e); break
      case L.E_STUCK: if (e.a === me && !this.ours(g.side(e.b))) this.medals.won('stuck'); break
      case L.E_ZONE: sound.play('zone'); hud.banner('New hill', g.map.zones[e.a] ?? '', 1800); break
      case L.E_GRAB:
        sound.play('grab')
        if (g.mode === L.M_DUNK) { if (e.a === me) hud.banner('You have the core', 'Run it into their goal', 2000) }
        else if (by) { if (e.a === me) hud.banner('You have the bomb', 'Plant at A or B', 2200) }
        break
      case L.E_PLANT: hud.did(g.name(e.a), by, 'bomb', `Planted at ${'AB'[e.b]}`, e.a === me); sound.play('plant'); hud.banner('Bomb planted', `Site ${'AB'[e.b]}`, 2200, by ? 'good' : 'bad'); if (e.a === me) { hud.points(100, 'Planted'); this.medals.won('plant') } break
      case L.E_DEFUSE: hud.did(g.name(e.a), by, 'safe', 'Defused', e.a === me); sound.play('defuse'); if (e.a === me) { hud.points(100, 'Defused'); this.medals.won('safe') } break
      case L.E_SCORE: this.scored(e); break
      // As a rule the page knew it with the shot. A blast, or somebody who came back a moment ago, is only known now.
      case L.E_SAFE: if (e.a === me && g.time - this.vain > 0.5) this.blocked(); break
    }
  }
  /** The step of our last shot, until it has hit somebody. Whoever a blast or a knife meets, or the same shot behind them, is no other shot that hit. */
  private flying = -1
  private hit(e: Happening) {
    const g = this.g, { hud, sound, me } = g, dead = e.ny === 1, head = e.nx === 2
    if (e.a === me && e.b !== me && g.side(e.b) === g.side(me)) { if (!e.told) this.struck(e) } else if (e.a === me && e.b !== me) {
      const h = this.hurt.get(e.b); this.hurt.set(e.b, { n: (h && g.time - h.at < 4 && !dead ? h.n : 0) + (dead ? 0 : e.v), at: g.time })
      if (this.flying === g.last!.tick) { this.flying = -1; g.story.hits++; if (head) g.story.heads++ }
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
    const g = this.g, head = e.nx === 2, o = g.people.get(e.b); if (g.side(e.b) === g.side(g.me)) { g.hud.friend(); g.sound.play('friend'); return }
    g.hud.hit(head, false); this.tick(head, false); if (g.rules.own.f[P.melee_t] > 0) g.sound.play('knifehit')
    if (o) o.hitAt = g.time
  }
  /** Our shot met somebody who has only just come back and cannot be hurt yet: a dull knock and a grey mark, or it would look like a miss. */
  blocked() { this.vain = this.g.time; this.g.hud.blocked(); this.g.sound.play('hit', { rate: 0.5, gain: 0.7 }) }
  private vain = -9
  private scored(e: Happening) {
    const g = this.g, good = this.ours(e.a), { hud, sound } = g
    if (inRounds(g.mode)) {
      sound.music(good ? 'round_won' : 'round_lost', true); hud.banner(good ? 'Round won' : 'Round lost', ENDED[e.v] ?? '', 3600, good ? 'good' : 'bad')
      if (good && this.alone > 1 && g.alive) this.medals.won('clutch')
      return
    }
    sound.play('score'); sound.play('goal', { at: new V(e.x, e.y, e.z) })
    if (e.b < 8) hud.did(g.name(e.b), good, 'goal', 'Goal', e.b === g.me); hud.banner(good ? 'Goal' : 'Their goal', g.name(e.b), 2200, good ? 'good' : 'bad'); if (e.b === g.me) { hud.points(200, 'Goal'); this.medals.won('goal') }
    const at = new V(e.x, e.y, e.z), c = good ? OURS : THEIRS; g.fx.burst(at, c, 1.4); g.things.scored(at); g.fx.shake = Math.max(g.fx.shake, 0.25)
  }
  /** Whether we stand in the `nth` spot of a kind. */
  private stands(kind: number, nth: number) { const g = this.g, { f } = g.rules.own; return g.alive && this.medals.within(kind, nth, f[P.x], f[P.y], f[P.z]) }
  /** Control: the attackers have finished a part of a zone, or the whole of it. */
  private captured(e: Happening) {
    const g = this.g, good = this.ours(e.a), site = 'AB'[e.b], whole = e.v === 3
    g.sound.play(good ? 'zone' : 'enemypoint')
    if (whole) g.hud.banner(good ? `${site} captured` : `${site} lost`, 'One minute added', 2200, good ? 'good' : 'bad')
    if (good && this.stands(9, e.b)) { g.hud.points(50, whole ? 'Zone captured' : 'Part of a zone captured'); if (whole) this.medals.won('cap') }
  }

  /** The music keeps out of the match, for steps are heard in the quiet. It plays on the way in, and again in the last half minute of a match that goes by the clock. */
  private heat(clock: number, m: Uint32Array) {
    const g = this.g, phase = m[M.phase], off = g.warm || g.mode === L.M_RANGE || g.over, k = off ? 0 : phase === 0 && !m[M.round] ? 0.42 : phase === 1 && !inRounds(g.mode) && !m[M.overtime] && clock < 30 ? 0.35 + 0.65 * (1 - clamp(clock / 30)) : 0
    if (Math.abs(k - this.hot) > 0.02 || (k === 0) !== (this.hot === 0)) { this.hot = k; g.sound.heat(k) }
  }
  /** The only one of ours still standing, against so many. */
  last(against: number) { if (this.alone) return; this.alone = against; this.caller.say('last', 2); this.g.hud.banner('Last one standing', against > 1 ? `1v${against}` : '', 2000) }
  /** One of theirs still stands, and more than one of ours. */
  nearly() { if (this.few) return; this.few = true; this.caller.say('last_enemy', 2) }
  /** Team Deathmatch, where every kill moves the score: who is ahead, once it has stood for a moment, then ten to go, then the last one. */
  private race(us: number, them: number, limit: number, extra: boolean, end: number) {
    const { caller } = this, { hud, time } = this.g, lead = Math.sign(us - them), now = [us, them].map(n => (n >= limit - 1 ? 2 : limit >= 20 && n >= limit - 10 ? 1 : 0))
    // Whoever comes in late hears nothing old.
    if (!this.near) { this.near = now; this.lead = this.said = lead; this.end = end }
    if (end !== this.end) { this.end = end; caller.say('turned'); hud.banner('Sides changed', 'The enemy now spawns at the other end', 2200) }
    for (const i of [1, 0]) if (now[i] > this.near[i]) {
      this.near[i] = now[i]; this.told = time; if (extra) continue
      if (now[i] === 2) { caller.say(i ? 'last_theirs' : 'last_ours', 4); hud.banner(i ? 'They need one more' : 'One more kill', i ? 'Stay alive' : 'It wins the match', 2600, i ? 'bad' : 'good') }
      else { caller.say(i ? 'ten_theirs' : 'ten_ours', 3); hud.banner(i ? 'They need ten more' : 'Ten to go', '', 2200, i ? 'bad' : 'good') }
    }
    if (lead !== this.lead) { this.lead = lead; this.since = time }
    // The first kill has its own call.
    if (Math.max(us, them) > 2 && lead !== this.said && time - this.since > 1 && time - this.told > 9) { this.said = lead; this.told = time; caller.say(lead > 0 ? 'lead' : lead < 0 ? 'behind' : 'tied') }
  }
  /** What the score and the clock are worth saying. */
  score(us: number, them: number, limit: number, clock: number, m: Uint32Array) {
    const g = this.g, { caller } = this, { sound, hud, mode } = g
    this.medals.frame(); caller.frame(); this.heat(clock, m)
    if (g.warm || mode === L.M_RANGE) return
    if (g.over) {
      if (this.over) return
      this.over = true
      const w = g.winner >= 0 ? g.winner : m[M.winner], good = w === g.team
      caller.over(w); sound.music(good ? 'win' : 'lose', true); hud.banner(w > 1 ? 'Draw' : good ? 'Victory' : 'Defeat', `${us} to ${them}`, 2600, `large ${good ? 'good' : 'bad'}`)
      return
    }
    if (m[M.phase] !== 1) return
    const lead = Math.sign(us - them)
    if (mode === L.M_TEAM) this.race(us, them, limit, !!m[M.overtime], m[M.zone])
    else if (lead !== this.lead && !inRounds(mode)) { if (g.time > 8) caller.say(lead > 0 ? 'lead' : lead < 0 ? 'behind' : 'tied', 0); this.lead = lead }
    const point = mode === L.M_TEAM ? 1e9 : mode === L.M_ZONE ? limit - 15 : limit - 1
    if (us >= point && !this.points[0]) { this.points[0] = true; caller.say(mode === L.M_ZONE ? 'near_ours' : 'match_ours', 3) }
    if (them >= point && !this.points[1]) { this.points[1] = true; caller.say(mode === L.M_ZONE ? 'near_theirs' : 'match_theirs', 3) }
    if (m[M.overtime] && !this.extra) { this.extra = true; if (!inRounds(mode)) caller.say(mode === L.M_ZONE ? 'overtime' : 'overtime_next', 4); hud.banner(inRounds(mode) ? 'Final round' : 'Overtime', mode === L.M_TEAM ? 'Next kill wins' : mode === L.M_ZONE ? 'First to 10 points' : inRounds(mode) ? this.decides(m) : 'Next goal wins. If nobody scores, the longest carry does', 3000) }
    // Level when the overtime is up as well: the rules let play go on until somebody has done something.
    if (m[M.overtime] && !inRounds(mode) && !this.sudden && clock <= 0 && us === them && m[M.cap_a] === m[M.cap_b]) { this.sudden = true; hud.banner('Sudden death', mode === L.M_TEAM ? 'Next kill wins' : mode === L.M_ZONE ? 'Next point wins' : 'First to move the core toward the goal wins', 3000) }
    const left = mode === L.M_FUSE && m[M.thing] === 3 ? 0 : Math.ceil(clock)
    if (left !== this.left) { this.left = left; if (left === 60) caller.say('minute', 2); if (left === 10) caller.say('ten', 3); if (left <= 10 && left > 0) sound.play('tick', { gain: 1.2 - left / 16 }) }
    if ((clock < 30 || us >= point || them >= point) && !inRounds(mode) && !this.soon) { this.soon = true; if (clock < 30) caller.say('soon', 2) }
  }
}

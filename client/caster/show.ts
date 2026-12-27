/** The broadcast over the picture: gathers what is known of everybody once a frame and has the parts in `show/` draw it, with the letters of the HUD, so a film of the canvas has all of it. */
import type * as THREE from 'three'
import * as L from '../../shared/layout.ts'
import { ENDED, inRounds } from '../../shared/modes.ts'
import type { Game } from '../game.ts'
import type { Icon } from '../hud/icons.ts'
import { Marks } from '../hud/marks.ts'
import { CALLS, words } from '../hud/wheel.ts'
import type { Ink } from '../hud/ink.ts'
import { patchPiece } from '../hud/sheet.ts'
import { Ticker } from '../hud/ticker.ts'
import { clamp, V } from '../match/util.ts'
import { Bar } from './show/bar.ts'
import { Calls } from './show/calls.ts'
import { Cards } from './show/cards.ts'
import { Chart } from './show/chart.ts'
import { faced, facing, inOrder } from './show/front.ts'
import { Tags } from './show/tags.ts'
import { Third } from './show/third.ts'
import type { Player, Pocket, Shown } from './show/types.ts'
import type { Notes } from './notes.ts'
import type { Told } from './reel.ts'
import { manyWord, type Stats } from './stats.ts'

const P = L.Player, M = L.Match, head = new V(), LETHAL: (Icon | undefined)[] = [undefined, 'frag', 'semtex'], TACTICAL: (Icon | undefined)[] = [undefined, 'stun', 'smoke', 'stim']
const pocket = (icon: Icon | undefined, n: number, of: number): Pocket => (icon && of ? { icon, n, of } : null)
export type Now = Pick<Shown, 'at' | 'tick' | 'seat' | 'kind' | 'hidden' | 'place' | 'trails' | 'replay' | 'speed' | 'running' | 'auto' | 'live' | 'behind' | 'low'> & { notes: Notes | null; /** Seconds since the film began, and how high the floor is. */ since: number; floor: number }
export class Show {
  /** Whether the numbers are up, the names over the heads, and the line with the keys. */
  on = true; tags = true; help = false
  readonly calls = new Calls(); private bar = new Bar(); private cards = new Cards(); private chart = new Chart(); private third = new Third(); private names = new Tags(); private marks = new Marks(); private ticker = new Ticker(); private lone = -1
  constructor(private g: Game, private stats: Stats) {}
  clear() { this.ticker.clear(); this.calls.clear(); this.bar.clear(); this.cards.clear(); this.lone = -1 }
  numbers() { this.third.again() }

  /** Something happened in the picture just now. */
  heard({ tick, e }: Told, hidden: number, again = false) {
    const { g, stats, calls } = this, side = (s: number) => facing(g.side(s), g.front), team = (t: number) => g.teams[t]?.name ?? ''
    if (e.kind === L.E_HIT && e.a === hidden && e.b !== hidden) this.names.struck(e.nx === 2, e.ny === 1)
    // What is shown again is no news.
    if (again) return
    if (e.kind === L.E_KILL) {
      const alone = e.a === e.b
      this.ticker.fell({ by: g.name(e.a), byOurs: side(e.a) === 0, who: g.name(e.b), whoOurs: side(e.b) === 0, how: e.v, mine: e.a === hidden || e.b === hidden, alone, signs: e.nx === 2 ? ['head'] : [], trade: stats.traded(e.a, e.b, tick) }); if (side(e.a) === side(e.b)) return
      const n = stats.chain(e.a, tick), run = stats.streak(e.a, tick)
      if (n > 2) calls.say(n > 3 ? 'four' : 'three', manyWord(n), g.name(e.a), side(e.a)); else if ([5, 8, 10, 15, 20].includes(run)) calls.say('flame', `${run} in a row`, g.name(e.a), side(e.a))
    } else if (e.kind === L.E_ZONE) calls.say('zone', g.map.zones[e.a] ?? '', 'New hill')
    else if (e.kind === L.E_LIVE) { this.lone = -1; if (inRounds(g.mode)) calls.say('flag', `Round ${e.a + 1}`, `${team(g.last!.match[M.attack])} attack`, facing(g.last!.match[M.attack], g.front), 2.6) }
    else if (e.kind === L.E_PLANT) calls.say('bomb', 'Bomb planted', `${g.name(e.a)}, ${g.map.sites[e.b]}`, side(e.a)); else if (e.kind === L.E_DEFUSE) calls.say('safe', 'Bomb defused', g.name(e.a), side(e.a))
    else if (e.kind === L.E_CAP && e.v >= L.PARTS) calls.say('zone', `Zone ${'AB'[e.b]} captured`, (g.map.points ?? g.map.sites)[e.b], facing(e.a, g.front))
    else if (e.kind === L.E_SCORE && inRounds(g.mode)) { if (this.lone >= 0 && g.side(this.lone) !== e.a) calls.drop('clutch'); calls.say('flag', `Round to ${team(e.a)}`, ENDED[e.v] ?? '', facing(e.a, g.front), 4.5) } else if (e.kind === L.E_SCORE && e.b < 8) calls.say('goal', `Point for ${team(e.a)}`, g.name(e.b), facing(e.a, g.front))
    else if (e.kind === L.E_OVER) { const s = g.last!.match; calls.say('ace', e.a < 2 ? `${team(e.a)} win` : 'Draw', `${Math.max(s[M.score_a], s[M.score_b])} to ${Math.min(s[M.score_a], s[M.score_b])}`, facing(e.a, g.front), 8) }
  }

  /** Whoever of the other side was just heard, and in Overload whoever carries the core: the small map of a player has them too. */
  private heardOf(now: Now) { const { g } = this, m = now.at.match, core = g.mode === L.M_DUNK && m[M.thing] === 1 ? m[M.thing_by] : -1; return [...g.people.all.values()].flatMap(o => { const loud = o.seat === core ? 1 : clamp(1 - (g.time - o.loud) / 1.6); return o.seen?.alive && o.seen.team !== g.front && loud > 0 ? [{ x: o.at.x, y: o.at.y, z: o.at.z, loud }] : [] }) }

  /** What the players of a coach have just marked for each other. */
  private pings(d: Ink, dt: number) {
    const { g } = this, { camera } = g.view, eyes = { camera, scope: g.eyes.scoped, ads: 0, target: '' }
    for (const [seat, p] of g.pings) { const age = g.time - p.atTime; if (age >= 6) g.pings.delete(seat); else this.marks.ping(d, { seat, at: p.at, name: g.name(seat), danger: p.danger || !!CALLS[p.call]?.foe, far: Math.round(p.at.distanceTo(camera.position)), age, life: 6, call: p.call, text: words(p.call, g.mode) }, eyes, dt) }
  }

  frame(d: Ink, plan: THREE.Texture | null, dt: number, now: Now) {
    const { g, stats } = this, { rules, front, coach } = g, cam = g.view.camera, players: Player[] = [], up: [number, number] = [0, 0]; for (const s of now.at.seen) if (s.alive) up[s.team ^ front]++
    // Of the other side a coach has no records, so none of them gets into the list.
    for (const [i, w] of inOrder(g.who, front).entries()) {
      const s = now.at.seen.find(x => x.seat === w.seat), u = now.at.everyone?.[w.seat], o = g.people.get(w.seat); if (!s || !u) continue
      if (o) o.man.headTop(head); else head.set(s.x, s.y + s.h, s.z); head.y += 0.16; const far = head.distanceTo(cam.position); head.project(cam)
      const slot = u[P.slot], gun = rules.arsenal.of(s.gun, s.kit, u[P.perks])
      players.push({ seat: w.seat, key: i + 1, name: w.name, team: w.team ^ front, patch: patchPiece(w.look.patch), up: s.alive, hp: s.alive ? s.hp : 0, spawn: s.spawn < 12.7 ? s.spawn : 0, gun: s.gun, second: slot ? u[P.main] : u[P.second], ammo: u[slot ? P.ammo_b : P.ammo_a], mag: gun[L.Gun.mag], reload: s.reload,
        lethal: pocket(LETHAL[u[P.lethal]], u[P.nades], u[P.nades_of]), tac: pocket(TACTICAL[u[P.tac]], u[P.tacs], u[P.tacs_of]), perks: u[P.perks], carry: s.carry, work: s.work, stunned: s.stunned, kills: s.kills, deaths: s.deaths, assists: s.assists, score: s.score, damage: u[P.damage], objA: s.objA, objB: s.objB, streak: stats.streak(w.seat, now.tick),
        x: o?.at.x ?? s.x, y: o?.at.y ?? s.y, z: o?.at.z ?? s.z, yaw: o?.yaw ?? s.yaw, px: (head.x * 0.5 + 0.5) * d.W, py: (0.5 - head.y * 0.5) * d.H, far, seen: head.z < 1 && Math.abs(head.x) < 1.05 && Math.abs(head.y) < 1.1 })
    }
    const s: Shown = { ...now, at: { ...now.at, match: faced(now.at.match, front) }, front, players, of: seat => players.find(p => p.seat === seat), map: g.map, mode: g.mode, limit: now.at.match[M.limit], round: now.at.match[M.round] + 1, series: g.series && { ...g.series, wins: [g.series.wins[front], g.series.wins[1 - front]] }, sides: [g.teams[front].name, g.teams[1 - front].name], camera: cam, tags: this.tags, help: this.help, coach, heard: coach ? this.heardOf(now) : [], up, who: seat => { const w = g.who.find(w => w.seat === seat); return w && { name: w.name, team: w.team ^ front } } }, fallen = stats.kills.filter(k => (!coach || g.side(k.to) === front) && k.tick <= now.tick && now.tick - k.tick < 300)
    if (now.kind === 'above') { const w = this.chart.large(d, s, fallen); now.notes?.frame(d, now.since, (x, z) => w.x(x, now.floor, z), (x, z) => w.y(x, now.floor, z)) } else this.names.frame(d, s, dt); if (coach) this.pings(d, dt)
    if (this.on) {
      // Whoever draws on the map has all of it: the notes would lie over half of the cards.
      this.bar.frame(d, s, dt); if (!now.notes?.drawing) this.cards.frame(d, s, dt); if (plan && now.kind !== 'above') this.chart.small(d, s, plan, fallen); this.third.frame(d, s, dt); this.ticker.frame(d, dt, 0, 1)
      // One against many is what everybody watches.
      if (g.mode === L.M_FUSE && now.at.match[M.phase] === 1) for (const t of [0, 1]) { const last = up[t] === 1 && up[1 - t] > 1 ? players.find(p => p.team === t && p.up) : undefined; if (last && this.lone !== last.seat) { this.lone = last.seat; this.calls.say('clutch', `1v${up[1 - t]}`, last.name, t, 4) } }
    }
    this.calls.frame(d, s, dt)
  }
}

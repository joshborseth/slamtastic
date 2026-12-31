/** Tells the HUD what to show: scores, marks on the world, the map, ammo and prompts. */
import * as L from '../../shared/layout.ts'
import { callAt, inSpot } from '../../shared/map.ts'
import { inRounds, stakeOf } from '../../shared/modes.ts'
import type { Snapshot } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import type { Dot, Fall, Frame, Marker, Mate, Ping, Place, Pouch, Prompt, Tag, Tone, Zone } from '../hud/types.ts'
import type { Icon } from '../hud/icons.ts'
import { CALL, CALLS, words } from '../hud/wheel.ts'
import { clamp, floats, V } from './util.ts'

const P = L.Player, M = L.Match, G = L.Gun, c = new V(), none = new V()
/** From how many seconds before a hill moves the next one is shown in the world. */
const NEXT = 15
/** Overload: how long a run may go on when the clock is out, as in the rules. */
const LAST_RUN = 10
/** The signs of what is thrown, by the numbers of the rules. */
const LETHAL: (Icon | undefined)[] = [undefined, 'frag', 'semtex'], TACTICAL: (Icon | undefined)[] = [undefined, 'stun', 'smoke', 'stim']
const pouch = (icon: Icon | undefined, n: number, of: number): Pouch | null => (icon && of ? { icon, n, of } : null)
/** Things that are filled in anew each frame, so nothing has to be thrown away. */
class Pool<T extends object> {
  readonly list: T[] = []; private all: T[] = []
  constructor(private make: () => T) {}
  clear() { this.list.length = 0 }
  add(x: Partial<T>) { const n = this.list.length, o = (this.all[n] ??= this.make()); Object.assign(o, x); this.list.push(o); return o }
}
export class Screen {
  private tags = new Pool<Tag>(() => ({ seat: 0, at: new V(), name: '', hp: 0, far: 0, work: false })); private dots = new Pool<Dot>(() => ({ x: 0, z: 0, yaw: 0, ours: false, loud: 0, dead: false, carry: false, up: 0, shot: 9, hurt: 9, fell: 9 })); private pings = new Pool<Ping>(() => ({ seat: 0, at: new V(), name: '', danger: false, far: 0, age: 0, life: 6, call: 0, text: '' })); private falls = new Pool<Fall>(() => ({ x: 0, z: 0, age: 0 })); private frags = new Pool<Frame['frags'][number]>(() => ({ yaw: 0, far: 0 })); private crews = [0, 1].map(() => new Pool<Mate>(() => ({ seat: 0, up: false, hp: 0, me: false, carry: false })))
  private zones; private goals; private sites; private posts
  /** For each seat, life, last hit and last death, so radar flashes and three-second death pulses never miss a step. */
  private lives = new Map<number, { hp: number; hurt: number; alive: boolean; diedAt: number; dx: number; dz: number }>()
  private count = 0; private shotAge = 9; private hurtAge = 9; private aliveAge = 0; private hp = 100; private targetAt = new V()
  constructor(private g: Game) { const of = (kind: number) => g.map.spots.filter(s => s.kind === kind).map(s => ({ ...s, over: new V(s.at[0], s.at[1] + 2.2, s.at[2]), mid: new V(...s.at) })); this.zones = of(2); this.sites = of(3); this.goals = of(4); this.posts = of(9)
    const put = (list: typeof this.zones, label: (i: number) => string, name: (i: number) => string): Place[] => list.map((s, i) => ({ x: s.at[0], z: s.at[2], w: s.size[0], d: s.size[2], label: label(i), name: name(i), tone: 'open', on: 0 }))
    if (g.mode === L.M_RANGE && g.map.id !== 'range') {
      const { map } = g, near = (s: { at: readonly number[] }) => this.sites.some(o => Math.hypot(o.at[0] - s.at[0], o.at[2] - s.at[2]) < 6), of = (list: typeof this.zones, letters: string, names: readonly string[], tone: Tone) => list.map((s, i) => ({ s, letter: letters[i], name: names[i] ?? '', tone }))
      this.walk = [...of(this.zones, '123456789', map.zones, 'open'), ...of(this.sites, 'AB', map.sites, 'theirs'), ...of(this.posts, 'AB', map.points ?? [], 'ours').filter(w => !near(w.s))]
    }
    this.places = g.mode === L.M_ZONE ? put(this.zones, i => `${i + 1}`, i => g.map.zones[i]) : g.mode === L.M_FUSE ? put(this.sites, i => 'AB'[i], i => g.map.sites[i]) : g.mode === L.M_CTRL ? put(this.posts, i => 'AB'[i], i => g.map.points?.[i] ?? '') : g.mode === L.M_DUNK ? put(this.goals, () => '', () => 'Goal') : this.walk.map(({ s, letter, name }) => ({ x: s.at[0], z: s.at[2], w: s.size[0], d: s.size[2], label: letter, name, tone: 'open', on: 0 })) }
  /** Alone on a map: every place there is a match about, its hills, its sites, and its posts where they lie elsewhere. */
  private walk: { s: Screen['zones'][number]; letter: string; name: string; tone: Tone }[] = []
  private places: Place[]; private clouds = new Pool<Frame['clouds'][number]>(() => ({ x: 0, z: 0, left: 0 }))
  private show(i: number, on: Place['on'], tone: Tone) { const p = this.places[i]; if (p) { p.on = on; p.tone = tone } }
  /** Who is up on one side, ourselves first, then by seat. */
  private crew(i: 0 | 1, team: number, carrier: number): Mate[] {
    const g = this.g, pool = this.crews[i]; pool.clear(); if (g.mode === L.M_RANGE) return pool.list
    for (const w of g.who) {
      if (w.team !== team) continue
      const me = w.seat === g.me; let s; for (const x of g.last!.seen) if (x.seat === w.seat) s = x
      const m = pool.add({ seat: w.seat, up: me ? g.self.alive : !!s?.alive, hp: me ? g.self.f[P.hp] : (s?.hp ?? 0), me, carry: w.seat === carrier && (i === 0 || g.mode === L.M_DUNK) })
      // It takes its place among those before it.
      const l = pool.list; for (let k = l.length - 1; k > 0 && (m.me || (!l[k - 1].me && l[k - 1].seat > m.seat)); k--) { l[k] = l[k - 1]; l[k - 1] = m }
    }
    return pool.list
  }

  /** Behind the loading screen: two pictures for a display that shows nothing and tells nobody, so that the first one of the match is not the first one there is. This one knows nothing of it. */
  rehearse() {
    const { g } = this, deaf = { frame() {}, did() {}, play() {}, say() {}, score() {}, last() {}, nearly() {} }, twin = new Screen(Object.assign(Object.create(g) as Game, { hud: { ...deaf, hints: deaf }, sound: deaf, calls: Object.assign(Object.create(g.calls) as object, deaf) }))
    twin.frame(0.01); twin.frame(0.01); return twin
  }
  frame(dt: number) {
    const g = this.g, self = g.self, o = g.rules.own, f = o.f, u = o.u, m = g.last!.match, mf = floats(m), mode = g.mode, hud = g.hud, team = g.team, gun = self.stats, ads = f[P.ads], score = [m[M.score_a], m[M.score_b]], us = score[team], them = score[1 - team], clock = mf[M.clock], phase = m[M.phase], limit = m[M.limit], eye = g.view.camera.position
    // Whoever is down sees the map of the friend they look through.
    const eyes = self.alive ? null : g.people.get(g.eyes.dead?.eyes ?? -1), here = eyes ? { x: eyes.at.x, y: eyes.at.y, z: eyes.at.z, yaw: eyes.yaw } : { x: f[P.x], y: f[P.y], z: f[P.z], yaw: g.input.yaw }
    const marks: Marker[] = [], tags = this.tags, dots = this.dots, pings = this.pings, falls = this.falls, range = mode === L.M_RANGE, planted = mode === L.M_FUSE && m[M.thing] === 3, rests = mode === L.M_FUSE && phase === 2, carrier = m[M.thing] === 1 ? m[M.thing_by] : -1
    const mark = (id: string, at: V, icon: Icon, tone: Tone, label: string, more: Partial<Marker> = {}) => marks.push({ id, at, icon, tone, label, far: Math.round(at.distanceTo(eye)), ...more })
    tags.clear(); dots.clear(); pings.clear(); falls.clear(); for (const p of this.places) { p.on = 0; p.tone = 'open' }
    if (phase === 0) for (const life of this.lives.values()) life.diedAt = -9
    let status: Frame['status'] = null, hill: Frame['hill'] = null, field: Frame['field'] = null
    if (g.warm) status = { icon: 'zone', text: 'Waiting for the other team', time: '', tone: 'open', part: 0 }
    if (mode === L.M_ZONE) {
      const i = m[M.zone], s = this.zones[i], t = m[M.zone_team], tone: Tone = t === 3 ? 'open' : t === 2 ? 'fight' : t === team ? 'ours' : 'theirs', left = Math.max(0, mf[M.zone_t]), sign: Icon = t === 2 ? 'fight' : t === team ? 'defend' : t === 3 ? 'zone' : 'attack'
      const inside = self.alive && inSpot(s, f[P.x], f[P.y], f[P.z])
      const soon = !g.warm && left <= NEXT && this.zones.length > 1
      const n = this.zones.length, next = (i + 1) % n
      mark('zone', s.over, sign, tone, t === 2 ? 'Contested' : g.map.zones[i], { part: left / L.HILL, here: inside, area: true }); this.show(i, 2, tone); if (n > 1) this.show(next, 1, 'open')
      // Before it moves, where to.
      if (soon) mark('next', this.zones[next].over, 'zone', 'open', `Next in ${Math.ceil(left)}`, { part: left / L.HILL, letter: `${next + 1}`, area: true })
      if (!g.warm) { status = { icon: sign, text: g.map.zones[i], time: `${Math.ceil(left)}`, tone, part: left / L.HILL, inside }; hill = { at: i + 1, name: g.map.zones[i], next: next + 1, then: g.map.zones[next], left, many: n } }
    }
    if (mode === L.M_DUNK) {
      const ours = g.side(carrier) === team, held = carrier >= 0, lock = m[M.thing] === 0 && mf[M.thing_t] < 0 ? -mf[M.thing_t] : 0
      for (const [i, s] of this.goals.entries()) { const tone: Tone = s.team === team ? 'ours' : 'theirs'; mark(s.team ? 'goal1' : 'goal0', s.over, s.team === team ? 'defend' : 'goal', tone, s.team === team ? 'Our goal' : 'Their goal', { area: true }); this.show(i, 2, tone) }
      if (carrier !== g.me) mark('core', (ours && this.head(carrier)) || g.things.ball.position.clone().add(new V(0, held ? 1.1 : 0.7, 0)), 'core', lock > 0 ? 'open' : held ? (ours ? 'ours' : 'theirs') : 'fight', lock > 0 ? `Core ${Math.ceil(lock)}` : held ? (ours ? 'Escort' : 'Stop') : 'Core', lock > 0 ? { part: 1 - clamp(lock / 4) } : { borne: held && ours })
      if (!g.warm) field = { k: this.along(mf[M.thing_x], mf[M.thing_z], team), tone: ours ? 'ours' : 'theirs', held, ...(m[M.overtime] && { far: [mf[team ? M.cap_b : M.cap_a], mf[team ? M.cap_a : M.cap_b]].map(k => 0.5 + k / 2) as [number, number] }) }
      if (!g.warm) status = { icon: 'core', text: lock > 0 ? 'Core locked' : held ? (carrier === g.me ? 'You have the core' : `${g.name(carrier)} has the core`) : 'Core is loose', time: lock > 0 ? `${Math.ceil(lock)}` : '', tone: lock > 0 ? 'open' : held ? (ours ? 'ours' : 'theirs') : 'fight', part: lock > 0 ? 1 - clamp(lock / 4) : 0 }
    }
    if (mode === L.M_TEAM && !g.warm) {
      const by = Math.abs(us - them), top = Math.max(us, them), go = limit - top
      status = { icon: 'skull', text: m[M.overtime] ? 'Next kill wins' : !top ? `First to ${limit}` : us === them ? 'Tied' : `${us > them ? 'Winning' : 'Losing'} by ${by}`, time: top && go > 1 && go <= 10 && !m[M.overtime] ? `${go} to go` : '', tone: m[M.overtime] ? 'fight' : us > them ? 'ours' : us < them ? 'theirs' : 'open', part: 0 }
    }
    const zones: Zone[] = [], lives: Frame['lives'] = mode === L.M_CTRL ? [m[team ? M.lives_b : M.lives_a], m[team ? M.lives_a : M.lives_b]] : null
    if (mode === L.M_CTRL) {
      const attacks = m[M.attack] === team, taker: Tone = attacks ? 'ours' : 'theirs'; let mine = -1
      for (const [k, s] of this.posts.entries()) {
        const done = mf[k ? M.cap_b : M.cap_a], at = m[k ? M.at_b : M.at_a], here = self.alive && inSpot(s, f[P.x], f[P.y], f[P.z]), tone: Tone = done >= 1 ? taker : at === 2 ? 'fight' : at === m[M.attack] ? taker : 'open', letter = 'AB'[k]
        zones.push({ letter, done, tone, here }); this.show(k, done >= 1 ? 0 : 2, tone); if (done >= 1) continue
        if (here) mine = k
        mark(k ? 'post1' : 'post0', s.over, attacks ? 'attack' : 'defend', tone === 'open' ? (attacks ? 'theirs' : 'ours') : tone, at === 2 ? 'Contested' : at === m[M.attack] ? (attacks ? 'Capturing' : 'Losing') : attacks ? 'Take' : 'Defend', { letter, part: done, pieces: L.PARTS, here, area: true })
      }
      const z = zones[mine]
      status = { icon: attacks ? 'attack' : 'defend', text: z ? (z.tone === 'fight' ? `Contested at ${z.letter}` : attacks ? `Capturing ${z.letter}` : `Holding ${z.letter}`) : zones.some(x => x.done >= 1) ? `${attacks ? 'Take' : 'Defend'} ${zones.find(x => x.done < 1)?.letter ?? ''}` : attacks ? 'Take A and B' : 'Defend A and B', time: '', tone: z?.tone === 'fight' ? 'fight' : attacks ? 'theirs' : 'ours', part: 0, inside: !!z }
    }
    const attack = m[M.attack] === team, train = g.trainer, gate = train?.mark(); if (gate) mark('gate', gate.at, 'zone', 'fight', gate.label)
    for (const [i, w] of this.walk.entries()) { mark(`walk${i}`, w.s.over, w.tone === 'open' ? 'zone' : w.tone === 'theirs' ? 'attack' : 'defend', w.tone, w.name, { letter: w.letter, area: true }); this.show(i, 2, w.tone) }
    // Between two rounds there is nothing to plant and no bomb to run from.
    if (mode === L.M_FUSE && !rests) {
      const p = new V(mf[M.thing_x], mf[M.thing_y] + 0.6, mf[M.thing_z]), worker = m[M.worker] < 8 && g.side(m[M.worker]) === team ? m[M.worker] : -1
      if (!planted) this.sites.forEach((s, i) => { mark(i ? 'site1' : 'site0', s.over, attack ? 'attack' : 'defend', attack ? 'theirs' : 'ours', attack ? 'Plant' : 'Defend', { letter: 'AB'[i], area: true }); this.show(i, 2, attack ? 'theirs' : 'ours') }); else this.show(m[M.site], 1, 'fight')
      if (planted) mark('bomb', p, 'bomb', 'fight', attack ? 'Defend' : 'Defuse', { part: mf[M.thing_t] / L.BOMB }); else if (attack && carrier !== g.me) mark('bomb', this.head(carrier) ?? p, 'bomb', 'ours', carrier >= 0 ? 'Escort' : 'Bomb', { borne: carrier >= 0 })
      const workText = worker >= 0 ? (worker === g.me ? (attack ? 'Planting' : 'Defusing') : `${g.name(worker)} ${attack ? 'planting' : 'defusing'}`) : ''
      status = { icon: planted ? 'bomb' : attack ? 'attack' : 'defend', text: workText || (planted ? `Bomb at ${'AB'[m[M.site]]}` : carrier === g.me ? 'You have the bomb' : attack ? 'Plant at A or B' : 'Defend A and B'), time: '', tone: worker >= 0 ? 'ours' : planted ? 'fight' : attack ? 'theirs' : 'ours', part: planted ? mf[M.thing_t] / L.BOMB : 0 }
    }
    // Both sides, our own first.
    const ours = this.crew(0, team, carrier), theirs = this.crew(1, 1 - team, carrier), up = (l: Mate[]) => { let n = 0; for (const x of l) if (x.up) n++; return n }
    if (mode === L.M_FUSE && phase === 1 && self.alive && ours.length > 1 && up(ours) === 1) g.calls.last(up(theirs))
    if (mode === L.M_FUSE && phase === 1 && theirs.length > 1 && up(theirs) === 1 && up(ours) > 1) g.calls.nearly()

    // Names over friends, and of whoever is under the sights.
    let target = '', near = 99
    for (const t of train?.targets.list ?? []) if (t.root.visible) dots.add({ x: t.at.x, z: t.at.z, yaw: 0, ours: false, loud: t.up ? 1 : 0, dead: !t.up, carry: false, up: t.at.y - f[P.y], shot: 9, hurt: 9, fell: 9 })
    for (const x of g.people.rest) {
      const s = x.seen
      if (!s || x.gone && !s.alive && s.dummy) continue
      const at = x.at, friend = s.team === team, top = at.y + s.h + 0.3
      if (friend && s.alive) tags.add({ seat: s.seat, name: g.name(s.seat), hp: s.hp, far: c.set(at.x, top, at.z).distanceTo(eye), work: s.work }).at.copy(c)
      else if (s.alive && self.alive) { c.set(at.x, top, at.z).sub(eye); const l = c.length(); c.y -= 0.8; if (l < near && l < 70 && c.normalize().dot(g.eyes.way) > Math.cos(0.035 + 0.5 / l) && g.cast(eye, c, l, none) > l - 1 && !g.veiled(at.x, at.y + s.h * 0.7, at.z)) { near = l; target = train ? '' : g.name(s.seat); this.targetAt.set(at.x, top, at.z) } }
      let life = this.lives.get(s.seat); if (!life) this.lives.set(s.seat, (life = { hp: s.hp, hurt: -9, alive: s.alive, diedAt: -9, dx: at.x, dz: at.z }))
      if (s.alive && life.alive && s.hp < life.hp - 0.5) life.hurt = g.time
      if (friend && life.alive && !s.alive) { life.diedAt = g.time; life.dx = at.x; life.dz = at.z }
      life.hp = s.hp; life.alive = s.alive
      if (friend && s.alive && g.time - life.diedAt < 3) falls.add({ x: life.dx, z: life.dz, age: g.time - life.diedAt })
      const fell = !s.alive ? Math.min(x.down, g.time - life.diedAt) : 9
      dots.add({ x: at.x, z: at.z, yaw: x.yaw, ours: friend, loud: friend ? 1 : clamp(1 - (g.time - x.loud) / 1.6), dead: !s.alive, carry: s.alive && s.seat === carrier && (friend || mode === L.M_DUNK), up: at.y - f[P.y], shot: x.shot, hurt: Math.min(g.time - life.hurt, g.time - x.hitAt), fell })
    }
    for (const [seat, p] of g.pings) {
      const age = g.time - p.atTime
      if (age >= 6 || age < 0) { g.pings.delete(seat); continue }
      // Some calls are about a place or about whoever made them, wherever they looked.
      const spot = p.call === CALL.next && mode === L.M_ZONE ? this.zones[(m[M.zone] + 1) % this.zones.length]?.over : CALLS[p.call]?.me && seat !== g.me ? this.head(seat) : null; if (CALLS[p.call]?.me && seat === g.me) continue
      const at = spot ?? p.at; pings.add({ seat, name: g.name(seat), danger: p.danger || !!CALLS[p.call]?.foe, far: Math.round(at.distanceTo(eye)), age, life: 6, call: p.call, text: words(p.call, mode) }).at.copy(at)
    }
    this.frags.clear(); this.clouds.clear(); for (const n of g.last!.nades) if (n.kind === L.T_CLOUD) this.clouds.add({ x: n.x, z: n.z, left: n.left }); else if (self.alive) this.frag(n)
    // What is taught waits until nothing goes on.
    const hp = f[P.hp], reload = f[P.reload_t] > 0 ? clamp(1 - self.remains(P.reload_t) / gun[G.reload]) : -1
    this.shotAge = Math.min(self.shot, g.time); this.hurtAge = hp < this.hp - 0.5 ? 0 : this.hurtAge + dt; this.hp = hp; this.aliveAge = self.alive ? this.aliveAge + dt : 0
    const calm = self.alive && this.aliveAge > 3 && (range || phase !== 0) && this.shotAge > 5 && this.hurtAge > 6 && hp > 99 && ads < 0.05 && reload < 0 && !target && !u[P.carry] && f[P.work] <= 0 && !dots.list.some(p => !p.ours && !p.dead && p.loud > 0.2)
    if (g.input.scores) hud.hints.did('scores'); if (f[P.mantle_t] > 0) hud.hints.did('mantle')
    // In overtime of Team Deathmatch the line below the clock says it already.
    const stake = g.warm || (mode === L.M_TEAM && m[M.overtime]) ? '' : stakeOf(mode, us, them, limit, !!m[M.overtime])
    // The clock is out, but whoever is not ahead may finish the run they are on.
    const last = mode === L.M_DUNK && !g.warm && phase === 1 && clock <= 0 && mf[M.phase_t] > 0
    hud.frame({
      side: team, sides: [g.teams[0].name, g.teams[1].name], on: g.input.playing, calm, camera: g.view.camera, aim: g.eyes.aim, marks, pings: pings.list, tags: tags.list, dots: dots.list, falls: falls.list, frags: this.frags.list, me: here, target, targetAt: target ? this.targetAt : null, us, them, limit: g.warm ? 0 : limit, clock: range ? -1 : planted ? mf[M.thing_t] : last ? Math.max(0, LAST_RUN - mf[M.phase_t]) : clock, urgent: (planted && !rests) || (clock < 30 && !range && phase === 1), bomb: (planted && !rests) || last, stake, status, ours, theirs, hill, field, round: inRounds(mode) ? m[M.round] + 1 : 0, attack: m[M.attack] === team, alone: mode === L.M_FUSE && self.alive && phase === 1 && up(ours) === 1 && ours.length > 1 ? up(theirs) : 0, series: this.series(team),
      alive: self.alive, spawn: self.alive || mode === L.M_FUSE || (lives && !lives[0]) ? 0 : Math.max(0, f[P.spawn_t]), count: range ? (train?.count ?? 0) : phase === 0 ? mf[M.phase_t] : 0, hp, streak: range ? 0 : u[P.run], ammo: self.ammo, mag: gun[G.mag], reload, gun: self.gun, spare: u[P.slot] ? u[P.main] : u[P.second],
      lethal: pouch(LETHAL[u[P.lethal]], u[P.nades], u[P.nades_of]), tac: pouch(TACTICAL[u[P.tac]], u[P.tacs], u[P.tacs_of]), perks: u[P.perks], back: u[P.perks] & L.PK_RESTOCK ? clamp(f[P.back_t] / L.RESTOCK) : 0, cook: f[P.cook] > 0 && u[P.lethal] === L.FRAG ? clamp(self.at(P.cook) / L.FUSE) : -1,
      zones, lives, carry: mode === L.M_DUNK && !!u[P.carry], bag: mode === L.M_FUSE && carrier === g.me, prompt: this.prompt(planted, attack, phase),
      spread: g.rules.cone() / Math.tan((g.view.camera.fov * Math.PI) / 360), ads, scope: g.eyes.scoped, over: g.over, sprint: f[P.sprint], board: g.input.scores ? g.table() : null, pad: g.input.using === 'pad', places: this.places, home: inRounds(mode) || range ? null : g.calls.home, clouds: this.clouds.list, place: range && !this.walk.length ? '' : (callAt(g.map.calls, here.x, here.y, here.z)?.name ?? ''), chart: g.input.map, wheel: g.input.wheel,
    }, dt, train?.readout() ?? null)
    g.calls.score(us, them, limit, clock, m)
    if (phase === 0 && !range) { const t = Math.ceil(mf[M.phase_t]); if (t !== this.count && t <= 3 && t > 0) g.sound.play('count'); if (t !== this.count && t === 3) g.sound.say('ready', 0); this.count = t }
  }
  /** How far a place is on the way from our goal, 0, to theirs, 1. */
  private along(x: number, z: number, team: number) { const [a, b] = [team, 1 - team].map(t => this.goals.find(s => s.team === t)!.at), dx = b[0] - a[0], dz = b[2] - a[2]; return ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz) }
  private series(team: number): Frame['series'] { const s = this.g.series; return s && s.plan.length > 1 ? { us: s.wins[team], them: s.wins[1 - team], need: Math.ceil(s.plan.length / 2), map: s.at + 1, plan: s.plan.map((p, i) => ({ map: p.map, mode: p.mode, won: s.won[i] === team ? 'ours' : s.won[i] === 1 - team ? 'theirs' : '' })) } : null }
  /** Where somebody's name stands. */
  private head(seat: number) { const o = this.g.people.get(seat); return o?.seen?.alive ? new V(o.at.x, o.at.y + o.seen.h + 0.3, o.at.z) : null }
  /** A grenade that can reach us: one of theirs, one of a friend's where that hurts too, or our own once it is no longer on its way. One behind a wall is told only while it still flies. */
  private frag(n: Snapshot['nades'][number]) {
    const g = this.g, f = g.rules.own.f, by = g.calls.thrown.get(n.k), fast = Math.hypot(n.vx, n.vy, n.vz); if (by === undefined || (by === g.me ? fast > 8 : g.side(by) === g.team && !g.last!.match[M.ff])) return
    c.set(f[P.x] - n.x, f[P.y] + 1 - n.y, f[P.z] - n.z); const far = c.length(); if (far > 7.5) return
    const at = new V(n.x, n.y + 0.1, n.z); if (far > 0.5 && fast < 3 && g.cast(at, c.normalize(), far, none) < far - 0.4) return
    this.frags.add({ yaw: Math.atan2(-(n.x - f[P.x]), -(n.z - f[P.z])), far })
  }
  /** What can be done right here. */
  private prompt(planted: boolean, attack: boolean, phase: number): Prompt | null {
    const g = this.g, f = g.rules.own.f, m = g.last!.match, mf = floats(m); g.input.near = false
    if (!g.alive || g.over) return null
    const do_ = (text: string, hold: number): Prompt => { g.input.near = true; return { action: 'use', text, hold } }
    if (g.mode === L.M_FUSE && phase === 1) {
      const inside = this.sites.some(s => inSpot(s, f[P.x], f[P.y], f[P.z]))
      if (m[M.thing] === 1 && m[M.thing_by] === g.me && inside) return do_(f[P.work] > 0 ? 'Planting' : 'Plant the bomb', f[P.work])
      if (planted && !attack && Math.hypot(f[P.x] - mf[M.thing_x], f[P.z] - mf[M.thing_z]) < 1.6) return do_(f[P.work] > 0 ? 'Defusing' : 'Defuse the bomb', f[P.work])
    }
    const near = g.trainer?.prompt(); if (near) return near
    return null
  }
}

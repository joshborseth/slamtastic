/** The head of a side of bots: what one of them sees or hears the others soon know, and everybody has a job. A few times a second it goes over the plan for the mode.
 *  The single player (brain.ts) sees to how the job gets done. */
import { quiet } from '../../shared/kits.ts'
import * as L from '../../shared/layout.ts'
import type { V3 } from '../../shared/map.ts'
import { inRounds } from '../../shared/modes.ts'
import type { Seen, Snapshot } from '../../shared/net.ts'
import type { Ground, Spot } from './ground.ts'
import type { Sights } from './sights.ts'

const M = L.Match, FULL = 7
type P3 = readonly [number, number, number]
/** What the side knows of one of the others: where they were, in which step, from which step on everybody has heard of it, and whether somebody has them in sight. */
export type Foe = { seat: number; at: V3; vx: number; vz: number; tick: number; told: number; seen: boolean; stand: number }
/** `run` gets there, `push` goes in with the gun up, `hold` stays there and looks out over `watch`, `wait` stays out of sight until the others are there. With `hurry` fights can wait.
 *  `smoke` is where a cloud would help, `clear` where somebody has to be got out of, `fear` the places somebody may sit at whom nobody has seen yet. */
export type Order = { goal: V3; how: 'run' | 'push' | 'hold' | 'wait'; use: boolean; hurry: boolean; watch: readonly number[]; smoke: V3 | null; clear: V3 | null; fear: readonly number[] }
type Post = { key: string; stand: number; till: number }
type Wish = { /** Stands the others come by, and those of the thing itself. */ watch?: readonly number[]; see?: readonly number[]; near?: P3; far?: number; /** How much cover counts. */ hide?: number; alone?: number; /** Where not to be seen from. */ fear?: readonly number[] }

const flat = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[2] - b[2])
/** Whether a point is in a hill or a site as the rules see it, `by` metres in from the edge. */
const within = (q: Spot, [x, y, z]: P3, by = 0) => Math.abs(x - q.at[0]) < q.size[0] - by && Math.abs(z - q.at[2]) < q.size[2] - by && y > q.at[1] - 0.6 && y < q.at[1] + q.size[1]
/** Every so many of a long list. */
const some = (l: readonly number[], n: number) => (l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.floor((i * l.length) / n)]))

export class Squad {
  readonly foes = new Map<number, Foe>(); readonly orders: (Order | null)[] = Array(8).fill(null)
  /** The seats that do what they are told, or null for the whole side. People play beside bots: what they see the side knows, and they count as many as anybody, but nobody gives them a job. */
  bots: readonly number[] | null = null
  /** Everybody of the side who is up, people too, and the place of each seat in its side, 0 to 3. */
  private side: Seen[] = []; private readonly place = new Int32Array(8)
  private tick = -1; private next = 0; private team = 0; private mode = 0; private warm = false
  private posts: (Post | null)[] = Array(8).fill(null); private lanes: ({ key: string; via: number; cut: number } | null)[] = Array(8).fill(null)
  /** When the side goes in together, and since when it has been waiting to. */
  private going = -1; private waiting = -1; private pushed = ''; /** Whether this round goes to the site it was not meant for. */ private other = false; private round = -1; private alarm = [-1, -1]
  /** Somebody of ours has just gone down, and this is who did it. */
  private trade: { foe: number; at: V3; till: number; by: number } | null = null
  constructor(readonly g: Ground, readonly sights: Sights, readonly skill = 0.6) { this.looked = new Int32Array(g.stands.length).fill(-9999) }

  /** What went on in a step, told by any of them. */
  hear(s: Snapshot, team: number, mode: number, warm: boolean) {
    if (s.tick <= this.tick && s.tick > this.tick - 60) return
    if (s.tick < this.tick) { this.foes.clear(); this.next = 0; this.posts.fill(null); this.lanes.fill(null); this.trade = null; this.round = -1; this.looked.fill(-9999) }
    this.tick = s.tick; this.team = team; this.mode = mode; this.warm = warm; this.sights.step(s)
    const { g, foes } = this, now = s.tick, ours = s.seen.filter(o => o.team === team && o.alive)
    /** `off` is how many steps the news takes to the others. */
    const know = (o: Seen, seen: boolean, off: number) => {
      const had = foes.get(o.seat), fresh = !had || now - had.tick > 90
      foes.set(o.seat, { seat: o.seat, at: [o.x, o.y, o.z], vx: o.vx, vz: o.vz, tick: now, told: fresh ? now + off : had.told, seen, stand: this.sights.on[o.seat] })
    }
    if (now % 2 === 0) for (const o of s.seen) if (o.team !== team) {
      const f = foes.get(o.seat); if (!o.alive) { foes.delete(o.seat); continue }
      if (f) f.seen = false
      for (const u of ours) {
        const dx = o.x - u.x, dz = o.z - u.z, d = Math.hypot(dx, dz), ahead = (dx * -Math.sin(u.yaw) + dz * -Math.cos(u.yaw)) / Math.max(d, 0.1)
        if (d < 70 && (ahead > 0.55 || d < 2.5) && this.sights.sees(u, o)) { know(o, true, 28); break }
        // A bomb is loud under one's hands.
        if (d < 12 && o.work && (!f || now - f.tick > 40)) { know(o, false, 45); break }
        // Boots on a run carry a room far, unless somebody has seen to that.
        if (d < (o.hush ? 3 : 12) && o.ground && Math.hypot(o.vx, o.vz) > 6 && Math.abs(o.y - u.y) < 5 && (!f || now - f.tick > 40)) { know(o, false, 45); break }
      }
      if (f && now - f.tick > 60 * 8) foes.delete(o.seat)
    }
    for (const e of s.events) {
      const by = s.seen.find(o => o.seat === e.a), to = s.seen.find(o => o.seat === e.b)
      // A shot without a suppressor shows on the radar.
      if (e.kind === L.E_SHOT && by && by.team !== team && by.alive && !quiet(by.kit) && ours.some(u => flat([u.x, 0, u.z], [by.x, 0, by.z]) < 48)) { const f = foes.get(by.seat); if (!f || now - f.tick > 12) know(by, false, 20) }
      if (e.kind === L.E_HIT && by && to && by.team !== team && to.team === team && by.alive) know(by, foes.get(by.seat)?.seen ?? false, 24)
      if (e.kind === L.E_KILL && to?.team === team && by && by.team !== team && by.alive) { know(by, false, 12); this.trade = { foe: by.seat, at: [by.x, by.y, by.z], till: now + 170, by: -1 } }
      if (e.kind === L.E_SPAWN) { this.posts[e.a] = null; this.lanes[e.a] = null; foes.delete(e.a) }
    }
    if (now % 6 === 0) for (const u of ours) {
      const here = this.sights.on[u.seat], fear = this.orders[u.seat]?.fear; if (here < 0 || !fear?.length) continue
      for (const k of fear) if (g.sees(here, k)) { const p = g.at(k), dx = p[0] - u.x, dz = p[2] - u.z; if ((dx * -Math.sin(u.yaw) + dz * -Math.cos(u.yaw)) / Math.max(0.1, Math.hypot(dx, dz)) > 0.8) this.looked[k] = now }
    }
    if (now >= this.next) { this.next = now + 9; this.side = ours; let n = 0; for (const o of s.seen) if (o.team === team) this.place[o.seat] = n++; this.plan(s, this.bots ? ours.filter(u => this.bots!.includes(u.seat)) : ours) }
  }
  /** What everybody has heard by now of the others, the latest first. */
  known(age = 300) { const l: Foe[] = []; for (const f of this.foes.values()) if (this.tick >= f.told && this.tick - f.tick < age) l.push(f); return l.sort((a, b) => b.tick - a.tick) }
  private near(p: P3, r: number, age = 240) { return this.known(age).filter(f => flat(f.at, p) < r && Math.abs(f.at[1] - p[1]) < 5) }

  /** When one of ours last looked at a stand and saw that nobody was there. */
  private readonly looked: Int32Array
  /** The places on somebody's list where nobody of ours has looked lately. */
  unsure(list: readonly number[]) { return list.filter(k => this.tick - this.looked[k] > 60 * 5 || this.looked[k] > this.tick) }
  private seats = new Map<string, number[]>()
  /** Where those who look after a place like to sit: a dozen stands from which one sees it and the ways to it without being seen much. */
  private corners(at: number, end: number) {
    const key = `${at} ${end}`; let l = this.seats.get(key)
    if (!l) {
      const { g } = this, watch = some(this.approach(at, end), 24), p = g.at(at); l = []
      const all = g.around(p, 19, 2).map(k => { let n = 0; for (const o of watch) if (g.sees(k, o)) n++; return { k, v: Math.min(0.5, n / Math.max(1, watch.length)) * 3 + (g.sees(k, at) ? 1.2 : 0) - g.bare[k] * 2.4 } }).sort((a, b) => b.v - a.v)
      for (const { k } of all) if (l.length < 12 && l.every(o => g.gap(o, k) > 4)) l.push(k)
      this.seats.set(key, l)
    }
    return l
  }

  // --- Where to be ---------------------------------------------------------------------------------------------------------------------------------------------------------------

  /** Keeps to a place until its time is up or the job is another one. */
  private settle(seat: number, key: string, secs: number, pick: () => number) {
    const p = this.posts[seat]; if (p?.key === key && this.tick < p.till) return p.stand
    const stand = pick(); this.posts[seat] = { key, stand, till: this.tick + secs * 60 * (0.7 + Math.random() * 0.6) }; return stand
  }
  /** The best of many stands for somebody who wants to see without being seen, away from where the others of the side already are. */
  private best(list: readonly number[], seat: number, w: Wish) {
    const { g } = this, watch = some(w.watch ?? [], 22), see = some(w.see ?? [], 8), foes = this.known(200), others = this.posts.filter((p, i): p is Post => !!p && i !== seat), alone = w.alone ?? 3.2, loose = 0.25 + (1 - this.skill) * 1.6
    let best = list[0] ?? 0, most = -1e9
    for (const k of some(list, 64)) {
      let v = Math.random() * loose - g.bare[k] * 2.6 * (w.hide ?? 1)
      if (watch.length) { let n = 0; for (const o of watch) if (g.sees(k, o)) n++; v += Math.min(0.6, n / watch.length) * 3.2 }
      if (see.length) { let n = 0; for (const o of see) if (g.sees(k, o)) n++; v += (n / see.length) * 1.8 }
      if (w.near) v -= Math.abs(flat(g.at(k), w.near) - (w.far ?? 0)) * 0.11
      for (const o of others) { const d = g.gap(k, o.stand); if (d < alone) v -= 2.4; else if (d < alone * 2) v -= 0.4 }
      for (const f of foes) if (f.stand >= 0 && g.sees(f.stand, k)) v -= 0.7
      if (w.fear?.length) { let n = 0; for (const o of w.fear) if (g.sees(o, k)) n++; v -= Math.min(1, n / 3) * 3 }
      if (v > most) { most = v; best = k }
    }
    return best
  }
  /** Where a side begins. */
  private homes(end: number) { const { g } = this; return some(g.map.spots.filter(x => x.kind === (this.mode === L.M_FUSE ? 6 : 1) && x.team === end).map(x => g.stand(...x.at)), 4) }
  private ways = new Map<string, number[]>()
  /** Where the others come by on their way to a place, from eight to thirty metres off. `end` is the end of the map they come from. */
  private approach(to: number, end: number) {
    const key = `${to} ${end}`; let l = this.ways.get(key)
    if (!l) {
      const { g } = this, all = new Set<number>(), add = (trail: number[]) => { for (const k of trail) { const d = g.gap(k, to); if (d > 7 && d < 30) all.add(k) } }
      for (const h of this.homes(end)) { const least = g.toll(h, to); add(g.trail(h, to)); for (const via of some(this.across(1), 12)) if (g.toll(h, via) + g.toll(via, to) < least + 14) add(g.trail(via, to)) }
      l = [...all]; this.ways.set(key, l)
    }
    return l
  }
  private lines = new Map<number, number[]>()
  /** The stands on the line across the map at one of the cuts. */
  private across(cut: number) {
    let l = this.lines.get(cut)
    if (!l) { l = this.g.gates[cut].flatMap(o => { const many = Math.max(1, Math.round((o.to - o.from) / 2.2)); return Array.from({ length: many }, (_, i) => { const [x, z] = this.g.axis.at(o.cut, o.from + ((o.to - o.from) * (i + 0.5)) / many); return this.g.stand(x, o.y, z) }) }).filter(k => k >= 0); this.lines.set(cut, l) }
    return l
  }
  /** Across the map there is more than one way. Each trip takes one of those that are not much longer, away from where the others are thought to be, and `apart` from where some of ours go. */
  private through(me: Seen, goal: number, key: string, apart: readonly number[] = []): V3 {
    const { g } = this, here = this.sights.on[me.seat], to = g.at(goal), done = g.axis.along(me.x, me.z), ends = g.axis.along(to[0], to[2]); let lane = this.lanes[me.seat]
    if (lane?.key !== key) {
      const cut = [1, 0, 2].find(c => { const k = [0.3, 0.5, 0.7][c]; return (done - k) * (ends - k) < 0 && Math.abs(done - k) > 0.05 && Math.abs(ends - k) > 0.04 })
      lane = { key, via: -1, cut: 0 }
      if (cut !== undefined && here >= 0) {
        const all = this.across(cut), foes = this.known(200), cost = all.map(k => { let c = g.toll(here, k) + g.toll(k, goal); for (const f of foes) if (f.stand >= 0 && (g.sees(f.stand, k) || g.gap(f.stand, k) < 8)) c += 5; for (const a of apart) if (g.gap(a, k) < 11) c += 12; return c }), least = Math.min(...cost)
        // The longer the way around, the fewer take it.
        const share = cost.map(c => Math.exp((least - c) / 5)); let r = Math.random() * share.reduce((a, b) => a + b, 0); const i = share.findIndex(v => (r -= v) <= 0); if (least < 1e8) lane = { key, via: all[Math.max(0, i)], cut: [0.3, 0.5, 0.7][cut] }
      }
      this.lanes[me.seat] = lane
    }
    if (lane.via >= 0 && ((done - lane.cut) * (ends - lane.cut) > 0 || flat([me.x, me.y, me.z], g.at(lane.via)) < 2.2)) lane.via = -1
    return lane.via >= 0 ? g.at(lane.via) : to
  }
  /** The way somebody of ours has taken, for those who should take another. */
  private via(seat: number) { const v = this.lanes[seat]?.via ?? -1; return v < 0 ? [] : [v] }
  /** The last stand on somebody's way to a place from which those at the place do not see them. */
  private stage(me: Seen, to: number, from: readonly number[], far = 15) {
    const { g } = this, here = this.sights.on[me.seat]; if (here < 0) return to
    let at = here; for (const k of g.trail(here, to)) { if (g.toll(k, to) < far * 0.55 || (g.toll(k, to) < far * 1.6 && from.some(f => g.sees(f, k)))) break; at = k }
    return at
  }

  // --- What to do ---------------------------------------------------------------------------------------------------------------------------------------------------------------

  private give(seat: number, goal: V3 | number, how: Order['how'], more: Partial<Order> = {}) { this.orders[seat] = { goal: typeof goal === 'number' ? this.g.at(goal) : goal, how, use: false, hurry: false, watch: [], smoke: null, clear: null, fear: [], ...more } }
  private plan(s: Snapshot, ours: Seen[]) {
    const m = s.match, f = new Float32Array(m.buffer), { mode } = this
    if (!ours.length) return
    if (m[M.round] !== this.round) { this.round = m[M.round]; this.posts.fill(null); this.lanes.fill(null); this.going = this.waiting = -1; this.pushed = ''; this.other = false; this.trade = null; this.alarm = [-1, -1]; this.foes.clear(); this.looked.fill(-9999) }
    if (mode === L.M_ZONE || (this.warm && inRounds(mode))) this.hill(m, f, ours)
    else if (mode === L.M_FUSE) { if (m[M.attack] === this.team) this.attack(s, m, f, ours); else this.defend(s, m, f, ours) }
    else if (mode === L.M_CTRL) { if (m[M.attack] === this.team) this.take(m, f, ours); else this.keep(m, f, ours) }
    else if (mode === L.M_DUNK) this.core(s, m, f, ours)
    else if (mode === L.M_TEAM) this.hunt(ours)
    else for (const u of ours) this.give(u.seat, this.settle(u.seat, 'about', 6, () => Math.floor(Math.random() * this.g.stands.length)), 'run')
    this.avenge(ours, m)
  }
  /** Nobody falls for nothing: whoever is nearest goes for the one who did it while that one is still busy. */
  private avenge(ours: Seen[], m: Uint32Array) {
    const t = this.trade; if (!t) return
    const foe = this.foes.get(t.foe); if (this.tick > t.till || !foe) { this.trade = null; return }
    if (t.by < 0) { let least = this.mode === L.M_FUSE ? 11 : 17 + this.skill * 4; for (const u of ours) { const d = flat([u.x, u.y, u.z], t.at), o = this.orders[u.seat]; if (d < least && u.hp > 45 && !u.carry && !o?.use) { least = d; t.by = u.seat } } if (t.by < 0) { this.trade = null; return } }
    // Not alone against three with a bomb to look after.
    if (this.mode === L.M_FUSE && this.side.length === 1 && m[M.thing] === 3 && m[M.attack] === this.team) return
    if (ours.some(u => u.seat === t.by)) this.give(t.by, foe.at, 'push', { clear: foe.at })
  }
  /** Goes in together. Whoever is there first waits out of sight for the others, though not forever. Returns whether it is on. */
  private together(key: string, group: Seen[], to: number, from: readonly number[], patience: number, secs = 7, fear: readonly number[] = []) {
    const { g, sights } = this
    if (this.pushed === key && this.tick < this.going + secs * 60) return true
    if (this.pushed !== key) { this.pushed = key; this.going = -9999; this.waiting = -1 }
    // The place to wait may be farther off than that: whoever has come to it is ready as well.
    const ready = group.filter(u => { const here = sights.on[u.seat], p = this.posts[u.seat]; return here >= 0 && (g.toll(here, to) < 24 || p?.key === `stage ${key}` && g.toll(here, p.stand) < 2.5) }), want = Math.min(group.length, 1 + Math.round(1 + this.skill))
    if (ready.length && this.waiting < 0) this.waiting = this.tick
    if (!ready.length) this.waiting = -1
    if (ready.length >= want || (this.waiting >= 0 && this.tick - this.waiting > patience * 60)) { this.going = this.tick; this.waiting = -1; return true }
    for (const u of group) this.give(u.seat, this.through(u, this.settle(u.seat, `stage ${key}`, 6, () => this.stage(u, to, from)), key), 'wait', { watch: from, clear: g.at(to), fear })
    return false
  }
  /** Those who go for a place: the first ones in, the last ones for whoever comes to help. */
  private storm(group: Seen[], key: string, q: Spot, inside: readonly number[], end: number, within: number, open: V3 | null, fear: readonly number[] = []) {
    const { g } = this, mid = g.stand(...q.at), watch = this.approach(mid, end)
    ;[...group].sort((a, b) => g.toll(this.sights.on[a.seat], mid) - g.toll(this.sights.on[b.seat], mid)).forEach((u, i) => {
      if (i < within) { const k = this.settle(u.seat, `in ${key}`, 5, () => this.best(inside, u.seat, { watch, alone: 2.4 })), there = g.gap(this.sights.on[u.seat], k) < 9; this.give(u.seat, this.through(u, k, key), this.near(q.at, 9).length || !there ? 'push' : 'hold', { watch, clear: open, smoke: open, fear }) }
      else this.give(u.seat, this.through(u, this.settle(u.seat, `by ${key}`, 7, () => this.best(g.around(q.at, 15, Math.max(q.size[0], q.size[2])), u.seat, { watch, see: inside, near: q.at, far: 9 })), key), 'hold', { watch, clear: open, fear })
    })
  }

  private hill(m: Uint32Array, f: Float32Array, ours: Seen[]) {
    const { g, sights } = this, hills = g.map.spots.filter(x => x.kind === 2); if (!hills.length) return
    const z = m[M.zone] % hills.length, q = hills[z], after = hills[(z + 1) % hills.length], left = m[M.phase] === 1 ? f[M.zone_t] : 60, inside = g.inside(q), mid = g.stand(...q.at), end = 1 - this.team, own = m[M.zone_team], next = g.stand(...after.at)
    // One goes ahead to the next hill, another follows, and whoever would only come for the last seconds goes there right away.
    const stay: Seen[] = [], go: Seen[] = [], early = 13 + this.skill * 6, line = [...ours].sort((a, b) => g.toll(sights.on[a.seat], next) - g.toll(sights.on[b.seat], next))
    line.forEach((u, i) => { const there = g.toll(sights.on[u.seat], mid) / FULL, inIt = inside.includes(sights.on[u.seat]); if ((left < early && i === 0 && !(inIt && ours.length < 3)) || (left < early - 7 && i === 1 && !inIt) || there > left - 4 || left < 2.5) go.push(u); else stay.push(u) })
    for (const u of go) { const key = `hill ${(z + 1) % hills.length}`, w = this.approach(next, end), k = this.settle(u.seat, key, 12, () => this.best(g.inside(after), u.seat, { watch: w, alone: 2.4 })); this.give(u.seat, this.through(u, k, key), g.gap(sights.on[u.seat], k) < 6 ? 'hold' : 'run', { watch: w }) }
    if (!stay.length) return
    const foes = this.near(q.at, Math.max(q.size[0], q.size[2]) + 3), theirs = own === end || foes.length > 0, busy = this.side.some(u => !go.includes(u) && inside.includes(sights.on[u.seat])), key = `hill ${z}`, open: V3 | null = foes[0]?.at ?? (own === end ? q.at : null)
    if (own === end && !busy && !this.together(`${key} break`, stay, mid, some(inside, 6), 4, 7, this.corners(mid, this.team))) return
    // The anchor stays on our side of the hill, so that we keep coming back from there.
    const anchor = stay.length > 2 && !theirs ? stay.reduce((a, b) => (b.seat > a.seat ? b : a)) : null
    if (anchor) {
      const k = this.settle(anchor.seat, `${key} anchor`, 12, () => {
        const homes = some(g.map.spots.filter(x => x.kind === 1 && x.team === this.team).map(x => g.stand(...x.at)), 3), way = (k: number) => Math.min(...homes.map(h => g.gap(h, k))), far = way(mid), list = g.around(q.at, 20, 7).filter(k => way(k) < far)
        return this.best(list.length ? list : g.around(q.at, 14), anchor.seat, { watch: this.approach(mid, end), see: some(inside, 6) })
      })
      this.give(anchor.seat, this.through(anchor, k, key), 'hold', { watch: this.approach(mid, end) })
    }
    this.storm(stay.filter(u => u !== anchor), key, q, inside, end, theirs ? 3 : 2, open, own === end && !busy ? this.corners(mid, this.team) : [])
  }

  /** The same dice for everybody of the side: they come out of the match itself. */
  private roll(m: Uint32Array, k: number) { let h = (m[M.seed] ^ (m[M.round] * 7919 + k * 104729 + this.team * 31)) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
  private attack(s: Snapshot, m: Uint32Array, f: Float32Array, ours: Seen[]) {
    const { g, sights } = this, sites = g.map.spots.filter(x => x.kind === 3), thing: V3 = [f[M.thing_x], f[M.thing_y], f[M.thing_z]], clock = L.ROUND - f[M.clock], live = m[M.phase] === 1
    if (m[M.thing] === 3) { this.guard(ours, thing, s); return }
    // The plan of the round: all at once, by two ways, or first the map and then the site.
    const way = this.roll(m, 1), style = way < 0.25 ? 'rush' : way < 0.55 ? 'split' : 'slow', start = style === 'rush' ? 0 : style === 'split' ? 7 + this.roll(m, 2) * 8 : 13 + this.roll(m, 2) * 16, them = s.seen.filter(o => o.team !== this.team && o.alive).length
    let i = this.roll(m, 0) < 0.5 ? 0 : 1
    // Where the others stand thick is not where one goes, if there is time for the other site.
    if (!this.other && clock < 55 && style !== 'rush' && this.near(sites[i].at, 14, 400).length > this.near(sites[1 - i].at, 14, 400).length + 1) this.other = true
    if (this.other) i = 1 - i
    // Where one of the people takes the bomb, the others go along.
    const leads = m[M.thing] === 1 ? this.side.find(u => u.seat === m[M.thing_by] && !ours.includes(u)) : undefined
    if (leads) { const [a, b] = sites.map(x => g.toll(sights.on[leads.seat], g.stand(...x.at))); if (Math.abs(a - b) > 6) i = a < b ? 0 : 1 }
    const q = sites[i], mid = g.stand(...q.at), inside = g.inside(q), watch = this.approach(mid, 1), key = `site ${i}`, fear = this.corners(mid, 0)
    let carrier = ours.find(u => m[M.thing] === 1 && m[M.thing_by] === u.seat) ?? null
    if (!carrier && m[M.thing] === 2) { const to = g.stand(...thing); carrier = ours.reduce((a, b) => (g.toll(sights.on[b.seat], to) < g.toll(sights.on[a.seat], to) ? b : a)); this.give(carrier.seat, thing, 'run', { hurry: live && this.near(thing, 16).length < 2 }) }
    const rest = ours.filter(u => u !== carrier), up = this.side.length - them, go = live && (clock > start || up > 0 && them < 4 || this.side.length < 3 && clock > 20), first = style === 'split' ? rest[0] : null
    if (!go) {
      // Ground first: places with cover on this side of the site, one of them looking where the others might come around.
      rest.forEach((u, n) => { const at = g.trail(sights.on[u.seat], mid), stop = at[Math.floor(at.length * (style === 'split' && n === 0 ? 0.62 : 0.55))] ?? mid, k = this.settle(u.seat, `${key} ground`, 14, () => this.best(g.around(g.at(stop), 13), u.seat, { watch, near: g.at(stop), fear })); this.give(u.seat, this.through(u, k, key, n && first ? this.via(first.seat) : []), g.gap(sights.on[u.seat], k) < 5 ? 'hold' : 'run', { watch, fear }) })
      if (carrier && m[M.thing] === 1) { const lead = rest[rest.length - 1] ?? carrier, k = this.settle(carrier.seat, `${key} back`, 10, () => this.best(g.around([lead.x, lead.y, lead.z], 9), carrier!.seat, { watch })); this.give(carrier.seat, k, 'hold', { watch }) }
      return
    }
    const foes = this.near(q.at, 13), open: V3 | null = foes[0]?.at ?? null
    // Whoever still has to fetch the bomb does not wait outside with the others.
    const band = ours.filter(u => u !== carrier || rest.length < 2 && m[M.thing] === 1)
    if (style !== 'rush' && clock < 55 && up < 2 && band.length && !this.side.some(u => inside.includes(sights.on[u.seat])) && !this.together(`${key} in`, band, mid, some(inside, 6), up > 0 ? 2 : 5, 40, fear)) { if (carrier && m[M.thing] === 1 && rest.length > 1) { const lead = rest[0], k = this.settle(carrier.seat, `${key} back`, 6, () => this.best(g.around([lead.x, lead.y, lead.z], 9), carrier!.seat, { watch })); this.give(carrier.seat, k, 'hold', { watch, fear }) } return }
    rest.forEach((u, n) => { const k = this.settle(u.seat, `${key} clear`, 6, () => this.best(n === 0 ? inside : g.around(q.at, 12), u.seat, { watch, see: some(inside, 5), near: q.at, far: n ? 6 : 0 })); this.give(u.seat, this.through(u, k, `${key} go`, first && u !== first ? this.via(first.seat) : []), g.gap(sights.on[u.seat], k) < 4 ? 'hold' : 'push', { watch, clear: open, smoke: q.at, fear: foes.length ? [] : fear }) })
    if (!carrier || m[M.thing] !== 1) return
    // The bomb goes in behind the first of them, to the corner of the site one is least seen in.
    const deep = inside.filter(k => within(q, g.at(k), 0.75)), k = this.settle(carrier.seat, `${key} plant`, 20, () => this.best(deep.length ? deep : inside, carrier!.seat, { hide: 2, alone: 0.5 })), at = sights.on[carrier.seat], lead = this.side.some(u => u.seat !== carrier!.seat && g.toll(sights.on[u.seat], mid) < 13) || !rest.length || clock > 55 || up > 1
    const there = within(q, [carrier.x, carrier.y, carrier.z], 0.05) && (g.gap(at, k) < 1.8 || foes.length === 0 && g.gap(at, k) < 3)
    if (!lead && g.toll(at, mid) < 20 && g.toll(at, mid) > 6) this.give(carrier.seat, at, 'wait', { watch })
    else this.give(carrier.seat, this.through(carrier, k, `${key} go`, first ? this.via(first.seat) : []), 'push', { use: there && carrier.ground, hurry: there, watch, smoke: q.at, fear })
  }
  /** The bomb is down: everybody has it in sight from somewhere else, and whoever kneels at it is the one to shoot. */
  private guard(ours: Seen[], bomb: V3, s: Snapshot) {
    const { g, sights } = this, at = g.stand(...bomb), watch = this.approach(at, 1), busy = s.seen.find(o => o.team !== this.team && o.alive && o.work), left = new Float32Array(s.match.buffer)[M.thing_t]
    for (const u of ours) {
      const k = this.settle(u.seat, 'guard', 16, () => this.best(g.around(bomb, 19, 5), u.seat, { watch, see: [at], hide: this.side.length === 1 ? 1.8 : 1, alone: 6 })), sees = g.sees(sights.on[u.seat], at)
      if (busy) { this.give(u.seat, sees ? sights.on[u.seat] : bomb, 'push', { clear: bomb, watch: [at] }); continue }
      // Nobody stays to be blown up.
      this.give(u.seat, left < 2.5 && flat([u.x, 0, u.z], bomb) < 12 ? this.best(g.around(bomb, 26, 13), u.seat, { near: [u.x, u.y, u.z] }) : k, g.gap(sights.on[u.seat], k) < 2 ? 'hold' : 'run', { watch: [...some(watch, 10), at] })
    }
  }
  private defend(s: Snapshot, m: Uint32Array, f: Float32Array, ours: Seen[]) {
    const { g, sights } = this, sites = g.map.spots.filter(x => x.kind === 3), thing: V3 = [f[M.thing_x], f[M.thing_y], f[M.thing_z]], them = s.seen.filter(o => o.team !== this.team && o.alive).length
    if (m[M.thing] === 3) {
      const at = g.stand(...thing), left = f[M.thing_t], group = [...ours].sort((a, b) => g.toll(sights.on[a.seat], at) - g.toll(sights.on[b.seat], at)), key = 'retake', fear = this.corners(at, 1), known = this.near(thing, 16), clear = known[0]?.at ?? thing
      if (left < L.DEFUSE - 0.3 && them > 0 && !group.some(u => u.work)) { for (const u of group) this.give(u.seat, this.best(g.around(thing, 30, 14), u.seat, { hide: 2, near: [u.x, u.y, u.z] }), 'hold', { watch: [at] }); return }
      if (them > 0 && !group.some(u => u.work) && !this.together(key, group, at, [at], Math.min(9, Math.max(0, left - 20)), 60, fear)) return
      group.forEach((u, n) => {
        if (n === 0) { const here = flat([u.x, 0, u.z], thing) < 1.25 && Math.abs(u.y - thing[1]) < 1.1; this.give(u.seat, here ? [u.x, u.y, u.z] : this.through(u, at, key), here ? 'hold' : 'push', { use: here && (them === 0 || !known.some(f => f.seen) || left < 13), hurry: them === 0, clear, smoke: thing, fear }) }
        else this.give(u.seat, this.through(u, this.settle(u.seat, key, 6, () => this.best(g.around(thing, 13, 3), u.seat, { watch: g.around(thing, 20, 8), see: [at] })), key, this.via(group[0].seat)), 'push', { clear, watch: g.around(thing, 20, 8), fear })
      })
      return
    }
    // Two and two, three and one, or one of them in the middle.
    const set = this.roll(m, 3), sit = set < 0.45 ? [0, 0, 1, 1] : set < 0.6 ? [0, 0, 0, 1] : set < 0.75 ? [0, 1, 1, 1] : [0, 1, 2, this.roll(m, 4) < 0.5 ? 0 : 1], heat = sites.map((q, i) => { const n = this.near(q.at, 19, 420).length + (m[M.thing] === 1 && this.near(thing, 3, 120).length && flat(thing, q.at) < 22 ? 2 : 0); if (n >= 2) this.alarm[i] = this.tick; return n })
    // Whoever defends lets them come, but now and then somebody goes to meet them.
    const front = (mid: number, seat: number) => { const from = this.homes(0), way = Math.min(...from.map(h => g.toll(h, mid))), far = this.roll(m, 10 + seat) < 0.2 ? 15 : 3; return (k: number) => Math.min(...from.map(h => g.toll(h, k))) > way - far }
    const hot = heat[0] >= 2 && heat[0] > heat[1] ? 0 : heat[1] >= 2 && heat[1] > heat[0] ? 1 : -1
    const posts = (q: Spot, ok: (k: number) => boolean) => { const l = g.around(q.at, 15).filter(ok); return l.length > 6 ? l : g.around(q.at, 15) }
    const posts2 = (q: Spot) => { const ok = front(g.stand(...q.at), 0), l = g.around(q.at, 26, 11).filter(ok); return l.length > 4 ? l : g.around(q.at, 26, 11) }
    ours.forEach(u => {
      let i = sit[this.place[u.seat] % 4]; const key = i < 2 ? `site ${i}` : 'middle'
      // Help comes when it is clear where they are, but not everybody leaves.
      if (hot >= 0 && i !== hot && (heat[hot] >= 3 || ours.some(o => o !== u && sit[this.place[o.seat] % 4] === i) || i === 2)) i = hot
      if (i === 2) { const line = this.across(1), k = this.settle(u.seat, key, 18, () => this.best(line.flatMap(l => g.around(g.at(l), 5)), u.seat, { watch: line, hide: 1.2 })); this.give(u.seat, k, g.gap(sights.on[u.seat], k) < 2 ? 'hold' : 'run', { watch: [...some(this.across(0), 6), ...some(line, 8)] }); return }
      const q = sites[i], mid = g.stand(...q.at), watch = this.approach(mid, 0), foes = this.near(q.at, 10), help = `site ${i}`, here = this.side.filter(o => flat([o.x, 0, o.z], q.at) < 14).length
      // Nobody falls alone against three: the site is given up, and taken back together.
      if (them > this.side.length + 1 || heat[i] > here + 1 && here < 2) {
        const back = this.settle(u.seat, `off ${i}`, 12, () => this.best(posts2(q), u.seat, { watch: g.inside(q), hide: 2, near: q.at, far: 17, fear: this.approach(mid, 0) })); this.give(u.seat, back, g.gap(sights.on[u.seat], back) < 2.5 ? 'hold' : 'run', { watch: g.inside(q), hurry: false }); return
      }
      const k = this.settle(u.seat, help, 20, () => this.best(posts(q, front(mid, u.seat)), u.seat, { watch, see: some(g.inside(q), 5), near: q.at, far: 7 }))
      this.give(u.seat, k, g.gap(sights.on[u.seat], k) < 2.5 ? 'hold' : foes.length && g.gap(sights.on[u.seat], k) < 14 ? 'push' : 'run', { watch, clear: foes[0]?.at ?? null })
    })
  }

  private take(m: Uint32Array, f: Float32Array, ours: Seen[]) {
    const { g, sights } = this, zones = g.map.spots.filter(x => x.kind === 9), done = [f[M.cap_a], f[M.cap_b]], open = [0, 1].filter(k => done[k] < 1); if (!open.length || zones.length < 2) return
    // All of them at one zone, then at the other. When it is held too well they turn around.
    const first = this.roll(m, 0) < 0.5 ? 0 : 1; let i = open.includes(first) ? first : open[0]
    if (open.length > 1 && ((L.ROUND - f[M.clock]) / 34 | 0) % 2 === 1 && done[i] % (1 / 3) < 0.02) i = 1 - i
    const q = zones[i], inside = g.inside(q), mid = g.stand(...q.at), key = `zone ${i}`, foes = this.near(q.at, Math.max(q.size[0], q.size[2]) + 7), at = m[i ? M.at_b : M.at_a], busy = this.side.some(u => inside.includes(sights.on[u.seat])), rush = f[M.clock] < 14
    if (!busy && !rush && !this.together(key, ours, mid, some(inside, 6), 5, 9, this.corners(mid, 0))) return
    // One of them looks into the other zone, so nobody there can come and help.
    const lurk = ours.length === 4 && open.length > 1 && this.roll(m, 5) < 0.5 && !rush ? ours.find(u => this.place[u.seat] === 2) : undefined
    if (lurk) { const o = zones[1 - i], k = this.settle(lurk.seat, `lurk ${i}`, 12, () => this.best(g.around(o.at, 17, 5), lurk.seat, { see: g.inside(o), watch: this.approach(g.stand(...o.at), 1) })); this.give(lurk.seat, this.through(lurk, k, `lurk ${i}`), g.gap(sights.on[lurk.seat], k) < 3 ? 'hold' : 'run', { watch: g.inside(o) }) }
    this.storm(ours.filter(u => u !== lurk), key, q, inside, 1, foes.length || rush ? 4 : at === this.team ? 2 : 3, foes[0]?.at ?? (at === 1 - this.team ? q.at : null), busy || foes.length ? [] : this.corners(mid, 0))
  }
  private keep(m: Uint32Array, f: Float32Array, ours: Seen[]) {
    const { g, sights } = this, zones = g.map.spots.filter(x => x.kind === 9), done = [f[M.cap_a], f[M.cap_b]], at = [m[M.at_a], m[M.at_b]], open = [0, 1].filter(k => done[k] < 1); if (!open.length || zones.length < 2) return
    const taken = open.filter(k => at[k] === 1 - this.team || at[k] === 2), foes = zones.map(q => this.near(q.at, 14, 300).length)
    ours.forEach(u => {
      let i = open.length > 1 ? this.place[u.seat] % 2 : open[0]; const o = 1 - i, q0 = zones[i]
      // The other half comes when a zone falls or many are at it, unless they have their own hands full.
      if (open.length > 1 && !taken.includes(i) && foes[i] === 0 && (taken.includes(o) && (done[o] % (1 / 3) > 0.05 || foes[o] > 1) || foes[o] > 2) && this.place[u.seat] % 4 !== (q0 === zones[0] ? 2 : 3)) i = o
      const q = zones[i], inside = g.inside(q), mid = g.stand(...q.at), watch = this.approach(mid, 0), here = this.side.filter(x => flat([x.x, 0, x.z], q.at) < 17).length, near = this.near(q.at, Math.max(q.size[0], q.size[2]) + 2)
      if (taken.includes(i) && (here > 1 || at[i] === 2 || here >= near.length || done[i] % (1 / 3) > 0.16)) { const k = this.settle(u.seat, `back ${i}`, 4, () => this.best(inside, u.seat, { watch, alone: 2 })); this.give(u.seat, this.through(u, k, `back ${i}`), 'push', { clear: near[0]?.at ?? q.at, watch }); return }
      // Two who see the zone from two sides, and neither of them in it.
      const k = this.settle(u.seat, `keep ${i}`, 14, () => this.best(g.around(q.at, 16, 3), u.seat, { watch, see: some(inside, 6), near: q.at, far: 8, alone: 6 })); this.give(u.seat, this.through(u, k, `keep ${i}`), g.gap(sights.on[u.seat], k) < 2.5 ? 'hold' : 'run', { watch, clear: near[0]?.at ?? null })
    })
  }

  private core(s: Snapshot, m: Uint32Array, f: Float32Array, ours: Seen[]) {
    const { g, sights } = this, goals = g.map.spots.filter(x => x.kind === 4), aim = goals.find(x => x.team !== this.team), own = goals.find(x => x.team === this.team); if (!aim || !own) return
    const thing: V3 = [f[M.thing_x], f[M.thing_y], f[M.thing_z]], at = g.stand(...thing), goal = g.stand(...aim.at), home = g.stand(...own.at), has = m[M.thing] === 1 ? s.seen.find(o => o.seat === m[M.thing_by]) : undefined, end = 1 - this.team
    const near = [...ours].sort((a, b) => g.toll(sights.on[a.seat], at) - g.toll(sights.on[b.seat], at))
    if (has?.team === this.team) {
      const key = `run ${m[M.score_a] + m[M.score_b]} ${has.seat}`, to = this.through(has, goal, key), trail = g.trail(sights.on[has.seat], g.stand(...to)), foes = this.near(aim.at, 14)
      this.give(has.seat, to, 'run', { hurry: true }); let n = 0
      for (const u of near) if (u.seat !== has.seat) {
        // One runs ahead of whoever has it, one stays at their side, and one goes to see who waits at the goal.
        if (n === 0) this.give(u.seat, trail[Math.min(trail.length - 1, 6)] ?? goal, 'push', { hurry: flat([u.x, 0, u.z], thing) > 14, watch: this.approach(goal, end) })
        else if (n === 1) this.give(u.seat, this.settle(u.seat, key, 5, () => this.best(g.around(aim.at, 14, 3), u.seat, { see: [goal], watch: this.approach(goal, end) })), 'push', { clear: foes[0]?.at ?? null, watch: this.approach(goal, end) })
        else this.give(u.seat, trail[Math.min(trail.length - 1, 2)] ?? goal, 'push', { watch: some(trail, 6) })
        n++
      }
      return
    }
    if (has) {
      // The others run with it: two cut them off, the rest is at the goal before they are.
      const trail = g.trail(sights.on[has.seat], home)
      near.forEach((u, i) => {
        const cut = i < 2 ? trail.find(k => g.toll(sights.on[u.seat], k) * 0.96 + 1 < g.toll(sights.on[has.seat], k)) : undefined
        if (i < 2) this.give(u.seat, cut ?? thing, 'push', { hurry: cut === undefined, watch: some(trail, 6), clear: thing })
        else { const k = this.settle(u.seat, 'goal', 9, () => this.best(g.around(own.at, 13, 2), u.seat, { see: [home], watch: some(trail, 10) })); this.give(u.seat, k, g.gap(sights.on[u.seat], k) < 2.5 ? 'hold' : 'run', { watch: some(trail, 8) }) }
      })
      return
    }
    const locked = m[M.thing] === 0 && f[M.thing_t] < -0.9, key = `core ${m[M.score_a] + m[M.score_b]}`, foes = this.near(thing, 14), watch = this.approach(at, end)
    near.forEach((u, i) => {
      // One takes it, two see to it that he can, and one is already on the way to where it has to go.
      if (i === 0 && !locked) this.give(u.seat, foes.length > 1 && near.length > 1 && g.toll(sights.on[near[1].seat], at) > 16 ? this.stage(u, at, [at]) : this.through(u, at, key), 'run', { hurry: foes.length < 2, smoke: thing, clear: foes[0]?.at ?? null })
      else if (i < 3) { const k = this.settle(u.seat, key, 7, () => this.best(g.around(thing, 15, 3), u.seat, { watch, see: [at] })); this.give(u.seat, this.through(u, k, key), g.gap(sights.on[u.seat], k) < 2.5 ? 'hold' : 'run', { watch, clear: foes[0]?.at ?? null, smoke: thing }) }
      else { const k = this.settle(u.seat, `${key} ahead`, 9, () => this.best(g.around(thing, 24, 9), u.seat, { watch: g.trail(at, goal), hide: 1.4 })); this.give(u.seat, this.through(u, k, key), g.gap(sights.on[u.seat], k) < 2.5 ? 'hold' : 'run', { watch }) }
    })
  }

  /** Two and two over the map, from one good place to the next, and together at whoever is found. */
  private hunt(ours: Seen[]) {
    const { g, sights } = this, end = 1 - this.team
    for (const pair of [0, 1]) {
      const two = ours.filter(u => (this.place[u.seat] & 1) === pair); if (!two.length) continue
      const mid: V3 = [two.reduce((n, u) => n + u.x, 0) / two.length, two[0].y, two.reduce((n, u) => n + u.z, 0) / two.length], foe = this.known(260).filter(f => flat(f.at, mid) < 32).sort((a, b) => flat(a.at, mid) - flat(b.at, mid))[0]
      if (foe && foe.stand >= 0) { two.forEach(u => { const k = this.settle(u.seat, `on ${foe.seat} ${foe.stand >> 4}`, 4, () => this.best(g.around(foe.at, 16, 4), u.seat, { see: [foe.stand], near: [u.x, u.y, u.z], alone: 5 })); this.give(u.seat, k, g.gap(sights.on[u.seat], k) < 2 ? 'hold' : 'push', { watch: [foe.stand], clear: foe.at }) }); continue }
      const lead = two[0], p = this.posts[lead.seat], stop = this.settle(lead.seat, `sweep ${pair}`, 9, () => { const { along } = g.axis, now = along(lead.x, lead.z), to = this.team ? 0.72 - Math.random() * 0.5 : 0.28 + Math.random() * 0.5, list = some([...g.stands.keys()], 260).filter(k => Math.abs(along(g.at(k)[0], g.at(k)[2]) - to) < 0.09); return this.best(list.length ? list : [...g.stands.keys()], lead.seat, { watch: this.across(this.team === 0 ? (now < 0.5 ? 1 : 2) : now > 0.5 ? 1 : 0), hide: 1.2 }) }), watch = this.approach(stop, end)
      if (p?.stand !== stop) this.lanes[lead.seat] = null
      two.forEach((u, i) => { const k = i ? this.settle(u.seat, `with ${stop}`, 12, () => this.best(g.around(g.at(stop), 9, 2), u.seat, { watch })) : stop; this.give(u.seat, this.through(u, k, `sweep ${stop}`), g.gap(sights.on[u.seat], k) < 2 ? 'hold' : 'run', { watch }) })
    }
  }
}

/**
 * Evenings of private series, counted by people instead of by sides. The host swaps, breaks off, goes on, names teams and sets everything up anew, captains ban and pick, the server starts again,
 * and at every moment A and B have what A and B have won, on the end their captain has picked, under their own name. By hand, for longer: SEED=7 STEPS=1500 bun test test/evening.test.ts
 */
import { expect, setDefaultTimeout, test } from 'bun:test'
import { Hall } from '../server/hall.ts'
import { freeze, thaw } from '../server/keep.ts'
import * as L from '../shared/layout.ts'
import { inRounds, PLAY_MAPS, PLAY_MODES } from '../shared/modes.ts'
import { hall, inside, rules, type Known } from './stage.ts'

setDefaultTimeout(200e3)
type Two = [a: number, b: number]
const M = L.Match, seeds = process.env.SEED ? [+process.env.SEED] : [2, 3, 5], STEPS = +(process.env.STEPS ?? 350)

test.each(seeds)('whatever a host does in an evening of series, every side has what its people have won (%i)', async seed => {
  const chance = () => (seed = (seed * 48271) % 2147483647) / 2147483647, n = (k: number) => Math.floor(chance() * k), any = <T,>(l: readonly T[]) => l[n(l.length)]
  const { store, h: first, who } = await hall('A', 'B', 'C', 'D', 'W'), did: string[] = [], count = { matches: 0, ends: 0, resumed: 0, pauses: 0 }; let h = first, all = who, [a, b, c, d, w] = who
  h.host(a); for (const p of all.slice(1)) h.join(p, a.lobby!.code); all.forEach((p, i) => h.side(p, i < 4 ? i % 2 : 2))
  /** What belongs to A and B, wherever they are: maps won, the one pause they have, names, the ends their captains have picked, and the score of a match that was broken off. */
  let won: Two = [0, 0], given: Two = [0, 0], paused = [false, false], picked: ({ by: number; end: number } | null)[] = [], left: Two | null = null, front = -1, fresh = true; const names = ['', '']
  const same = (what: string, is: unknown, should: unknown) => { try { expect(is).toEqual(should) } catch { throw new Error(`${what}: ${JSON.stringify(is)} instead of ${JSON.stringify(should)}, after ${did.slice(-14).join(', ')}`) } }
  const run = (s: number) => {
    for (let i = 0; i < s * 60; i++) { h.step(h.now + 1000 / 60); const halt = (a.arena as unknown as { halt: { on: boolean; team: number } | null } | null)?.halt; if (halt?.on && halt.team < 2) { const by = +(halt.team !== teamOf(a)); if (!paused[by]) count.pauses++; paused[by] = true } }
  }, sideOf = (p: Known) => p.lobby!.people.get(p)!, teamOf = (p: Known) => p.arena!.sim.player(p.seat, 'team')
  /** Numbers of the two sides as those of A and B, and back. */
  const turn = <T,>(l: readonly T[], side: number): [T, T] => [l[side], l[1 - side]]
  const anew = () => { won = [0, 0]; given = [0, 0]; paused = [false, false]; picked = []; front = -1 }

  const begun = () => {
    const s = a.lobby!.series, at = a.arena!, side = teamOf(a), { teams, series } = a.last('match')!, over = left && inRounds(at.setup.mode) ? (left[0] + left[1]) & 1 : 0; count.matches++
    same('sides', [b, c, d].map(teamOf), [1 - side, side, 1 - side]); turn(teams, side).forEach((t, i) => { if (names[i]) same('name', t.name, names[i]) })
    if (left) { same('score it goes on from', turn([at.sim.get('score_a'), at.sim.get('score_b')], side), left); left = null; count.resumed++ }
    if (!s) return
    same('series as they are told', turn(series!.wins, side), won); const shown = w.last('match')!.front === side ? 0 : 1; if (front < 0) front = shown; same('who is shown first', shown, front)
    const end = picked[s.at]; if (end && fresh) { const team = teamOf([a, b][end.by]); same('end', inRounds(at.setup.mode) ? +(at.sim.get('attack') !== team) : team, end.end ^ over); count.ends++ }
  }
  /** The page of a match shows the whole series up to it, whoever was on which side. */
  const kept = () => {
    const { game } = a.last('result')!, k = store.history.game(game, a.account!.id)!, me = k.lines.find(x => x.me)!, now = k.series.find(c => c.id === game), first = me.team ^ +(now?.swap ?? false)
    same('maps won on the page of the match', [0, 1].map(i => k.series.filter(c => c.winner < 2 && (c.winner ^ +c.swap) === (first ^ i)).length), won.map((x, i) => x - given[i]))
  }
  let known: unknown = null
  const look = () => {
    const s = a.lobby!.series, at = a.arena, decided = !!s && Math.max(...won) * 2 > s.plan.length
    if (s) { same('series', turn(s.wins, sideOf(a)), won); same('maps won', s.won.length, won[0] + won[1]); if (!decided) same('match of the series', s.at, won[0] + won[1]); else same('a match after the end of the series', !!at && !at.over, false) }
    if (at && at !== known) begun(); known = at; if (at && !at.over) same('pauses', turn(a.lobby!.paused, sideOf(a)), paused)
  }
  /** The server starts again, now and then with other rules. */
  const again = () => {
    const next = new Hall(store, rules), other = !n(3); next.now = h.now; next.date = () => next.now; thaw(next, freeze(h, 'these')!, other ? 'others' : 'these'); h = next; if (other) fresh = false
    all = all.map(p => { const q = next.back(p.key, p.account)!; q.line = p.wire; next.arrived(q); return Object.assign(q, { heard: p.heard, wire: p.wire, last: p.last, says: p.says }) as Known }); [a, b, c, d, w] = all; known = a.arena; did.push('again')
  }

  for (let step = 0; step < STEPS; step++, look()) {
    const l = a.lobby!, at = a.arena, v = l.veto, k = chance()
    if (v) {
      const t = v.turns[v.at]; if (!t) run(8); else if (k < 0.9) { const pick = t.what === 'end' ? n(2) : n(v.maps.length); if (t.what === 'end') picked[t.game] = { by: +(sideOf(a) !== t.team), end: pick }; h.veto(l.captain(t.team)!, pick, v.at) } else if (k < 0.93) { did.push('stops the veto'); h.stop(a) } else run(1)
    } else if (at && !at.over) {
      const { u } = inside(a).m, side = teamOf(a)
      if (k < 0.45) {
        run(16); const winner = n(9) ? n(2) : 2; did.push(`won by ${winner === 2 ? 'nobody' : 'AB'[winner]}`); const [x, y] = turn(winner === 2 ? [3, 3] : winner ? [2, 5] : [5, 2], side); u[M.score_a] = x; u[M.score_b] = y
        ;(at as unknown as { finish(now: number, winner: number): void }).finish(h.now, winner === 2 ? 2 : winner ^ side); if (winner < 2 && l.series) won[winner]++; fresh = true
        if (l.series) kept()
      } else if (k < 0.6) {
        // In rounds the sides change over with every one that is played.
        run(2); const sum = () => u[M.score_a] + u[M.score_b], was = sum(); u[M.score_a] = n(at.setup.limit); u[M.score_b] = n(at.setup.limit); if (inRounds(at.setup.mode)) u[M.attack] ^= (was + sum()) & 1
        left = turn([u[M.score_a], u[M.score_b]], side); fresh = false; did.push(`broken off at ${left}`); h.stop(a); if (!l.setup.from) left = null
      } else if (k < 0.7) again(); else if (k < 0.8) { h.pause(any([a, b]), !!n(2)); run(1) } else run(1 + n(20))
    } else if (at) { if (k < 0.2) again(); else if (k < 0.6) { for (const p of all) h.ready(p, true); run(1) } else run(n(40)) }
    else if (k < 0.3) { did.push('swap'); h.swap(a) } else if (k < 0.4) again(); else if (k < 0.5) { names[n(2)] = `T${n(90)}`; h.set(a, { names: turn(names, sideOf(a)) }) }
    else if (k < 0.62) { const x = { best: any([1, 3, 5]), veto: !!n(2), mode: any(PLAY_MODES), map: any(PLAY_MAPS), check: !!n(2) }; did.push(JSON.stringify(x)); h.set(a, x); if (!l.series) anew(); if (!l.broken) fresh = true; if (!l.setup.from) left = null }
    else if (k < 0.66) h.captain(a, any(all).id)
    else {
      const { from, best } = l.setup; if (!l.broken && (!l.series || Math.max(...won) * 2 > l.series.plan.length)) { anew(); if (from && best > 1) { won = turn(from.wins, sideOf(a)); given = [...won] } }
      did.push('start'); h.start(a, true); run(0.2)
    }
  }
  // All of it has come up.
  for (const [what, times] of Object.entries(count)) if (!times) throw new Error(`no ${what} at all`)
})

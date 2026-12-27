/** What the server keeps about matches and people, in the words of /api. */
import type { Load } from './classes.ts'
import type { Look } from './look.ts'
import type { Input, Queue } from './net.ts'

/** In steps: for so long taking down whoever took down one of ours is a trade, and so long may pass from one kill to the next in one run of them. The medal, the feed, the caster and the page after the match all mean this. */
export const TRADE = 4 * 60, CHAIN = 4.5 * 60
/** Who took down whom last, and when: what makes a kill a trade. Nobody pays back themselves, and whoever has fallen since owes nothing any more. */
export class Debts {
  private last = new Map<number, { of: number; at: number }>()
  /** Whether `by` pays something back who takes down `of`, one of the others, in this step. Asked before it is written down. */
  paid(by: number, of: number, now: number) { const d = this.last.get(of); return !!d && d.of !== by && now - d.at <= TRADE }
  /** Somebody fell. `foe`: by the hand of one of the others. */
  fell(by: number, of: number, now: number, foe: boolean) { if (foe) this.last.set(by, { of, at: now }); this.last.delete(of) }
  clear() { this.last.clear() }
}
/** What somebody did with one gun: `[gun, kills, shots, hits, heads]`. Pellets of one shot count as one, and `heads` are kills by a head shot. */
export type GunLine = [gun: number, kills: number, shots: number, hits: number, heads: number]
/** One player's line in a match that was played. `a` and `b` are what `modeCols` of its mode makes of them: hill seconds, plants and defuses, captures and stops, cores carried in. */
export type Line = {
  seat: number; team: number; name: string; /** As the account looks today, null for a guest. */ look: Look | null; guest: boolean; pad: boolean; /** They went before it was over. */ left: boolean
  kills: number; deaths: number; assists: number; damage: number; score: number; a: number; b: number
  /** The first kill of a match or round and the first death, kills of somebody who had just killed one of ours, and rounds won alone against two or more. */
  firsts: number; falls: number; trades: number; clutches: number
  shots: number; hits: number; heads: number; /** Most kills in one life, and most in quick succession. */ streak: number; multi: number; guns: GunLine[]
  /** In ranked, where they stood afterwards. */ sr: number | null; /** Null where there is nothing to say: unranked, or one of the placements, also the last of them. */ change: number | null; /** This is the line of whoever asks. */ me?: boolean
}
/** One part of a match that has a winner of its own: a hill, a round, or the way to a point. `at` and `secs` say when it began and how long it went, in seconds of the film, `score` and `kills` what each side got in it, and `by` who won it, 2 for neither.
 *  `zone` is the number of the hill. In rounds `attack` is who attacked, `how` why it ended (a place in `ENDED`) and `site` where the bomb lay. By seat: `first` has the first kill, by whom and of whom, `lone` whoever won it alone against two or more, and `who` scored. */
export type Leg = { at: number; secs: number; score: [number, number]; kills: [number, number]; by: number; zone?: number; attack?: number; how?: number; site?: number; first?: [number, number]; lone?: number; who?: number }
/** One match of a series, in the order they were played. With `swap` its first team are the people who were the second side of the lobby when the series began. */
export type Chapter = { id: number; map: string; mode: number; score: [number, number]; winner: number; swap: boolean }
/** A match that was played, whole. `score` and `winner` go by the teams of the match, winner 2 is a draw. `film` is what `theater` asks for, or null. `series` has all matches of the series it belongs to, this one too, and is empty for one on its own. */
export type Kept = { id: number; at: number; seconds: number; map: string; mode: number; kind: string; queue: Queue | null; input: Input | null; season: number; score: [number, number]; winner: number; film: string | null; lines: Line[]; legs: Leg[]; series: Chapter[]; /** What both teams were called. */ teams: [string, string] }
/** A match as it stands in somebody's history. `id` is 0 for one from before whole matches were kept. `won` is 1, 0 for lost, or 0.5 for a draw. */
export type Played = { id: number; at: number; map: string; mode: number; kind: string; queue: Queue | null; input: Input | null; won: number; /** They went before it was over: lost, whatever the points say. */ left: 0 | 1; mine: number; theirs: number; kills: number; deaths: number; assists: number; damage: number; score: number; a: number; b: number; sr: number | null; change: number | null; film: string | null }
/** Everything added up. `won` and `drawn` count matches. */
export type Sum = { matches: number; won: number; drawn: number; kills: number; deaths: number; assists: number; damage: number; heads: number; score: number; seconds: number; shots: number; hits: number; firsts: number; clutches: number }
/** `sr` is null until the placement matches are played, `top` the best it ever was, `place` the place on the leaderboard or 0. `played`, `won` and `drawn` are of this season. `last` is where the season before ended. */
export type Rating = { queue: Queue; input: Input; sr: number | null; top: number | null; streak: number; played: number; won: number; drawn: number; place: number; /** Losses that are still free in a new division. */ shield: number; /** No win yet today, so the next one gives more, and no match yet today, so it costs nothing to lose it. */ first: boolean; spare: boolean; last: { season: number; sr: number; place: number } | null }
/** Somebody's page. `graph` has where they stood after each ranked match of this season, oldest first. */
export type Profile = {
  name: string; look: Look | null; since: number; season: Season; ratings: Rating[]; record: Sum
  /** What was played, by queue, mode and map. `queue` is null for quick play, and 'ranked' where nobody had written down yet which one it was. What belongs to this season is apart from the rest, with `now`. */
  split: (Sum & { queue: Queue | 'ranked' | null; mode: number; map: string; now: boolean; a: number; b: number })[]
  guns: { gun: number; kills: number; shots: number; hits: number; heads: number }[]
  played: Played[]; graph: { queue: Queue; input: Input; at: number; sr: number; id: number }[]; /** The last ten, newest first, like `won` of each. */ form: number[]
  best: { kills: number; damage: number; streak: number; score: number }
}
/** The leaderboard of one queue: the best, and how many have a place in it. */
export type Ranking = { all: number; rows: { place: number; name: string; patch: number; card: number; sr: number; streak: number; played: number; won: number; drawn: number }[] }
/** `ends` is when the season ends, or null while nobody has said. */
export type Season = { n: number; ends: number | null }
/** What a run in the Range was worth once the server had played it again: its result, our best with this kind of input, and the place that one has. */
export type PracticeRun = { x: number; best: number; place: number }
/** The best of everybody in one drill, and our own. */
export type PracticeBoard = { rows: { name: string; x: number }[]; mine: { x: number | null; place: number | null } | null }
/** The run at the top of a race, with everything one needs to play it again. */
export type FirstRun = { name: string; x: number; tape: { load: Load; seed: number; tick: number; moves: string } }

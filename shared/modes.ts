/** The modes as people know them, and how long each one goes. */
import { CARDS } from './maps/cards.ts'
import { tidyText } from './look.ts'
import type { From, Queue, Setup } from './net.ts'

export const MODES = [
  { name: 'Hardpoint', short: 'HP', line: 'Hold the hill. It moves every minute.', how: 'One point for every second your team holds the hill alone. First to 250.', limit: 250, minutes: 5, unit: 'points' },
  { name: 'Search and Destroy', short: 'SND', line: 'One life. One bomb.', how: 'Attackers plant the bomb at A or B, or eliminate the other team. No respawns until the next round. First to 6 rounds.', limit: 6, minutes: 0, unit: 'rounds' },
  { name: 'Overload', short: 'OVR', line: 'Carry the core into their goal.', how: 'One core in the middle. Run it into the enemy goal for a point. Your gun is away while you carry it, so pass or throw it ahead. First to 8.', limit: 8, minutes: 5, unit: 'points' },
  { name: 'Range', short: 'RANGE', line: 'No time limit, no enemies.', how: 'Try every class and learn to slide cancel.', limit: 999999, minutes: 0, unit: '' },
  { name: 'Team Deathmatch', short: 'TDM', line: 'Every kill counts. First to 50.', how: 'One point for every kill, first to 50. Fall or blow yourself up and the point is theirs.', limit: 50, minutes: 10, unit: 'kills' },
  { name: 'Control', short: 'CTRL', line: 'Two zones. Thirty lives.', how: 'Attackers capture both zones before time runs out. Every respawn costs your team one of its 30 lives. Teams switch between attack and defense every round. First to 3 rounds.', limit: 3, minutes: 0, unit: 'rounds' },
] as const
/** The modes one can pick, by number, in the order the menu shows them. Quick play goes through them in this order too. */
export const PLAY_MODES: readonly number[] = [0, 1, 5, 2, 4]
/** Played in rounds in which the sides change ends. */
export const inRounds = (mode: number) => mode === 1 || mode === 5
/** Why a round ended, by the numbers of the rules. */
export const ENDED = ['', 'Team eliminated', 'Bomb defused', 'Bomb exploded', 'Time ran out', 'Both zones captured'] as const
/** What the rules play. Whoever warms up for a mode in rounds has a hill to run for meanwhile, and comes back. */
export const played = (mode: number, warm: boolean) => (warm && inRounds(mode) ? 0 : mode)
export const isMode = (m: unknown): m is number => PLAY_MODES.includes(m as number)
/** What `MODES` says, with the score this match goes to: a host may have changed it. */
export const told = (text: string, mode: number, limit: number) => text.replace(`${MODES[mode].limit}`, `${limit}`)
/** What is played after this one. */
export const modeAfter = (m: number) => PLAY_MODES[(PLAY_MODES.indexOf(m) + 1) % PLAY_MODES.length]
/** The guns that go in the first place of a class, in the order the menu shows them. */
export const MAINS: readonly number[] = [0, 7, 1, 8, 3, 2, 5, 6]
export const PLAY_MAPS = ['stormbreak', 'drydock', 'foundry', 'medina', 'halden', 'lowtown', 'crosswind'] as const
/** Maps that are open to play in a mode, but not good enough at it to be drawn, by mode. */
const LEFT_OUT: Record<number, readonly string[]> = {}
/** The maps that can come up in a mode where nobody chooses freely: in ranked, and in the captains' draft of a series. */
export const poolOf = (mode: number): readonly string[] => PLAY_MAPS.filter(m => !LEFT_OUT[mode]?.includes(m))
/** The hours of the day a map has: itself, and every map that is `of` it. They play the same, so chance picks one when a match begins, unless the host of a private match has chosen. */
export const hoursOf = (map: string) => Object.values(CARDS).filter(m => m.id === map || m.of === map).map(m => m.id)
/** What a player calls that hour. Lowtown's morning borrows the evening's sky. */
export const hourName = (id: string) => id.endsWith('_dawn') ? 'Dawn' : ({ dawn: 'Dawn', gold: 'Evening', mist: 'Mist', noon: 'Noon', dusk: 'Dusk', night: 'Night', storm: 'Storm' } as Record<string, string>)[mapOf(id).sky] ?? mapOf(id).place
export const setupFor = (mode: number, map: string): Setup => ({ map, hour: '', mode, limit: MODES[mode].limit, minutes: MODES[mode].minutes || 60, pro: false, ff: false, best: 1, check: false, veto: false, watch: 0, from: null, names: ['', ''], out: { guns: 0, lethals: 0, tacs: 0 }, bots: 1 })
/** How good the bots of a private match are, by `Setup.bots`. */
export const BOTS: readonly string[] = ['Recruit', 'Regular', 'Hardened', 'Veteran']
/** What a host can have for `Setup.watch`. */
export const WATCH: readonly number[] = [0, 15, 30, 60, -1]
/** How many maps a series can be the best of, and what is played in it, one after the other. */
export const SERIES: readonly number[] = [1, 3, 5], ORDER: readonly number[] = [0, 1, 2, 0, 1]
/** What match `i` of a series is played in. */
export const modeAt = (s: Setup, i: number) => (s.veto ? ORDER[i] : i ? ORDER[(Math.max(0, ORDER.indexOf(s.mode)) + i) % 3] : s.mode)
/** How far and how long a match goes: what the host has set is for the first mode, the others have their usual length. */
export const lengthOf = ({ mode, limit, minutes }: Setup, of: number) => (mode === of ? { limit, minutes } : { limit: MODES[of].limit, minutes: MODES[of].minutes || 60 })
/** A match by the rules of a league in one press: five matches whose maps the captains ban and pick, at full length, with everybody ready first. How it is watched is left to the host. */
export const LEAGUE = { best: 5, veto: true, mode: 0, limit: MODES[0].limit, minutes: MODES[0].minutes, pro: true, ff: true, check: true } satisfies Partial<Setup>
export const isLeague = (s: Setup) => (Object.keys(LEAGUE) as (keyof typeof LEAGUE)[]).every(k => s[k] === LEAGUE[k])
/** Whatever a host asks for, as a setup that can be played. What makes no sense changes nothing. */
export const tidySetup = (s: Setup, x: Partial<Setup>): Setup => {
  const mode = isMode(x.mode) ? x.mode : s.mode, fresh = mode !== s.mode, whole = (v: unknown, a: number, b: number, or: number) => (Number.isFinite(v) ? Math.min(b, Math.max(a, Math.round(v as number))) : or), yes = (v: unknown, or: boolean) => (typeof v === 'boolean' ? v : or)
  const map = (PLAY_MAPS as readonly string[]).includes(x.map as string) ? (x.map as string) : s.map, hour = [x.hour, map === s.map && s.hour].find(v => v === '' || (typeof v === 'string' && hoursOf(map).includes(v))) || ''
  const best = SERIES.includes(x.best as number) ? x.best as number : s.best
  const now: Setup = { map, hour, mode, limit: whole(x.limit, 1, 500, fresh ? MODES[mode].limit : s.limit), minutes: whole(x.minutes, 1, 60, fresh ? MODES[mode].minutes || 60 : s.minutes), pro: yes(x.pro, s.pro), ff: yes(x.ff, yes(x.pro, s.ff)), best, check: yes(x.check, s.check), veto: best > 1 && yes(x.veto, s.veto), watch: WATCH.includes(x.watch as number) ? x.watch as number : s.watch, from: null, names: Array.isArray(x.names) ? [tidyText(x.names[0], TEAM_NAME), tidyText(x.names[1], TEAM_NAME)] : s.names, out: { guns: whole(x.out?.guns, 0, 511, s.out.guns), lethals: whole(x.out?.lethals, 0, 7, s.out.lethals), tacs: whole(x.out?.tacs, 0, 63, s.out.tacs) }, bots: whole(x.bots, 0, BOTS.length - 1, s.bots) }
  // Where another match broke off: nobody can have won already, by the limit of the mode that comes next, and another mode or another length begins at nothing.
  const from = (v: unknown): From | null => {
    const o = (v && typeof v === 'object' ? v : {}) as Record<keyof From, unknown>, two = (y: unknown, most: number): [number, number] => (Array.isArray(y) ? [whole(y[0], 0, most, 0), whole(y[1], 0, most, 0)] : [0, 0])
    const wins = two(o.wins, (best - 1) / 2), next = modeAt(now, wins[0] + wins[1]), f: From = { wins, score: two(o.score, lengthOf(now, next).limit - 1), clock: inRounds(next) ? 0 : whole(o.clock, 0, 3600, 0) }
    return f.clock || [...f.wins, ...f.score].some(n => n) ? f : null
  }
  const at = s.from ? s.from.wins[0] + s.from.wins[1] : 0, other = fresh || best !== s.best || modeAt(now, at) !== modeAt(s, at)
  return { ...now, from: x.from !== undefined ? from(x.from) : other ? null : from(s.from) }
}
/** For how long, in seconds, a party of three or four waits for another party before it is put against people who do not know each other. */
export const PATIENT = 45
export const QUEUES: Record<Queue, { name: string; size: number; line: string; modes: readonly number[] }> = {
  duel: { name: '1v1', size: 2, line: 'Search and Destroy. First to 6 rounds.', modes: [1] },
  squad: { name: '4v4', size: 8, line: 'Hardpoint, Search and Destroy, Control and Overload.', modes: [0, 1, 5, 2] },
}
/** A side of a match: what it is called, and which of the two crests is its own. */
export type Team = { name: string; crest: number }
export const TEAMS: readonly [Team, Team] = [{ name: 'Vanguard', crest: 0 }, { name: 'Redline', crest: 1 }]
/** What a host may call the sides of a private match, in letters. */
export const TEAM_NAME = 14
/** Both sides by the names a host gave them, as the teams of a match. With `flip` they stand the other way round there: a side is its people and keeps its name when it changes ends. */
export const teamsOf = (names: readonly string[], flip = false): [Team, Team] => { const [a, b] = TEAMS.map((t, i) => (names[i] ? { ...t, name: names[i] } : t)); return flip ? [b, a] : [a, b] }
/** Match point state before or during a round: `final` when both sides can end it now or in overtime. */
export type Stake = '' | 'ours' | 'theirs' | 'final'
export function stakeOf(mode: number, us: number, them: number, limit: number, overtime = false): Stake {
  if (overtime) return 'final'
  if (!limit || mode === 3) return ''
  const need = mode === 0 ? 15 : 1
  const a = us >= limit - need, b = them >= limit - need
  return a && b ? 'final' : a ? 'ours' : b ? 'theirs' : ''
}
/** Seconds formatted as m:ss for zone time. */
export const zoneClock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`
/** Mode-specific objective columns for the scoreboard and results. */
export function modeCols(mode: number): readonly { label: string; value(a: number, b: number): string }[] {
  if (mode === 0) return [{ label: 'Hill', value: a => zoneClock(a) }]
  if (mode === 1) return [{ label: 'Plants', value: a => `${a}` }, { label: 'Defuses', value: (_, b) => `${b}` }]
  if (mode === 2) return [{ label: 'Goals', value: a => `${a}` }, { label: 'Stops', value: (_, b) => `${b}` }]
  if (mode === 5) return [{ label: 'Captures', value: a => `${a}` }, { label: 'Stops', value: (_, b) => `${b}` }]
  return []
}
/** What a page says about a map. The map itself is in maps/index.ts, and only for those who can wait for it: the server and the tools. */
export const mapOf = (id: string) => CARDS[id]
/** What both ends of a map are called there, the one where Vanguard begins first. */
export const endsOf = (id: string): readonly [string, string] => mapOf(mapOf(id).of ?? id).ends ?? ['First end', 'Second end']

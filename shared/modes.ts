/** The modes as people know them, and how long each one goes. */
import { CARDS } from './maps/cards.ts'
import type { Queue, Setup } from './net.ts'

export const MODES = [
  { name: 'Lockdown', short: 'LOCK', line: 'Hold the zone. It moves every minute.', how: 'One point for every second your team holds the zone alone. Stand in it. Keep them out.', limit: 200, minutes: 5, unit: 'points' },
  { name: 'Fuse', short: 'FUSE', line: 'One life. One bomb.', how: 'Attackers plant at A or B, or take everyone out. Defenders stop them. Nobody comes back until the next round.', limit: 6, minutes: 0, unit: 'rounds' },
  { name: 'Dunk', short: 'DUNK', line: 'Carry the core through their ring.', how: 'Fly through the enemy ring with the core for 2 points, or throw it in for 1. You cannot shoot while you carry it.', limit: 20, minutes: 7, unit: 'points' },
  { name: 'Range', short: 'RANGE', line: 'No clock, no enemies.', how: 'Try every gun, learn every wall.', limit: 999999, minutes: 0, unit: '' },
  { name: 'Team Deathmatch', short: 'TDM', line: 'Every kill counts. First to 50.', how: 'One point for every enemy who goes down, first to 50. Fall or blow yourself up and the point is theirs.', limit: 50, minutes: 10, unit: 'kills' },
] as const
/** The modes one can pick, by number, in the order the menu shows them. Quick play goes through them in this order too. */
export const PLAY_MODES: readonly number[] = [4, 0, 1, 2]
export const isMode = (m: unknown): m is number => PLAY_MODES.includes(m as number)
/** What `MODES` says, with the score this match goes to: a host may have changed it. */
export const told = (text: string, mode: number, limit: number) => text.replace(`${MODES[mode].limit}`, `${limit}`)
/** What is played after this one. */
export const modeAfter = (m: number) => PLAY_MODES[(PLAY_MODES.indexOf(m) + 1) % PLAY_MODES.length]
/** The guns one can bring, in the order the menu shows them. Everyone has the Sidekick as well. */
export const MAINS: readonly number[] = [0, 1, 5, 2, 3, 6]
export const mainOr = (id: unknown) => (MAINS.includes(id as number) ? (id as number) : 0)
export const PLAY_MAPS = ['stormbreak', 'drydock', 'foundry'] as const
/** The hours of the day a map has: itself, and every map that is `of` it. They play the same, so chance picks one when a match begins, unless the host of a private match has chosen. */
export const hoursOf = (map: string) => Object.values(CARDS).filter(m => m.id === map || m.of === map).map(m => m.id)
/** What a player calls that hour. */
export const hourName = (id: string) => ({ dawn: 'Dawn', gold: 'Evening', mist: 'Mist', noon: 'Noon', dusk: 'Dusk', night: 'Night', storm: 'Storm' } as Record<string, string>)[mapOf(id).sky] ?? mapOf(id).place
export const setupFor = (mode: number, map: string): Setup => ({ map, hour: '', mode, limit: MODES[mode].limit, minutes: MODES[mode].minutes || 60 })
export const tidySetup = (s: Setup, x: Partial<Setup>): Setup => {
  const mode = isMode(x.mode) ? x.mode : s.mode, fresh = mode !== s.mode, whole = (v: unknown, a: number, b: number, or: number) => (Number.isFinite(v) ? Math.min(b, Math.max(a, Math.round(v as number))) : or)
  const map = (PLAY_MAPS as readonly string[]).includes(x.map as string) ? (x.map as string) : s.map, hour = [x.hour, map === s.map && s.hour].find(v => v === '' || (typeof v === 'string' && hoursOf(map).includes(v))) || ''
  return { map, hour, mode, limit: whole(x.limit, 1, 500, fresh ? MODES[mode].limit : s.limit), minutes: whole(x.minutes, 1, 60, fresh ? MODES[mode].minutes || 60 : s.minutes) }
}
export const QUEUES: Record<Queue, { name: string; size: number; line: string; modes: readonly number[] }> = {
  duel: { name: '1v1', size: 2, line: 'You, them, first to six.', modes: [1] },
  squad: { name: '4v4', size: 8, line: 'Lockdown, Fuse and Dunk, in turn.', modes: [0, 1, 2] },
}
export const DIVISIONS = [
  { name: 'Iron', from: 0, color: '#8d8f94' }, { name: 'Steel', from: 940, color: '#a9c0cf' }, { name: 'Cobalt', from: 1080, color: '#4f86ff' }, { name: 'Titanium', from: 1220, color: '#d9dde2' },
  { name: 'Osmium', from: 1380, color: '#8f6bff' }, { name: 'Slammer', from: 1560, color: '#ffe11a' },
] as const
export const divisionOf = (r: number) => [...DIVISIONS].reverse().find(d => r >= d.from) ?? DIVISIONS[0]
export const TEAMS = [{ name: 'Vanguard', short: 'VAN' }, { name: 'Redline', short: 'RED' }] as const
/** Match point state before or during a round: `final` when both sides can end it now or in overtime. */
export type Stake = '' | 'ours' | 'theirs' | 'final'
export function stakeOf(mode: number, us: number, them: number, limit: number, overtime = false): Stake {
  if (overtime) return 'final'
  if (!limit || mode === 3) return ''
  const need = mode === 0 ? 15 : mode === 2 ? 2 : 1
  const a = us >= limit - need, b = them >= limit - need
  return a && b ? 'final' : a ? 'ours' : b ? 'theirs' : ''
}
/** Seconds formatted as m:ss for zone time. */
export const zoneClock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`
/** Mode-specific objective columns for the scoreboard and results. */
export function modeCols(mode: number): readonly { label: string; value(a: number, b: number): string }[] {
  if (mode === 0) return [{ label: 'Time', value: a => zoneClock(a) }]
  if (mode === 1) return [{ label: 'Plants', value: a => `${a}` }, { label: 'Defuses', value: (_, b) => `${b}` }]
  if (mode === 2) return [{ label: 'Dunks', value: a => `${a}` }, { label: 'Throws', value: (_, b) => `${b}` }]
  return []
}
/** What a page says about a map. The map itself is in maps/index.ts, and only for those who can wait for it: the server and the tools. */
export const mapOf = (id: string) => CARDS[id]

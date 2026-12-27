/** The matches of a series side by side, one plate for each: what is over, what comes next, and what nobody has settled yet. */
import { endsOf, inRounds, mapOf, modeAt, MODES, PLAY_MAPS, type Team, TEAMS } from '../../shared/modes.ts'
import type { Game, Setup } from '../../shared/net.ts'
import { h } from './kit.ts'
import { modeMark } from './marks.ts'
import { picture } from './pages/page.ts'

export const mapName = (id: string) => mapOf(id)?.name ?? id
/** Which side begins where, in words: in rounds it attacks, elsewhere an end of the map is its own. */
export const endOf = (g: Game, teams: readonly Team[]) => (g.first < 0 ? '' : inRounds(g.mode) ? `${teams[g.first].name} attack first` : g.map ? `${teams[g.first].name} start at ${endsOf(g.map)[0]}` : '')
/** The plan of a setup nobody has begun yet, as the server will make it. */
export const planOf = (s: Setup): Game[] => {
  const at = Math.max(0, (PLAY_MAPS as readonly string[]).indexOf(s.map))
  return Array.from({ length: s.best }, (_, i) => ({ map: s.veto ? '' : i ? PLAY_MAPS[(at + i) % PLAY_MAPS.length] : s.hour || s.map, mode: modeAt(s, i), first: -1 }))
}
/** `at` is the match that is on or next, -1 for none. `look` opens the page of one that was played. */
export function plan(games: readonly Game[], at = -1, teams: readonly Team[] = TEAMS, look?: (i: number) => (() => void) | null) {
  return h('div', { class: 'plan' }, ...games.map((g, i) => { const go = look?.(i); return h(go ? 'button' : 'div', { ...(go && { type: 'button', key: `leg${i}`, label: `Match ${i + 1}, details`, onclick: go }), class: `leg ${i === at ? 'now' : i < at ? 'over' : ''} ${g.map ? '' : 'open'}`, style: g.map ? picture(`map/${games.length > 1 ? `${g.map}-s` : g.map}`) : '' },
    h('i', {}, modeMark(g.mode)), h('div', {}, h('span', {}, `${games.length > 1 ? `${i + 1}  ` : ''}${MODES[g.mode].name}`), h('b', {}, g.map ? mapName(g.map) : 'Open'), go ? h('span', {}, 'Details') : endOf(g, teams) && h('span', {}, endOf(g, teams)))) }))
}

/** A match part by part, for the page after it: hill by hill, round by round, point by point. Who won each, how, and who opened it. */
import { ENDED, inRounds, zoneClock as clock } from '../../shared/modes.ts'
import type { Kept } from '../../shared/record.ts'
import { ask } from '../helper.ts'
import { h } from './kit.ts'

export const TITLE: Record<number, string> = { 0: 'Hill by hill', 1: 'Round by round', 2: 'Point by point', 5: 'Round by round' }
/** One part in words, seen from the side `mine`, whose numbers stand first: what the page shows, and what is copied from it. Places have their names once the map is known. */
export function told(k: Kept, mine: number, places: { zones: readonly string[]; sites: readonly string[] } | null) {
  const who = (seat?: number) => k.lines.find(l => l.seat === seat), us = (two: readonly [number, number]) => (mine ? `${two[1]} : ${two[0]}` : `${two[0]} : ${two[1]}`), sum: [number, number] = [0, 0], first = k.legs[0]
  // A match that went on from a score somewhere else did not begin at nothing.
  if (first) for (const t of [0, 1]) sum[t] = k.score[t] - k.legs.reduce((n, l) => n + l.score[t], 0)
  return k.legs.map((l, i) => {
    sum[0] += l.score[0]; sum[1] += l.score[1]; const [by, of] = l.first ?? [], rounds = inRounds(k.mode), hill = l.zone !== undefined
    return {
      at: l.at, side: l.by, opened: who(by)?.team,
      cells: {
        [hill ? 'Hill' : rounds ? 'Round' : 'Point']: hill ? places?.zones[l.zone!] ?? `Hill ${l.zone! + 1}` : `${i + 1}`,
        ...(rounds && { Attacking: k.teams[l.attack ?? 0] }),
        'Won by': l.by > 1 ? 'Even' : k.teams[l.by],
        ...(hill && { Points: us(l.score) }),
        ...(rounds && { How: ENDED[l.how ?? 0] || '-' }),
        ...(k.mode === 1 && { Planted: l.site === undefined ? '-' : `${'AB'[l.site]}${places ? `, ${places.sites[l.site]}` : ''}` }),
        ...(k.mode === 2 && { 'Scored by': who(l.who)?.name ?? '-' }),
        'First blood': l.first ? `${who(by)?.name ?? '-'} on ${who(of)?.name ?? '-'}` : '-',
        ...(k.mode === 1 && { Clutch: who(l.lone)?.name ?? '-' }),
        Kills: us(l.kills), Length: clock(l.secs), Score: us(sum),
      } as Record<string, string>,
    }
  })
}
/** `open` shows the film from a moment on. */
export function parts(k: Kept, mine: number, open: ((seconds: number) => void) | null) {
  const box = h('section', { class: 'parts' }), tone = (t?: number) => (t === undefined || t > 1 ? '' : t === mine ? 'ours' : 'theirs')
  const draw = (places: Parameters<typeof told>[2]) => {
    const list = told(k, mine, places), heads = Object.keys(list[0].cells)
    box.replaceChildren(h('h3', {}, TITLE[k.mode]), h('table', { class: 'list' }, h('tr', {}, ...heads.map(x => h('th', {}, x)), open && h('th', {}, 'Film')),
      ...list.map(l => h('tr', { class: tone(l.side) }, ...heads.map(x => h('td', { class: x === 'Won by' ? tone(l.side) : x === 'First blood' ? tone(l.opened) : '' }, l.cells[x])), open && h('td', {}, h('button', { type: 'button', class: 'plain', key: `at:${l.at}`, label: `Watch from ${clock(l.at)}`, onclick: () => open(l.at) }, clock(l.at)))))))
  }
  draw(null); if (k.mode < 2) void ask('map', k.map).then(draw, () => {})
  return box
}

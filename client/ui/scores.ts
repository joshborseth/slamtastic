/** Both sides with their numbers: after a match, and while one runs behind the pause page. */
import type { Look } from '../../shared/look.ts'
import { modeCols, type Team, TEAMS } from '../../shared/modes.ts'
import { patch } from './card.ts'
import { h, write } from './kit.ts'
import { thousands } from './ranks.ts'

export type Line = { name: string; team: number; ours: boolean; me: boolean; away: boolean; kills: number; deaths: number; assists: number; score: number; objA?: number; objB?: number; look?: Look; best?: boolean }
/** What stands there of somebody: who they are never changes, their numbers do. */
type Told = { root: HTMLElement; who: string; cells: HTMLElement[] }
/** Asked again it writes only the numbers that are others now, and moves whoever has passed somebody: drawn anew after every point, the table would hold up the match behind it. */
export class Scores {
  readonly root = h('div', { class: 'scores' }); private lines: Told[] = []; private heads: HTMLElement[] = []; private tops = ''
  show(rows: readonly Line[], mine: number, tally: readonly [number, number] | null, mode = 3, teams: readonly Team[] = TEAMS) {
    const extra = modeCols(mode), sides = [mine, 1 - mine], tops = JSON.stringify([mode, sides.map(t => [teams[t].name, !!tally])]), was = this.lines, all: HTMLElement[] = []; this.lines = []
    if (tops !== this.tops) {
      this.tops = tops; this.root.setAttribute('style', `--cols:${4 + extra.length}`)
      this.heads = [h('div', { class: 'line head' }, h('span', {}, ''), ...['Score', ...extra.map(c => c.label), 'Kills', 'Deaths', 'Assists'].map(x => h('span', {}, x))), ...sides.map((t, i) => h('h4', { class: i ? 'theirs' : '' }, teams[t].name, tally && h('em')))]
    }
    all.push(this.heads[0])
    for (const [i, t] of sides.entries()) {
      const head = this.heads[i + 1], list = rows.filter(r => r.team === t); all.push(head); if (tally) write(head.lastElementChild as HTMLElement, `${tally[t]}`)
      for (const r of list) {
        const who = JSON.stringify([r.team, r.name, r.me, r.away, !!r.best, r.look?.patch, mode]), had = was.findIndex(l => l.who === who), line = had >= 0 ? was.splice(had, 1)[0] : this.line(r, who, extra.length)
        this.lines.push(line); all.push(line.root); for (const [k, text] of [thousands(r.score), ...extra.map(c => c.value(r.objA ?? 0, r.objB ?? 0)), `${r.kills}`, `${r.deaths}`, `${r.assists}`].entries()) write(line.cells[k], text)
      }
      if (!list.length) all.push(h('div', { class: 'line' }, h('div', {}, h('span', {}, 'Nobody yet'))))
    }
    const now = this.root.children; if (now.length !== all.length || all.some((e, i) => now[i] !== e)) this.root.replaceChildren(...all)
    return this
  }
  private line(r: Line, who: string, extra: number): Told {
    const cells = Array.from({ length: 4 + extra }, () => h('span'))
    return { who, cells, root: h('div', { class: `line ${r.me ? 'me' : ''} ${r.away ? 'away' : ''}` }, h('div', {}, r.look ? patch(r.look.patch, 64) : null, h('span', {}, r.name), r.best && h('u', {}, 'MVP')), ...cells) }
  }
}

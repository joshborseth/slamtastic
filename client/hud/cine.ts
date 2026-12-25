/** What stands over the filmed moments: the black bars, the big words, and the cards of whoever they are about. */
import { MODES, TEAMS, told } from '../../shared/modes.ts'
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import { GUN_NAMES } from '../gfx/guns.ts'
import type { Deed } from '../match/tape.ts'
import { emblem, patchId } from '../ui/emblems.ts'
import { again, el, HOW } from './dom.ts'
import { glyph } from '../ui/glyphs.ts'

export type Film = 'killcam' | 'final' | 'entrance' | 'stage'
export class Cine {
  readonly root = el('div', 'cine'); private film: Film | '' = ''; private pins: HTMLElement[] = []; private wait: HTMLElement | null = null; private leaving = 0
  constructor(private g: Game) { g.hud.root.append(this.root) }

  open(film: Film, deed?: Deed, winner = 2) {
    const g = this.g, r = this.root; clearTimeout(this.leaving); this.film = film; this.pins = []; this.wait = null
    r.replaceChildren(el('div', 'bar up'), el('div', 'bar low')); r.className = `cine at-${film}`; again(r, 'on'); g.hud.root.classList.add('filmed')
    if (film === 'killcam') { const t = el('div', 'tag'); t.append(el('i'), el('b', '', 'Killcam')); r.append(t, this.killer(deed!, false), this.skip('Skip')) }
    if (film === 'final') { const w = el('div', 'word'); w.append(el('b', '', deed!.kind === 'score' ? 'Winning' : 'Final'), el('b', '', deed!.kind === 'score' ? 'score' : 'kill')); r.append(w); if (g.over) r.append(this.skip('Skip')) }
    if (film === 'entrance') r.append(this.lineup())
    if (film === 'stage') {
      // A side is called by its name here, so it wears its own colour, whoever looks. Large below the face while the camera is close, then small in the bar above, clear of raised arms and guns.
      const team = winner > 1 ? null : TEAMS[winner]; r.dataset.team = `${winner}`
      for (const c of ['word', 'word small']) { const w = el('div', c); if (team) w.append(emblem(winner ? 'redline' : 'vanguard', 160)); w.append(el('b', '', team ? team.name : 'Draw'), el('b', '', team ? 'wins' : 'nobody wins')); r.append(w) }
      r.append(this.skip('Skip'))
    }
  }
  /** The decisive moment has been seen: who it was comes in. */
  reveal(d: Deed) { if (this.film === 'final' && !this.root.querySelector('.killer')) { this.root.classList.add('told'); this.root.append(this.killer(d, true)) } }
  close() {
    if (!this.film) return
    this.film = ''; this.root.classList.remove('on'); this.root.classList.add('out'); this.g.hud.root.classList.remove('filmed')
    this.leaving = window.setTimeout(() => { this.root.replaceChildren(); this.root.className = 'cine' }, 380)
  }
  private skip(word: string) { const s = el('div', 'skip'); s.append(this.wait = el('em'), glyph('jump', this.g.input.using === 'pad'), el('span', '', word)); return s }
  /** How long until we are back in play. */
  count(left: number) { const t = left > 0 ? `Back in ${left.toFixed(1)}` : ''; if (this.wait && this.wait.textContent !== t) this.wait.textContent = t }

  private killer(d: Deed, large: boolean) {
    const g = this.g, who = g.who.find(w => w.seat === d.by), k = el('div', `killer ${who?.team === g.team ? 'ours' : 'theirs'}`), pic = el('div', 'pic'), txt = el('div', 'txt'), how = el('p'), n = g.table().find(r => r.seat === d.by)
    pic.append(emblem(patchId(who?.look.patch ?? 0), 192))
    if (d.kind === 'kill') { const pic = el('i', 'arm'); pic.style.setProperty('--gun', `var(--gun${d.how})`); if (d.how < L.GUNS) how.append(pic); how.append(el('b', '', GUN_NAMES[d.how] ?? HOW[d.how] ?? '')); if (d.head) how.append(el('span', 'hot', 'Headshot')); if (d.far > 2 && d.how < L.GUNS) how.append(el('span', '', `${Math.round(d.far)} m`)) }
    else how.append(el('b', '', d.how === 2 ? 'Dunk' : 'Throw'), el('span', '', `+${d.how}`))
    txt.append(el('h2', '', g.name(d.by)), how)
    if (large) { const s = el('p', 'sum'); if (d.kind === 'kill') s.append(el('span', '', 'took down'), el('b', '', g.name(d.to))); if (n) s.append(el('span', '', `${n.kills} kills, ${n.deaths} deaths`)); txt.append(s) }
    else {
      const o = g.people.get(d.by)?.seen, s = el('p', 'sum'), v = g.calls.duel(d.by)
      s.append(el('span', '', 'You'), el('b', '', `${v[0]} : ${v[1]}`)); if (o?.alive && o.hp > 0) { const bar = el('s'); bar.append(el('i')); (bar.firstChild as HTMLElement).style.width = `${o.hp}%`; s.append(bar, el('span', '', `${Math.ceil(o.hp)} health left`)) }
      txt.append(s)
    }
    k.append(pic, txt); return k
  }
  private lineup() {
    const g = this.g, m = g.last!.match, fuse = g.mode === L.M_FUSE, attack = m[L.Match.attack] === g.team, box = el('div', 'intro'), txt = el('div', 'txt'), names = el('ul')
    txt.append(el('span', '', `${g.map.name}  /  ${TEAMS[g.team]?.name ?? ''}`), el('h2', '', fuse && m[L.Match.round] ? `Round ${m[L.Match.round] + 1}` : MODES[g.mode].name), el('p', '', g.warm ? 'Warm-up. The match starts when the other side is here.' : fuse ? (attack ? 'Attack. Plant at A or B.' : 'Defend A and B.') : told(MODES[g.mode].line, g.mode, g.limit)))
    for (const w of g.who.filter(w => w.team === g.team)) names.append(el('li', w.seat === g.me ? 'me' : '', w.name))
    box.append(emblem(g.team ? 'redline' : 'vanguard', 224), txt, names); return box
  }
  /** The cards below the winners. */
  winners(seats: number[]) {
    const g = this.g, t = g.table()
    this.pins = seats.map((seat, i) => {
      const w = g.who.find(x => x.seat === seat), r = t.find(x => x.seat === seat), c = el('div', `win${i ? '' : ' first'}`), n = el('div', 'nums'); c.style.setProperty('--n', `${i}`)
      if (!i) c.append(el('em', '', 'Best of the match'))
      const top = el('div', 'id'); top.append(emblem(patchId(w?.look.patch ?? 0), 128), el('b', '', w?.name ?? '')); c.append(top)
      for (const [v, name] of [[r?.kills, 'Kills'], [r?.deaths, 'Deaths'], [r?.score, 'Score']] as const) { const x = el('span'); x.append(el('b', '', `${v ?? 0}`), document.createTextNode(name)); n.append(x) }
      c.append(n); this.root.append(c); return c
    })
  }
  /** Keeps each card below its soldier. Places are what the camera sees, -1 to 1. */
  pin(at: [number, number, number][]) { at.forEach(([x], i) => { const p = this.pins[i]; if (p) p.style.setProperty('--x', `${((x * 0.5 + 0.5) * 100).toFixed(2)}vw`) }) }
  dispose() { clearTimeout(this.leaving); this.root.remove(); this.g.hud.root.classList.remove('filmed') }
}

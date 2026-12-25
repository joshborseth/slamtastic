/** What stands over the filmed moments: the black bars, the big words, and the cards of whoever they are about. The killcam comes in the middle of a match, so the HUD draws it; the rest is a part of the page. */
import { MODES, stakeOf, TEAMS, told } from '../../shared/modes.ts'
import { partNames } from '../../shared/kits.ts'
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import { GUN_NAMES } from '../gfx/guns.ts'
import type { Deed } from '../match/tape.ts'
import { emblem, patchId } from '../ui/emblems.ts'
import { again, el, HOW } from './dom.ts'
import type { KillCard } from './killcard.ts'
import { glyph } from '../ui/glyphs.ts'

export type Film = 'killcam' | 'final' | 'entrance' | 'stage'
export class Cine {
  readonly root = el('div', 'cine'); private film: Film | '' = ''; private pins: HTMLElement[] = []; private leaving = 0
  constructor(private g: Game) { g.hud.root.append(this.root) }

  open(film: Film, deed?: Deed, winner = 2) {
    const g = this.g, r = this.root; this.film = film; g.hud.filmed = film === 'entrance' ? 'at once' : 'soon'
    if (film === 'killcam') { g.hud.kill.open(this.card(deed!)); return }
    g.hud.kill.close()
    clearTimeout(this.leaving); this.pins = []
    r.replaceChildren(el('div', 'bar up'), el('div', 'bar low')); r.className = `cine at-${film}`; again(r, 'on')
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
  reveal(d: Deed) { if (this.film === 'final' && !this.root.querySelector('.killer')) { this.root.classList.add('told'); this.root.append(this.killer(d)) } }
  close() {
    if (!this.film) return
    const was = this.film; this.film = ''; this.g.hud.filmed = ''; if (was === 'killcam') { this.g.hud.kill.close(); return }
    this.root.classList.remove('on'); this.root.classList.add('out')
    this.leaving = window.setTimeout(() => { this.root.replaceChildren(); this.root.className = 'cine' }, 380)
  }
  private skip(word: string) { const s = el('div', 'skip'); s.append(glyph('jump', this.g.input.using === 'pad'), el('span', '', word)); return s }
  /** How long until we are back in play. */
  count(left: number) { this.g.hud.kill.count(left) }

  /** Who it was and how, for the killcam. */
  private card(d: Deed): KillCard {
    const g = this.g, who = g.who.find(w => w.seat === d.by), gun = d.how < L.GUNS, v = g.calls.duel(d.by)
    const hp = d.hp !== undefined ? Math.max(0, Math.ceil(d.hp)) : Math.max(0, Math.ceil(g.calls.spared))
    return { name: g.name(d.by), ours: who?.team === g.team, patch: who?.look.patch ?? 0, gun: gun ? d.how : -1, how: GUN_NAMES[d.how] ?? HOW[d.how] ?? '', hot: d.head ? 'Headshot' : '', more: d.far > 2 && gun ? [`${Math.round(d.far)} m`] : [], duel: `${v[0]} : ${v[1]}`, hp, parts: gun && d.kit ? partNames(d.how, d.kit).join(', ') : '' }
  }
  private killer(d: Deed) {
    const g = this.g, who = g.who.find(w => w.seat === d.by), k = el('div', `killer ${who?.team === g.team ? 'ours' : 'theirs'}`), pic = el('div', 'pic'), txt = el('div', 'txt'), how = el('p'), n = g.table().find(r => r.seat === d.by), s = el('p', 'sum')
    pic.append(emblem(patchId(who?.look.patch ?? 0), 192))
    if (d.kind === 'kill') { const pic = el('i', 'arm'); pic.style.setProperty('--gun', `var(--gun${d.how})`); if (d.how < L.GUNS) how.append(pic); how.append(el('b', '', GUN_NAMES[d.how] ?? HOW[d.how] ?? '')); if (d.head) how.append(el('span', 'hot', 'Headshot')); if (d.far > 2 && d.how < L.GUNS) how.append(el('span', '', `${Math.round(d.far)} m`)) }
    else how.append(el('b', '', d.how === 2 ? 'Dunk' : 'Throw'), el('span', '', `+${d.how}`))
    if (d.kind === 'kill') s.append(el('span', '', 'took down'), el('b', '', g.name(d.to))); if (n) s.append(el('span', '', `${n.kills} kills, ${n.deaths} deaths`))
    txt.append(el('h2', '', g.name(d.by)), how, s); k.append(pic, txt); return k
  }
  private lineup() {
    const g = this.g, m = g.last!.match, fuse = g.mode === L.M_FUSE, attack = m[L.Match.attack] === g.team, box = el('div', 'intro'), txt = el('div', 'txt'), names = el('ul')
    const score = [m[L.Match.score_a], m[L.Match.score_b]], stake = g.warm ? '' : stakeOf(g.mode, score[g.team], score[1 - g.team], m[L.Match.limit], !!m[L.Match.overtime])
    const kicker = stake === 'final' ? 'Final round' : stake ? 'Match point' : ''
    const head = stake === 'final' ? 'Final round' : fuse && m[L.Match.round] ? `Round ${m[L.Match.round] + 1}` : MODES[g.mode].name
    txt.append(el('span', '', `${g.map.name}  /  ${TEAMS[g.team]?.name ?? ''}${kicker && head !== kicker ? `  /  ${kicker}` : ''}`), el('h2', '', head), el('p', '', g.warm ? 'Warm-up. The match starts when the other side is here.' : fuse ? (attack ? 'Attack. Plant at A or B.' : 'Defend A and B.') : told(MODES[g.mode].line, g.mode, g.limit)))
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
  dispose() { clearTimeout(this.leaving); this.root.remove(); this.g.hud.filmed = '' }
}

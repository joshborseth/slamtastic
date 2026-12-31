/** What stands over the filmed moments: the black bars, the big words, and the cards of whoever they are about. The killcam comes in the middle of a match, so the HUD draws it; the rest is a part of the page. */
import { className } from '../../shared/classes.ts'
import { inRounds, MODES, stakeOf, told } from '../../shared/modes.ts'
import { rankName } from '../../shared/ranks.ts'
import { partNames } from '../../shared/kits.ts'
import * as L from '../../shared/layout.ts'
import type { Game } from '../game.ts'
import { GUN_NAMES } from '../gfx/guns.ts'
import type { Deed, Play } from '../match/tape.ts'
import { sides } from '../settings.ts'
import { patch, sign, wide } from '../ui/card.ts'
import { badge } from '../ui/ranks.ts'
import { again, el, HOW } from './dom.ts'
import type { KillCard } from './killcard.ts'
import { glyph } from '../ui/glyphs.ts'

export type Film = 'killcam' | 'final' | 'play' | 'rows' | 'entrance' | 'stage'
/** A name that is set smaller if it is long, never cut off. */
const named = (name: string) => { const b = el('b', '', name); b.style.setProperty('--w', `${wide(name)}`); return b }
/** What each deed is called in a sentence. */
const DEEDS: Record<Deed['kind'], string> = { kill: 'kill', score: 'goal', safe: 'defuse' }
export class Cine {
  readonly root = el('div', 'cine'); private film: Film | '' = ''; private pins: HTMLElement[] = []; private leaving = 0
  constructor(private g: Game) { g.hud.root.append(this.root) }
  /** Draws the emblems and divisions of everybody and the signs of both teams, one at a time, before there is anybody to show. */
  *ahead() {
    const g = this.g
    for (const n of new Set(g.who.map(w => w.look.patch))) for (const size of [128, 192]) { patch(n, size, ''); yield }
    if (g.kind === 'ranked') for (const w of g.who) { badge(w.sr ?? null, 44); yield }
    for (const i of [0, 1]) { sign(g.teams[i].crest, 160, sides()[i === g.team ? 0 : 1]); yield }
    sign(g.teams[g.team].crest, 224, sides()[0])
  }

  open(film: Film, deed?: Deed, winner = 2, play?: Play) {
    const g = this.g, r = this.root; this.film = film; g.hud.filmed = film === 'entrance' || film === 'rows' ? 'at once' : 'soon'
    if (film === 'killcam') { g.hud.kill.open(this.card(deed!)); return }
    g.hud.kill.close()
    clearTimeout(this.leaving); this.pins = []
    // The side this is about as the reader sees it, like the vests of those on the picture: 0 is their own, 2 nobody's.
    const side = winner > 1 ? 2 : g.team === 1 ? 1 - winner : winner; r.dataset.side = `${side}`
    r.replaceChildren(el('div', 'bar up'), el('div', 'bar low')); r.className = `cine at-${film === 'play' ? 'final' : film}`; again(r, 'on'); g.hud.root.classList.toggle('rows', film === 'rows')
    if (film === 'final') { const w = el('div', 'word'); w.append(el('b', '', deed!.kind === 'kill' && g.settled ? 'Final' : (g.winner >= 0 ? g.winner : g.last!.match[L.Match.winner]) < 2 && g.tape.wins(deed!) ? 'Winning' : 'Last'), el('b', '', DEEDS[deed!.kind])); r.append(w); if (g.over) r.append(this.skip('Skip')) }
    if (film === 'play') { const w = el('div', 'word'); w.append(el('b', '', 'Best'), el('b', '', 'play')); r.append(w, this.killer(deed!, play), this.skip('Skip')) }
    if (film === 'entrance') r.append(this.lineup())
    if (film === 'rows') { const w = el('div', 'word'); w.append(sign(g.teams[winner].crest, 160, sides()[side]), el('b', '', g.teams[winner].name), el('span', '', winner === g.team ? this.orders() : `${MODES[g.mode].name}  /  ${g.map.name}`)); r.append(w) }
    if (film === 'stage') {
      // Large below the face while the camera is close, then small in the bar above, clear of raised arms and guns.
      const team = winner > 1 ? null : g.teams[winner]
      for (const c of ['word', 'word small']) { const w = el('div', c); if (team) w.append(sign(g.teams[winner].crest, 160, sides()[side])); w.append(el('b', '', team ? team.name : 'Draw'), el('b', '', team ? 'wins' : 'nobody wins')); r.append(w) }
      r.append(this.skip('Skip'))
    }
  }
  /** The decisive moment has been seen: who it was comes in. */
  reveal(d: Deed) { if (this.film === 'final' && !this.root.querySelector('.killer')) { this.root.classList.add('told'); this.root.append(this.killer(d)) } }
  close() {
    if (!this.film) return
    const was = this.film; this.film = ''; this.g.hud.filmed = ''; if (was === 'killcam') { this.g.hud.kill.close(); return }
    this.root.classList.remove('on'); this.root.classList.add('out'); this.g.hud.root.classList.remove('rows')
    this.leaving = window.setTimeout(() => { this.root.replaceChildren(); this.root.className = 'cine' }, 380)
  }
  private skip(word: string) { const s = el('div', 'skip'); s.append(glyph('jump', this.g.input.using === 'pad'), el('span', '', word)); return s }
  /** How long until we are back in play. */
  count(left: number) { this.g.hud.kill.count(left) }

  /** Who it was and how, for the killcam. */
  private card(d: Deed): KillCard {
    const g = this.g, who = g.who.find(w => w.seat === d.by), gun = d.how <= L.BENNY, v = g.calls.duel(d.by)
    return { name: g.name(d.by), ours: who?.team === g.team, patch: who?.look.patch ?? 0, gun: gun ? d.how : -1, how: GUN_NAMES[d.how] ?? HOW[d.how] ?? '', hot: d.head ? 'Headshot' : '', more: d.far > 2 && gun ? [`${Math.round(d.far)} m`] : [], duel: `${v[0]} : ${v[1]}`, hp: Math.max(0, Math.ceil(d.hp ?? 0)), parts: gun && d.kit ? partNames(d.how, d.kit).join(', ') : '' }
  }
  private killer(d: Deed, play?: Play) {
    const g = this.g, who = g.who.find(w => w.seat === d.by), k = el('div', `killer ${who?.team === g.team ? 'ours' : 'theirs'}`), pic = el('div', 'pic'), txt = el('div', 'txt'), how = el('p'), n = g.table().find(r => r.seat === d.by), s = el('p', 'sum')
    pic.append(patch(who?.look.patch ?? 0, 192, ''))
    if (d.kind === 'kill') { const pic = el('i', 'arm'); pic.style.setProperty('--gun', `var(--gun${d.how})`); if (d.how <= L.BENNY) how.append(pic); how.append(el('b', '', GUN_NAMES[d.how] ?? HOW[d.how] ?? '')); if (d.head) how.append(el('span', 'hot', 'Headshot')); if (d.far > 2 && d.how <= L.BENNY) how.append(el('span', '', `${Math.round(d.far)} m`)) }
    else how.append(el('b', '', d.kind === 'safe' ? 'Defused the bomb' : 'Goal'))
    if (play) { const { deeds } = play, kills = deeds.filter(x => x.kind === 'kill').length; s.append(el('b', '', `${kills} ${kills === 1 ? 'kill' : 'kills'}${kills < deeds.length ? ` and a ${DEEDS[deeds.find(x => x.kind !== 'kill')!.kind]}` : ''}`), el('span', '', `in ${Math.max(1, Math.round((deeds[deeds.length - 1].tick - deeds[0].tick) / 60))} s`)) }
    else if (d.kind === 'kill') s.append(el('span', '', 'took down'), el('b', '', g.name(d.to))); if (n && !play) s.append(el('span', '', `${n.kills} kills, ${n.deaths} deaths`))
    txt.append(el('h2', '', g.name(d.by)), how, s); k.append(pic, txt); return k
  }
  /** What our side has to do. */
  private orders() {
    const g = this.g, attack = g.last!.match[L.Match.attack] === g.team
    return g.warm ? 'Warm-up. The match starts when the other team is here.' : g.mode === L.M_FUSE ? (attack ? 'Attack. Plant at A or B.' : 'Defend A and B.') : inRounds(g.mode) ? (attack ? 'Attack. Take A and B.' : 'Defend A and B.') : told(MODES[g.mode].line, g.mode, g.limit)
  }
  private lineup() {
    const g = this.g, m = g.last!.match, rounds = inRounds(g.mode), box = el('div', 'intro'), txt = el('div', 'txt'), names = el('ul')
    const score = [m[L.Match.score_a], m[L.Match.score_b]], stake = g.warm ? '' : stakeOf(g.mode, score[g.team], score[1 - g.team], m[L.Match.limit], !!m[L.Match.overtime])
    const kicker = stake === 'final' ? 'Final round' : stake ? 'Match point' : ''
    const head = stake === 'final' ? 'Final round' : rounds && m[L.Match.round] ? `Round ${m[L.Match.round] + 1}` : MODES[g.meant].name
    txt.append(el('span', '', `${g.map.name}  /  ${g.teams[g.team]?.name ?? ''}${kicker && head !== kicker ? `  /  ${kicker}` : ''}`), el('h2', '', head), el('p', '', this.orders()))
    for (const w of g.who.filter(w => w.team === g.team)) names.append(el('li', w.seat === g.me ? 'me' : '', w.name))
    box.append(sign(g.teams[g.team].crest, 224, sides()[0]), txt, names); return box
  }
  /** The cards below a side before the match: the name, the division, and what they carry. Of theirs nobody knows more than the gun. */
  squad(seats: number[]) {
    const g = this.g, ranked = g.kind === 'ranked'
    this.pins = seats.map((seat, i) => {
      const w = g.who.find(x => x.seat === seat), c = el('div', `win rowed ${seat === g.me ? 'me' : ''}`), top = el('div', 'id'), low = el('div', 'arms'), pic = el('i', 'arm'); c.style.setProperty('--n', `${i}`)
      top.append(ranked ? badge(w?.sr ?? null, 44) : patch(w?.look.patch ?? 0, 128, '')); const who = el('div'); who.append(named(w?.name ?? '')); if (ranked) who.append(el('span', '', w?.sr ? rankName(w.sr) : 'Placement matches')); top.append(who)
      pic.style.setProperty('--gun', `var(--gun${w?.gun ?? 0})`); low.append(pic, el('span', '', w?.load ? className({ name: '', ...w.load }) : GUN_NAMES[w?.gun ?? 0])); c.append(top, low); this.root.append(c); return c
    })
  }
  /** The cards below the winners. */
  winners(seats: number[]) {
    const g = this.g, t = g.table()
    this.pins = seats.map((seat, i) => {
      const w = g.who.find(x => x.seat === seat), r = t.find(x => x.seat === seat), c = el('div', `win${i ? '' : ' first'}`), n = el('div', 'nums'); c.style.setProperty('--n', `${i}`)
      if (!i) c.append(el('em', '', 'MVP'))
      const top = el('div', 'id'); top.append(patch(w?.look.patch ?? 0, 128, ''), named(w?.name ?? '')); c.append(top)
      for (const [v, name] of [[r?.kills, 'Kills'], [r?.deaths, 'Deaths'], [r?.score, 'Score']] as const) { const x = el('span'); x.append(el('b', '', `${v ?? 0}`), document.createTextNode(name)); n.append(x) }
      c.append(n); this.root.append(c); return c
    })
  }
  /** Keeps each card below its soldier. Places are what the camera sees, -1 to 1. */
  pin(at: [number, number, number][]) { at.forEach(([x], i) => { const p = this.pins[i]; if (p) p.style.setProperty('--x', `${((x * 0.5 + 0.5) * 100).toFixed(2)}vw`) }) }
  dispose() { clearTimeout(this.leaving); this.root.remove(); this.g.hud.root.classList.remove('rows'); this.g.hud.filmed = '' }
}

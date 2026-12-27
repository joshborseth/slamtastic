/** Under a film: the line of time with everything that happened on it, how fast it goes, who is seen from where, notes for one's own team, and a clip of it to keep. */
import * as L from '../../shared/layout.ts'
import { TICK } from '../../shared/net.ts'
import { inRounds } from '../../shared/modes.ts'
import type { Film } from '../../shared/film.ts'
import { h, write } from '../ui/kit.ts'
import { Clip, clipKind } from './clip.ts'
import { SPEEDS, type Booth } from './booth.ts'
import { COLOURS } from './notes.ts'
import type { Mark, MarkKind } from './stats.ts'
import type { Kind } from './views.ts'

/** What one leaps to with a key. Single kills are too many for that. Then how many seconds before a moment or a death one lands, and the seat of a note, which has none. */
const BIG = new Set<MarkKind>(['many', 'plant', 'safe', 'boom', 'cap', 'goal', 'round', 'over']), LEAD = 2.5, FALL = 4, NOTE = 98, /** As long as it takes to fade in theater.css, in ms. */ FADE = 220
const clock = (s: number) => { const n = Math.max(0, Math.floor(s)); return `${Math.floor(n / 60)}:${`${n % 60}`.padStart(2, '0')}` }, fast = (s: number) => (s < 1 ? `1/${Math.round(1 / s)}` : `${s}×`)
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`, PLAY = svg('M5 3 21 12 5 21z'), HALT = svg('M5 3h5v18H5zM14 3h5v18h-5z'), BACK = svg('M3 4h3v16H3zM21 4v16L7 12z'), NEXT = svg('M18 4h3v16h-3zM3 4l14 8L3 20z')
export class Deck {
  readonly root: HTMLElement; private line: HTMLElement; private head = h('i', { class: 'head' }); private cut = h('i', { class: 'cut-out', hidden: true }); private tip = h('span', { class: 'tip', hidden: true }); private when = h('b'); private playing: HTMLElement; private speeds: HTMLButtonElement[]; private views: [Kind, HTMLButtonElement][]; private auto: HTMLButtonElement
  private save: HTMLButtonElement; private told = h('span', { class: 'told' }); private pad: HTMLElement; private list = h('div', { class: 'list' }); private words: HTMLInputElement; private penned = ''
  private from = -1; private till = -1; private clip: Clip | null = null; private over = false; private pulled = false; private shown = true; private turned = 0; private many: number; private high = 0; private sizes = new ResizeObserver(() => { this.high = innerHeight - this.root.getBoundingClientRect().top + 8 })
  constructor(private b: Booth, private film: Film, private about: { leave: () => void; link: () => void; toast: (s: string) => void }) {
    const btn = (text: string, title: string, go: () => void, cls = '') => h('button', { type: 'button', class: `dk ${cls}`, title, onclick: e => { go(); (e.currentTarget as HTMLElement).blur() } }, text), sign = (art: string, title: string, go: () => void, cls = '') => { const e = btn('', title, go, `sign ${cls}`); e.innerHTML = art; return e }, { first } = b.reel; this.many = film.steps
    const near = [...b.stats.marks].sort((x, y) => x.tick - y.tick), at = (tick: number) => ((tick - first) / this.many) * 100
    const { front } = b.g; this.line = h('div', { class: 'time' }, this.parts(), this.lead(), ...near.filter(m => m.kind !== 'hill' && m.kind !== 'round' && m.kind !== 'over').map(m => h('i', { class: `mk ${m.kind} ${m.team > 1 ? '' : m.team === front ? 'ours' : 'theirs'}`, style: `left:${at(m.tick)}%` })), this.cut, this.head, this.tip)
    // Dragged along the line, the match follows.
    const place = (e: PointerEvent) => { const r = this.line.getBoundingClientRect(); return first + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (this.many - 1) }
    const say = (e: PointerEvent) => {
      const t = place(e), r = this.line.getBoundingClientRect(), m = near.reduce<Mark | null>((o, x) => (Math.abs(x.tick - t) < (o ? Math.abs(o.tick - t) : (this.many * 6) / r.width) ? x : o), null), x = e.clientX - r.left
      this.tip.hidden = false; write(this.tip, `${clock((t - first) * TICK)}${m ? `  ${m.text}` : ''}`); this.tip.style.left = `${Math.min(r.width - this.tip.offsetWidth / 2, Math.max(this.tip.offsetWidth / 2, x))}px`
    }
    this.line.onpointerdown = e => { this.pulled = true; this.line.setPointerCapture(e.pointerId); b.leap(place(e)); say(e) }; this.line.onpointermove = e => { say(e); if (this.pulled) b.leap(place(e)) }; this.line.onpointerup = () => { this.pulled = false }; this.line.onpointerleave = () => { this.tip.hidden = true }
    this.playing = sign(HALT, 'Play or pause (Space)', () => { b.running = !b.running }, 'big'); this.speeds = SPEEDS.map(s => btn(fast(s), `Speed ${fast(s)} (arrows up and down)`, () => { b.speed = s }))
    this.views = ([['eyes', 'First person'], ['shoulder', 'Third person'], ['free', 'Free camera'], ['above', 'Overhead']] as [Kind, string][]).map(([k, n]) => [k, btn(n, { eyes: 'V', shoulder: 'V', free: 'F: fly with WASD, click to look with the mouse', above: 'M', spot: '' }[k], () => b.take(k))]); this.auto = btn('Director', 'Picks the camera for you (G)', () => b.direct())
    this.save = btn('Save clip', 'Saves the part from In to Out as a video (K)', () => this.shoot()); if (!clipKind()) this.save.hidden = true
    this.words = h('input', { type: 'text', placeholder: 'What should your team see?', maxLength: 80, oninput: () => { const n = b.notes!.now; if (n) b.notes!.say(n, this.words.value) } })
    this.pad = h('div', { class: 'pad', hidden: true }, h('header', {}, h('h3', {}, 'Notes'), ...COLOURS.map((c, i) => { const e = btn('', 'Color', () => { b.notes!.colour = c; for (const x of this.pad.querySelectorAll('.ink')) x.classList.toggle('on', x === e) }, `ink ${i ? '' : 'on'}`); e.style.setProperty('--c', `#${c.toString(16).padStart(6, '0')}`); return e }), btn('Undo', 'Removes the last line', () => b.notes!.back())), h('p', {}, 'Draw on the map. A note shows for eight seconds from this point of the film.'), this.words, this.list)
    this.root = h('div', { class: 'deck' }, this.pad, this.told, this.line, h('div', { class: 'keys' }, sign(BACK, 'Previous moment (Shift+Tab)', () => this.moment(-1)), this.playing, sign(NEXT, 'Next moment (Tab)', () => this.moment(1)), btn('Next death', 'Of whoever you look at (Y, with Shift the one before)', () => this.death(1)), h('span', { class: 'when' }, this.when, ` / ${clock(film.seconds)}`), h('nav', {}, ...this.speeds), h('span', { class: 'gap' }),
      h('nav', {}, ...this.views.map(v => v[1]), this.auto), h('nav', {}, btn('Notes', 'Draw on the map for your team (J)', () => this.note()), btn('In', 'Clip starts here ([)', () => this.mark(0)), btn('Out', 'Clip ends here (])', () => this.mark(1)), this.save, btn('Copy link', 'A link to this moment', about.link)), btn('Leave', 'Back to the list (Escape)', about.leave)))
    this.root.onpointerenter = () => { this.over = true }; this.root.onpointerleave = () => { this.over = false }; document.body.append(this.root); this.sizes.observe(this.root)
    if (b.notes) { b.notes.onChange = () => this.tell(); b.notes.onError = about.toast }
  }
  /** Hills or rounds as fields along the line, in the colour of whoever took more there. */
  private parts() {
    const { film, b } = this, { first } = b.reel, rounds = inRounds(film.head.mode), marks = b.stats.marks.filter(m => m.kind === (rounds ? 'round' : 'hill')), box = h('div', { class: 'parts' }), begin = b.stats.marks.find(m => m.kind === 'round')?.tick ?? first
    const list = rounds ? marks.map(m => ({ at: m.tick, text: m.text })) : film.head.mode === L.M_ZONE ? [{ at: begin, text: b.g.map.zones[film.word(begin - first, 'zone')] ?? '' }, ...marks.map(m => ({ at: m.tick, text: m.text }))] : []
    list.forEach((p, i) => {
      const from = p.at - first, to = i + 1 < list.length ? list[i + 1].at - first - 1 : film.steps - 1, won = ([0, 1] as const).map(t => film.word(to, t ? 'score_b' : 'score_a') - film.word(from, t ? 'score_b' : 'score_a')), team = won[0] === won[1] ? '' : won[b.g.front] > won[1 - b.g.front] ? 'ours' : 'theirs'
      box.append(h('span', { class: team, style: `left:${(from / this.many) * 100}%;width:${((to - from) / this.many) * 100}%` }, h('em', {}, rounds ? p.text.replace('Round ', '') : p.text)))
    }); return box
  }
  /** Who was ahead, and by how much, over the whole match. */
  private lead() {
    const { film } = this, first = this.b.g.front ? -1 : 1, n = 240, l = Array.from({ length: n + 1 }, (_, i) => { const s = Math.min(film.steps - 1, Math.round((i / n) * film.steps)); return (film.word(s, 'score_a') - film.word(s, 'score_b')) * first }), most = Math.max(1, ...l.map(Math.abs)), box = h('div', { class: 'lead' })
    const way = (sign: number) => `M0 20${l.map((v, i) => `L${(i / n) * 1000} ${20 - (Math.max(0, v * sign) * sign * 19) / most}`).join('')}L1000 20Z`; box.innerHTML = `<svg viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true"><path class="ours" d="${way(1)}"/><path class="theirs" d="${way(-1)}"/></svg>`; return box
  }
  /** Leaps to a moment, a little before it happens, so that one sees how it came about. What a coach drew is one as well. */
  moment(d: number) {
    const { b } = this, { first } = b.reel, drawn = b.notes?.list.map(n => ({ at: first + n.from * 60 + 20, seat: NOTE, text: n.text || 'Note' })) ?? []
    const l = [...drawn, ...b.stats.marks.filter(m => BIG.has(m.kind)).map(m => ({ at: Math.max(first, m.tick - (m.kind === 'round' ? 0 : LEAD * 60 * (m.kind === 'many' ? 2 : 1))), seat: m.seat, text: m.text }))].sort((x, y) => x.at - y.at), to = d > 0 ? l.find(x => x.at > b.tick + 30) : l.findLast(x => x.at < b.tick - 90)
    if (!to) return; b.leap(to.at); if (to.seat === NOTE) b.take('above'); else if (to.seat < L.SEATS && !b.auto) b.follow(to.seat); write(this.told, to.text)
  }
  /** The next time whoever one looks at falls, from a few seconds before. */
  death(d: number) {
    const { b } = this, k = b.stats.death(b.seat, b.tick + FALL * 60 + (d > 0 ? 30 : -90), d); if (!k) { write(this.told, d > 0 ? 'No more deaths' : 'No death before this'); return }
    b.leap(Math.max(b.reel.first, k.tick - FALL * 60)); b.follow(k.to); write(this.told, k.foe ? `${b.g.name(k.to)}, killed by ${b.g.name(k.by)}` : `${b.g.name(k.to)}, not killed by an enemy`)
  }
  mark(end: 0 | 1) { const { b } = this; if (end) this.till = b.tick; else this.from = b.tick; if (this.till >= 0 && this.from >= 0 && this.till < this.from + 20) { if (end) this.from = -1; else this.till = -1 } this.paint() }
  private paint() { const { b, many } = this, { first } = b.reel, a = this.from < 0 ? this.till : this.from, z = this.till < 0 ? this.from : this.till; this.cut.hidden = a < 0; this.cut.style.left = `${((a - first) / many) * 100}%`; this.cut.style.width = `${Math.max(0.15, ((z - a) / many) * 100)}%` }
  /** Films what lies between the marks, as it is shown now. Without marks that is the last ten seconds. */
  shoot() {
    const { b, about } = this; if (this.clip || this.early) { void this.end(); return } if (!clipKind()) { about.toast('This browser cannot save clips.'); return }
    if (this.from < 0 || this.till < 0) { this.till = b.tick; this.from = Math.max(b.reel.first, b.tick - 600); this.paint() }
    // It runs up to the mark, so that the director has found somebody and nothing of the view before is on the first picture.
    b.leap(this.from - 45); b.running = true; b.keys.still = 99; this.early = true; this.root.classList.add('filming'); write(this.save, 'Stop')
  }
  private early = false
  private async end() {
    const { clip, b } = this; this.clip = null; this.early = b.running = false; write(this.save, 'Save clip'); this.root.classList.remove('filming'); if (!clip) return; const { map } = this.film.head
    try { const mb = await clip.save(`slamtastic-${map}-${clock((this.from - b.reel.first) * TICK).replace(':', 'm')}s`); this.about.toast(`Clip saved, ${mb.toFixed(mb < 10 ? 1 : 0)} MB.`) } catch (e) { this.about.toast((e as Error).message) }
  }

  // ---- Notes ----
  note(on = !!this.pad.hidden) { const { b } = this, n = b.notes; if (!n) return; this.pad.hidden = !on; n.drawing = on; n.now = null; if (on) { b.take('above'); this.tell() } }
  private tell() {
    const n = this.b.notes!, { first } = this.b.reel, key = JSON.stringify([n.list.map(x => [x.from, x.text]), n.now?.from, n.team]); if (document.activeElement !== this.words) this.words.value = n.now?.text ?? ''; this.words.disabled = !n.now; if (key === this.penned) return; this.penned = key
    this.list.replaceChildren(...n.list.map(x => h('div', { class: x === n.now ? 'on' : '' }, h('button', { type: 'button', onclick: () => { this.b.leap(first + x.from * 60 + 20); this.b.running = false; n.now = x; this.b.take('above'); this.penned = ''; this.tell() } }, h('b', {}, clock(x.from)), h('span', {}, x.text || `${x.lines.length} line${x.lines.length === 1 ? '' : 's'}`)), h('button', { type: 'button', class: 'x', label: 'Delete this note', onclick: () => n.drop(x) }, '×'))),
      ...(n.team < 0 ? [h('p', {}, 'Only those who played or watched this match can keep notes. These last until you leave.')] : n.team < 2 ? [h('p', {}, `Only ${this.b.g.teams[n.team].name} can see these.`)] : [h('p', {}, 'Only you can see these.'), ...(n.list.length ? this.b.g.teams.map((t, i) => h('button', { type: 'button', class: 'send', onclick: () => void n.send(i).then(() => this.about.toast(`${t.name} can see your notes in this film now.`), (e: Error) => this.about.toast(e.message)) }, `Send to ${t.name}`)) : [])]))
  }

  /** The answer is how much of the lower edge it takes, from 0 to 1 of its height. */
  frame() {
    const { b } = this, { first } = b.reel, on = b.keys.on && !b.keys.locked && !this.clip && !this.early && (this.over || this.pulled || !this.pad.hidden || !b.running || b.keys.still < 2.6)
    if (this.early && b.running && b.tick >= this.from) { this.early = false; this.clip = new Clip(b.g.view.renderer.domElement, b.g.sound.tap()) }
    if ((this.clip && b.tick >= this.till) || ((this.clip || this.early) && !(b.running && b.keys.on))) void this.end()
    if (on !== this.shown) { this.shown = on; this.turned = performance.now(); this.root.classList.toggle('off', !on) } this.root.hidden = !b.keys.on
    const at = ((b.tick - first) / this.many) * 100; this.head.style.left = `${at}%`; write(this.when, clock((b.tick - first) * TICK)); if (this.playing.dataset.on !== `${b.running}`) { this.playing.dataset.on = `${b.running}`; this.playing.innerHTML = b.running ? HALT : PLAY }
    this.speeds.forEach((e, i) => e.classList.toggle('on', SPEEDS[i] === b.speed)); for (const [k, e] of this.views) e.classList.toggle('on', !b.auto && b.views.kind === k); this.auto.classList.toggle('on', b.auto)
    // What stands above it comes down once it has faded, and not into it. A clip has it below from the first picture on.
    return on || (!this.clip && performance.now() - this.turned < FADE) ? this.high : 0
  }
  dispose() { this.sizes.disconnect(); this.clip?.drop(); this.root.remove() }
}

/** The caster's booth: shows a match that somebody else plays, live or from its film, from anywhere and at any speed. `Game` hands it the picture whenever nobody sits in our seat. */
import type { Film } from '../../shared/film.ts'
import * as L from '../../shared/layout.ts'
import { TICK, type Snapshot } from '../../shared/net.ts'
import type { Game } from '../game.ts'
import { LIGHT } from '../gfx/sides.ts'
import type { PadButton } from '../input.ts'
import { clamp, floats, mix } from '../match/util.ts'
import { Auto } from './auto.ts'
import { Deck } from './deck.ts'
import { Keys } from './keys.ts'
import { Notes } from './notes.ts'
import { FilmReel, LiveReel, type Reel } from './reel.ts'
import { inOrder } from './show/front.ts'
import { Show } from './show.ts'
import { kept, keep, placesOf, type Place } from './spots.ts'
import { Stats } from './stats.ts'
import { Tracks } from './tracks.ts'
import { Views, type Kind } from './views.ts'
import { Xray } from './xray.ts'

export const SPEEDS = [0.125, 0.25, 0.5, 1, 2, 4] as const
/** So long before a moment a leap lands, so that everybody has time to stand as they stood. In steps. */
const SETTLE = 14
/** A match that goes on is shown to a caster so many steps late: whoever directs has to know where the next fight will be before it begins. */
const LATE = 150
/** In rounds a coach stays with whoever fell for so many seconds, and then goes on to the next who stands. */
const STAY = 3
/** What a coach has keys and buttons for: nothing that shows more than their side knows. */
const COACH = new Set(['Escape', 'KeyV', 'KeyU', 'KeyB', 'KeyH', 'KeyT', 'KeyZ', 'KeyX']), COACH_PAD = new Set<PadButton>(['start', 'a', 'lb', 'rb'])
/** The chart draws so many seconds of everybody's way, and more of it from above. */
const WAY = 3.5, LONG_WAY = 9
export class Booth {
  readonly reel: Reel; readonly live: LiveReel | null
  readonly keys: Keys; readonly views: Views; readonly xray: Xray
  readonly stats: Stats; readonly tracks: Tracks; readonly show: Show; private director: Auto
  /** Under a film only: its line of time, and what the team has drawn on the map. */
  deck: Deck | null = null; readonly notes: Notes | null
  /** Whether it finds the fight by itself. */
  auto = false
  /** The step that is shown, how fast time goes, and whether it goes at all. */
  tick = 0; speed = 1; running = true
  /** The places to look from on this map: what was found, then the caster's own. */
  places: Place[] = []
  /** Opens the page that lies over a match. */
  onMenu = () => {}
  /** An instant replay runs: where it will end, and what goes on after it. */
  again: { from: number; till: number; speed: number; running: boolean; /** When time is to thicken, for one the director shows. */ at?: number; /** Whom we were with. */ seat?: number } | null = null
  private next = 0; private began = false
  /** `id` is what the film is called, `start` the second it begins at and whom it begins with. */
  constructor(readonly g: Game, readonly film: Film | null, id = '', private start?: { at: number; seat: number }) {
    this.notes = film ? new Notes(id) : null; void this.notes?.load()
    this.live = film ? null : new LiveReel(); this.reel = this.live ?? new FilmReel(film!)
    this.keys = new Keys(g.view.renderer.domElement); this.views = new Views(g, this.keys); this.xray = new Xray(g.view); if (g.coach) this.xray.on = false
    this.keys.onKey = (c, shift) => this.key(c, shift); this.keys.onPad = b => this.button(b)
    if (film) { this.tick = this.next = this.reel.first; g.last = this.reel.at(this.tick) }
    this.stats = new Stats(s => g.side(s), s => g.name(s), g.map, g.mode); this.tracks = film ? Tracks.of(film) : new Tracks(); this.show = new Show(g, this.stats); this.director = new Auto(this.stats, i => this.places[i])
    if (film) { g.who = film.who(0); for (const t of this.reel.between(this.reel.first - 1, this.reel.last)) { const at = t.tick - this.reel.first, { a } = t.e; g.who = film.who(at); this.stats.heard(t, t.e.kind === L.E_KILL && a < L.SEATS && film.here(at, a) ? [film.one(at, a, 'x'), film.one(at, a, 'z')] : null) } g.who = film.who(0) }
  }
  /** Lays the line of time under a film. */
  open(about: ConstructorParameters<typeof Deck>[2]) {
    if (!this.film) return; this.deck = new Deck(this, this.film, about); const c = this.g.view.renderer.domElement, n = this.notes!, to = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return this.views.ground(e.clientX - r.left, e.clientY - r.top, r.width, r.height) }, o = { signal: this.off.signal }, draws = () => this.keys.on && n.drawing && this.views.kind === 'above'
    c.addEventListener('pointerdown', e => { if (!draws() || e.button) return; c.setPointerCapture(e.pointerId); this.running = false; n.from((this.tick - this.reel.first) * TICK, ...to(e)) }, o); c.addEventListener('pointermove', e => { if (draws()) n.to(...to(e)) }, o); c.addEventListener('pointerup', () => { if (draws()) n.end() }, o)
  }
  private off = new AbortController()
  /** Behind the loading screen. */
  ready() {
    const { view } = this.g, hud = view.over; this.over = hud; view.over = r => { this.xray.draw(r, this.g.people.all.values(), this.views.hidden, this.g.front); hud?.(r) }
    this.places = [...placesOf(this.g.map, this.g.mode, this.g.cast), ...kept(this.g.map.id)]
  }
  private over: Game['view']['over'] = null
  heard(s: Snapshot, raw: ArrayBuffer) {
    const l = this.live!; if (l.last >= 0 && s.tick !== l.last + 1) { this.stats.clear(); this.tracks.clear(); this.show.clear(); this.again = null; this.began = false }
    l.add(s, raw); this.tracks.add(s); for (const e of s.events) { const by = s.seen.find(x => x.seat === e.a); this.stats.heard({ tick: s.tick, e }, by ? [by.x, by.z] : null) }
  }

  // ---- Who is there ----
  /** Everybody in the order of the number keys: first one side, then the other. A coach has only their own. */
  get order() { const { who, front, coach } = this.g; return inOrder(coach ? who.filter(w => w.team === front) : who, front).map(w => w.seat) }
  get seat() { return this.views.seat }
  follow(seat: number, kind: Kind = this.views.kind === 'shoulder' ? 'shoulder' : 'eyes') { this.auto = false; this.views.take(kind, seat) }
  take(kind: Kind) { this.auto = false; this.views.take(kind) }
  /** Has somebody find the fight, or no longer. */
  direct(on = !this.auto) { this.auto = on; if (on) this.director.start(this.views.kind === 'eyes' ? this.seat : -1) }
  /** Whoever comes next in the order and is up. */
  step(d: number) {
    const l = this.order, i = l.indexOf(this.seat); if (!l.length) return
    for (let k = 1; k <= l.length; k++) { const s = l[(i + d * k + l.length * 2) % l.length]; if (this.g.last?.seen.some(x => x.seat === s && x.alive)) return this.follow(s, this.views.kind === 'free' || this.views.kind === 'spot' ? this.views.kind : undefined) }
  }
  stand(i: number) { const p = this.places[i]; if (p) { this.auto = false; this.views.stand(p) } }
  /** Keeps where the camera is now as a place of the caster's own. */
  keep() { const own = this.places.filter(p => p.own), p = this.views.here(`Place ${own.length + 1}`); this.places.push(p); keep(this.g.map.id, [...own, p]) }

  // ---- Time ----
  private get late() { return this.g.coach ? 0 : LATE }
  get end() { return this.live ? Math.max(this.reel.first, this.g.tick - this.late) : this.reel.last }
  /** Goes to a step. What lies between here and there is not told. */
  seek(tick: number) {
    const g = this.g, to = clamp(tick, this.reel.first, this.reel.last), from = Math.max(this.reel.first, to - SETTLE); this.cast(to)
    const first = this.reel.at(from); g.people.cut(first); g.people.hush = true
    for (let i = 1; i <= 7; i++) { const t = mix(from, to, i / 7); g.people.show(this.around(t), t, (SETTLE / 7) * TICK, -1, false) }
    g.people.hush = false; this.tick = to; this.next = to; g.last = this.reel.at(to); g.fx.cut(); g.view.cut = true; this.views.still()
  }
  leap(tick: number) { this.again = null; this.seek(tick) }
  skip(seconds: number) { this.leap(this.tick + seconds / TICK) }
  faster(d: number) { const i = SPEEDS.findIndex(s => s >= this.speed - 1e-6); this.speed = SPEEDS[clamp((i < 0 ? 3 : i) + d, 0, SPEEDS.length - 1)] }
  /** Ten seconds back and slowly over them, or back to the match if that is what one looks at already. */
  replay() {
    if (this.again) return this.back()
    this.show.calls.turn(() => { const from = Math.max(this.reel.first, this.tick - 10 / TICK); this.again = { from, till: this.tick, speed: this.speed, running: this.running }; this.seek(from); this.speed = 0.5; this.running = true })
  }
  private returning = false
  private back() { if (this.returning) return; this.returning = true; this.show.calls.turn(() => { const a = this.again; this.returning = false; if (!a) return; this.again = null; this.speed = a.speed; this.running = a.running; this.seek(this.live ? this.end : a.till); if (a.at !== undefined && this.auto) { this.views.take('eyes', a.seat); this.director.start(a.seat ?? -1) } }) }
  /** Between two rounds there is time to show again what decided the last one, through the eyes of whoever did it. */
  private decided(s: Snapshot) {
    const m = s.match, round = m[L.Match.round]; if (m[L.Match.phase] !== 2 || this.round === round || floats(m)[L.Match.phase_t] < 4.6 || floats(m)[L.Match.phase_t] > 5.5) return; this.round = round
    const k = this.stats.decided(this.tick, 240); if (!k) return
    this.show.calls.turn(() => { const from = Math.max(this.reel.first, k.tick - 150); this.again = { from, till: k.tick + 50, speed: this.speed, running: this.running, at: k.tick, seat: this.seat }; this.seek(from); this.running = true; this.speed = 1; this.views.take('eyes', k.by) })
  }
  private round = -1
  private around(t: number): Snapshot[] { const a = this.reel.at(t); return [a, this.reel.at(Math.floor(t) + 1)] }
  /** Whoever was there at that step is on the lists. */
  private cast(tick: number) { const w = this.reel.who(tick); if (w && w !== this.g.who) this.g.setWho(w) }
  private advance(dt: number) {
    const was = this.tick
    // The server says nothing more once a match is over, and we are a little behind.
    if (this.live && !this.again) this.tick = Math.max(this.tick, this.g.winner >= 0 ? Math.min(this.reel.last, this.tick + dt / TICK) : this.end)
    else if (this.running) this.tick = Math.min(this.reel.last, this.tick + (dt * this.speed) / TICK)
    if (this.again?.at !== undefined) this.speed = Math.abs(this.tick - this.again.at) < 14 ? 0.25 : 1
    if (this.again && this.tick >= this.again.till) this.back()
    return Math.max(0, (this.tick - was) * TICK)
  }

  // ---- Every frame ----
  frame(dt: number) {
    const { g, views, reel, keys } = this; keys.takes = views.turns; keys.poll(dt, 80 / views.across)
    if (!this.live && !keys.on) dt = 0
    if (this.live && this.live.last < 0) return
    if (!this.began) { this.began = true; const { start } = this; this.seek(this.live ? this.end : this.reel.first + (start?.at ?? 0) / TICK); this.views.take('eyes', start && start.seat >= 0 ? start.seat : this.order[0] ?? 0); if (!g.coach && (!start || start.seat < 0)) this.direct(true) }
    const gone = this.advance(dt), at = reel.at(this.tick); this.cast(this.tick); g.last = at
    if (this.live && this.auto && !this.again) this.decided(at)
    if (this.live && g.winner >= 0 && !this.done && (this.since += dt) > this.late * TICK + 6) { this.done = true; this.keys.on = false; g.finished() }
    if (this.auto && !this.again && gone > 0) { const w = this.director.frame(at, dt); if (w) { if ('place' in w) { views.seat = this.director.seat; views.stand(this.places[w.place]) } else views.take(w.kind, w.seat) } }
    if (g.coach && g.mode === L.M_FUSE && (g.people.get(this.seat)?.down ?? 0) > STAY && g.people.get(this.seat)?.man.dead) this.step(1)
    views.before()
    if (this.tick >= this.next + 1) { const till = Math.floor(this.tick); for (const t of reel.between(this.next, till)) { g.news.shown(t.e, views.hidden); this.show.heard(t, views.hidden, !!this.again) } this.next = till }
    const two = this.around(this.tick); g.people.show(two, this.tick, gone, views.hidden, false); g.things.show(at, gone, views.hidden, two, this.tick); views.before(); views.frame(gone, dt)
    const look = g.view.look; look.exposure = g.map.exposure ?? 1; look.hurt = look.dying = look.flash = look.dark = look.blur = look.gone = look.cine = look.water = look.focus = 0; look.slow = 0; look.aim = views.hidden >= 0 ? (g.people.get(this.seat)?.man.doing.ads ?? 0) : 0
    const low = (this.deck?.frame() ?? 0) * (g.view.renderer.domElement.height / innerHeight), again = this.again, way = views.kind === 'above' ? LONG_WAY : WAY
    // Behind an open page and behind the results the broadcast would show through. An empty sheet has to be painted too, or the last one stays.
    g.hud.paint((d, plan) => this.keys.on && this.show.frame(d, plan, dt, { at, tick: this.tick, seat: this.seat, kind: views.kind, hidden: views.hidden, place: views.place?.name ?? '', trails: this.tracks.rows.map((_, i) => this.tracks.trail(i, this.tick, way)), replay: again ? (this.tick - again.from) / Math.max(1, again.till - again.from) : -1, speed: this.speed, running: this.running && !g.still, auto: this.auto, live: !!this.live, behind: this.live ? (g.tick - this.tick) * TICK : 0, low, notes: this.notes, since: (this.tick - reel.first) * TICK, floor: views.floor }))
    LIGHT.value = 1; g.sound.pace = this.running ? clamp(this.speed, 0.25, 1) : 1; this.gone = gone
  }
  /** The match is over and has been looked at long enough. */
  private since = 0; done = false
  /** How much of the match went by in this frame, in seconds. */
  gone = 0

  // ---- Keys and buttons ----
  private key(c: string, shift: boolean) {
    const n = /^Digit([1-9])$/.exec(c)?.[1], v = this.views; if (this.g.coach) { if (!n && !COACH.has(c)) return; shift = false }
    if (c === 'Escape') { if (this.keys.locked) return; if (this.notes?.drawing) this.deck?.note(false); else this.onMenu(); return }
    if (n) { const i = +n - 1; if (shift) this.stand(i); else if (this.order[i] !== undefined) this.follow(this.order[i], v.kind === 'free' || v.kind === 'spot' || v.kind === 'above' ? 'eyes' : v.kind); return }
    if (c === 'KeyV') this.follow(this.seat, v.kind === 'eyes' ? 'shoulder' : 'eyes')
    else if (c === 'KeyF') this.take(v.kind === 'free' ? 'eyes' : 'free')
    else if (c === 'KeyM') this.take(v.kind === 'above' ? 'eyes' : 'above')
    else if (c === 'KeyG') this.direct(); else if (c === 'KeyU') this.show.tags = !this.show.tags; else if (c === 'KeyB') this.show.on = !this.show.on; else if (c === 'KeyH') this.show.help = !this.show.help; else if (c === 'KeyT') this.show.numbers()
    else if (c === 'KeyL') v.tied = !v.tied
    else if (c === 'KeyN') this.keep(); else if (c === 'KeyO') this.xray.on = !this.xray.on
    else if (c === 'KeyR') this.replay()
    else if (this.deck && c === 'KeyJ') this.deck.note(); else if (this.deck && c === 'KeyK') this.deck.shoot(); else if (this.deck && c === 'BracketLeft') this.deck.mark(0); else if (this.deck && c === 'BracketRight') this.deck.mark(1); else if (this.deck && c === 'Tab') this.deck.moment(shift ? -1 : 1); else if (this.deck && c === 'KeyY') this.deck.death(shift ? -1 : 1)
    else if (c === 'KeyZ') this.step(-1); else if (c === 'KeyX') this.step(1)
    else if (!this.live || this.again) {
      if (c === 'KeyP' || (c === 'Space' && v.kind !== 'free')) this.running = !this.running
      else if (c === 'ArrowLeft' || c === 'ArrowRight') { const d = c === 'ArrowLeft' ? -1 : 1; this.skip(shift ? d * 30 : d * 5) }
      else if (c === 'ArrowUp') this.faster(1); else if (c === 'ArrowDown') this.faster(-1)
      else if (c === 'Comma' || c === 'Period') { this.running = false; this.seek(Math.floor(this.tick) + (c === 'Comma' ? -1 : 1)) }
    }
  }
  private button(b: PadButton) {
    const v = this.views, film = !this.live || !!this.again, { coach } = this.g; if (coach && !COACH_PAD.has(b)) return
    if (b === 'start') this.onMenu(); else if (b === 'a') this.take(v.kind === 'eyes' ? 'shoulder' : v.kind === 'shoulder' && !coach ? 'free' : 'eyes')
    else if (b === 'y') this.take(v.kind === 'above' ? 'eyes' : 'above'); else if (b === 'x') this.replay(); else if (b === 'r3') v.tied = !v.tied; else if (b === 'back') this.direct()
    else if (b === 'rb') this.step(1); else if (b === 'lb') this.step(-1); else if (b === 'b' && film) this.running = !this.running
    // In the free camera the triggers go up and down and the left stick is for speed.
    else if (this.deck && v.kind !== 'free' && (b === 'lt' || b === 'rt')) this.deck.moment(b === 'lt' ? -1 : 1); else if (this.deck && v.kind !== 'free' && b === 'l3') this.deck.death(1)
    else if (film && (b === 'left' || b === 'right')) this.skip(b === 'left' ? -5 : 5); else if (film && (b === 'up' || b === 'down')) this.faster(b === 'up' ? 1 : -1)
  }
  dispose() { this.off.abort(); this.deck?.dispose(); this.keys.dispose(); this.g.view.over = this.over; this.xray.dispose(); this.views.dispose(); this.g.sound.pace = 1; LIGHT.value = 1 }
}
export const alive = (s: Snapshot, seat: number) => s.seen.some(x => x.seat === seat && x.alive)
export const inPlay = (s: Snapshot) => s.match[L.Match.phase] === 1

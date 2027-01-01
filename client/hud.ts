/** What lies over the picture during a match. The parts are in client/hud; they draw with the game's own renderer (hud/ink.ts), so the browser paints nothing while people fight. Only the films at the start and the end are parts of the page. */
import type { PerspectiveCamera, Vector3 } from 'three'
import type { GameMap } from '../shared/map.ts'
import type { Pause, Who } from '../shared/net.ts'
import type { View } from './gfx/view.ts'
import { Board } from './hud/board.ts'
import { Body } from './hud/body.ts'
import { Caps } from './hud/caps.ts'
import { crossOf } from './hud/cross.ts'
import { el } from './hud/dom.ts'
import { dry } from './hud/dry.ts'
import type { Icon, Medal } from './hud/icons.ts'
import { Heard } from './hud/heard.ts'
import { Hints, LESSONS } from './hud/hints.ts'
import { dye, HOT, Ink, INK, LEAN, NIGHT, OURS, SOFT, THEIRS, WHITE } from './hud/ink.ts'
import { KillShow } from './hud/killcard.ts'
import { Marks } from './hud/marks.ts'
import { Radar } from './hud/radar.ts'
import { ease, part, say } from './hud/say.ts'
import { patchPiece, Sheet } from './hud/sheet.ts'
import { Ticker, type Fell } from './hud/ticker.ts'
import { Top } from './hud/top.ts'
import { TrainerHud, type Training } from './hud/trainer.ts'
import type { Frame, Row, Way } from './hud/types.ts'
import { Chatter, Wheel } from './hud/wheel.ts'
import { onSettings, settings, sides, type Action } from './settings.ts'
import { divisionAt } from '../shared/ranks.ts'
import { paint, patchId } from './ui/emblems.ts'
import { drawBadge } from './ui/badges.ts'

const ACTIONS: Action[] = [...new Set<Action>(['use', 'jump', 'reload', ...Object.values(LESSONS).map(l => l.action)])]
export class Hud {
  readonly root = el('div', 'hud'); readonly chatter = new Chatter(); private wheel = new Wheel(); readonly hints = new Hints(); readonly kill = new KillShow(); readonly heard = new Heard()
  /** Whether a film has the screen, and how fast the rest makes way for it. */
  filmed: '' | 'soon' | 'at once' = ''
  private ink = new Ink(); private body = new Body(); private top = new Top(); private trainer = new TrainerHud(); private marks = new Marks(); private radar = new Radar(); private ticker = new Ticker(); private caps = new Caps(); private view: View | null = null
  private board = new Board(); private mode = 0; private map = ''; private who: Who[] = []; private pad = false
  private free = 1; private live = 1; private up = 1; private counted = 0; private countAge = 9; private stats = ''; private mate = ''; private mateHp = 0; private mateDoing = ''; private mateWays: readonly Way[] = []
  private wide = innerWidth; private high = innerHeight; private making = 0; private cap = (a: Action) => (this.ink.sheet ? this.caps.now(this.ink.sheet, this.view!.renderer, a, this.pad) : '')
  constructor(parent: HTMLElement) { this.root.hidden = true; parent.append(this.root); addEventListener('resize', () => { this.wide = innerWidth; this.high = innerHeight }); dye(...sides()); onSettings(() => { dye(...sides()); this.cross = crossOf(settings.cross) }) }
  private cross = crossOf(settings.cross)

  start(map: GameMap, mode: string, _kind: string, id: number) {
    this.root.hidden = false; this.mode = id; this.map = map.of ?? map.id; this.radar.draw(map); this.marks.clear(); this.ticker.clear(); this.body.start(); this.top.start(mode); this.trainer.clear(); this.kill.clear(); this.heard.clear(); this.filmed = ''; this.free = this.live = this.up = 1; this.counted = 0; this.mate = ''; this.board.close(); this.chatter.clear(); this.still = null
  }
  stop() { this.root.hidden = true; this.hints.stop(); this.ink.begin(1, 1, 1) }

  /** The one that has gone through everything. Once it is let go, the browser throws away what it has compiled for its parts. */
  twin: unknown = null
  // ---- The sheet everything is drawn from ----
  /** Behind the loading screen: letters, signs, medals, patches and keys, all sent to the card. */
  async ready(view: View, who: Who[]) { this.ahead(view, who); await this.coming; this.coming = null; if (this.ink.sheet?.em !== this.em) await this.make(); this.people(this.ink.sheet!); view.over = r => this.ink.draw(r); if (this.radar.plan) view.renderer.initTexture(this.radar.plan); this.ink.warm(view.renderer) }
  /** Still behind it: everything a fight can bring is drawn once where nobody sees it, so that nothing is measured or done for the first time while somebody plays. It is a display of its own with the same letters: this one knows nothing of it. */
  *rehearse(map: GameMap, me: number, camera: PerspectiveCamera) {
    if (!this.who.length) return
    const quiet = { frame() {}, around() {}, spoken() {} }, ticker = new Ticker(), kill = new KillShow(), pad = this.pad
    const twin: Pick<Hud, 'frame'> & { top: Top; body: Body } = Object.assign(Object.create(Hud.prototype), { root: this.root, ink: this.ink, caps: this.caps, view: this.view, radar: this.radar, who: this.who, map: this.map, mode: this.mode, cross: this.cross, wide: this.wide, high: this.high, making: 1, cap: this.cap, body: new Body(), top: new Top(), trainer: new TrainerHud(), marks: new Marks(), board: new Board(), wheel: new Wheel(), ticker, kill, hints: quiet, heard: quiet, chatter: quiet, filmed: '', free: 1, live: 1, up: 1, counted: 0, countAge: 9, stats: '', mate: '', mateWays: [], still: null, pad }); this.twin = twin
    try { twin.top.start(''); twin.body.start(); for (const f of dry(map, this.who, this.mode, me, camera, ticker, kill)) { f.pad = pad; for (let i = 0; i < 2; i++) twin.frame(f, 0.12, null); yield } } finally { this.ink.begin(1, 1, 1) }
  }
  /** The same for any map, so it can be begun while the map still comes. */
  ahead(view: View, who: Who[]) { this.view = view; this.who = who; this.coming ??= this.make().catch(() => {}) }
  private coming: Promise<void> | null = null
  /** One step of the HUD in pixels of the canvas: it grows with the screen, so 1080p and 4K look alike, and with the player's wish as far as there is room. */
  private get em() { const c = this.view!.renderer.domElement; return (Math.min(Math.max(13, Math.min(this.high * 0.0172, this.wide * 0.0097)) * settings.hudSize, this.wide / 82) * c.width) / this.wide }
  private async make() {
    const r = this.view!.renderer, em = this.em, sheet = await Sheet.make(em); this.people(sheet); await this.caps.ready(sheet, r, ACTIONS, this.pad)
    // The window has another size by now: the old letters do until there are new ones, and if there are none, these do.
    if (sheet.em !== this.em && this.ink.sheet) { sheet.dispose(); return }
    r.initTexture(sheet.texture); this.ink.sheet?.dispose(); this.ink.sheet = sheet
  }
  /** Patches and divisions of everyone, and names in letters the sheet does not have. */
  private people(sheet: Sheet) { const r = this.view!.renderer; for (const w of this.who) { const name = patchPiece(w.look.patch); if (!sheet.piece(name)) sheet.add(name, 5.4, 1, (g, x, y, size) => { g.shadowColor = 'transparent'; paint(g, patchId(w.look.patch), x, y, size) }, r); if (sheet.strange(w.name)) sheet.addWord(w.name, r); if (w.sr != null) { const i = divisionAt(w.sr); sheet.add(`badge${i}`, 1.95, 1, (g, x, y, size) => { g.shadowColor = 'transparent'; g.drawImage(drawBadge(i, 128), x, y, size, size) }, r) } } }
  /** Somebody came or went. */
  setWho(who: Who[]) { this.who = who; if (this.ink.sheet) this.people(this.ink.sheet) }

  // ---- What happens ----
  hit(head: boolean, dead: boolean) { this.body.hit(head, dead) }
  blocked() { this.body.blocked() }
  friend() { this.body.friend() }
  /** From where, and how hard from 0 to 1. */
  hurt(yaw: number, power: number) { this.body.hurt(yaw, power) }
  fell(f: Fell) { this.ticker.fell(f) }
  /** Somebody did something for the match: it stands between the kills. */
  did(by: string, byOurs: boolean, note: Icon, who: string, mine: boolean) { this.ticker.fell({ by, byOurs, who, note, mine, whoOurs: false, how: -1, alone: false, signs: [], trade: false }) }
  points(n: number, what: string) { this.ticker.points(n, what) }
  /** On the range: how much a hit took. */
  number(at: Vector3, n: number, zone: number, dead: boolean) { this.trainer.number(at, n, zone, dead) }
  medal(m: Medal) { this.ticker.medal(m) }
  banner(a: string, b = '', ms = 3000, tone = '') { this.ticker.banner(a, b, ms, tone) }
  /** We are down: what the big words say about us is over. */
  hush() { this.ticker.hush() }
  /** Frames a second and the way to the server, small in the corner. */
  numbers(s: string) { this.stats = s }
  /** The match stands still, or is about to. */
  pause(p: Pause | null) { this.still = p; this.stillAge = 0 }
  private still: Pause | null = null; private stillAge = 0
  /** Whom we watch while we wait for the next round, whether they are planting/defusing, and the controls to switch. */
  watching(name: string, hp: number, doing = '', ways: readonly Way[] = []) { this.mate = name; this.mateHp = hp; this.mateDoing = doing; this.mateWays = ways }

  // ---- Every frame ----
  /** An empty sheet for this frame, or null while there are no letters. */
  private clean() {
    const d = this.ink, c = this.view!.renderer.domElement, em = this.em; d.begin(c.width, c.height, em, settings.hudEdge); if (!d.sheet) return null
    // Another size of the screen wants other letters. Until they are made the old ones are stretched.
    if (Math.abs(em / d.sheet.em - 1) > 0.02) { if (!this.making) this.making = window.setTimeout(() => void this.make().finally(() => { this.making = 0 }), 400) }
    return d
  }
  /** The booth draws a picture of its own with the same letters. */
  paint(draw: (d: Ink, plan: Radar['plan']) => void) { const d = this.clean(); if (!d) return; draw(d, this.radar.plan); this.heard.spoken(d) }
  frame(f: Frame, dt: number, training: Training | null) {
    const d = this.clean(); if (!d) return
    if (this.pad !== f.pad) { this.pad = f.pad; if (this.ink.sheet) void this.caps.ready(this.ink.sheet, this.view!.renderer, ACTIONS, f.pad) } if (!f.on) return
    const range = this.mode === 3, table = !range && f.board && !f.over ? f.board : null, chart = !table && f.chart && !f.over && (!range || f.places.length > 0), board = !!table || chart
    this.free = this.filmed === 'at once' ? 0 : part(this.free, this.filmed ? 0 : 1, dt, this.filmed ? 20 : 14); this.live = part(this.live, f.over ? 0 : 1, dt, 9)
    // While the picture shows who took us down, nothing hangs over them.
    const up = (this.up = part(this.up, f.alive || f.over || this.mate ? 1 : 0, dt, 14)), all = this.free, play = all * this.live, open = board ? 0 : 1
    if (play > 0.01) {
      d.fade = play * open * up; this.marks.frame(d, f, dt); d.fade = play * open; this.body.frame(d, f, dt, this.cross, settings.hudFade, this.cap)
      d.fade = play; if (board) { const k = Math.min(1, d.W / (98 * d.E)); d.shrink(k); if (table) this.board.frame(d, f, table.map(r => this.told(r)), this.mode, this.map, this.radar, dt); else this.board.chart(d, f, this.mode, this.map, this.radar, dt); d.shrink(1 / k) } else { this.board.close(); d.fade = play * settings.hudFade; this.radar.frame(d, f, settings.mapTurns); d.fade = play; this.chatter.frame(d, d.X, d.Y + (f.place ? 14 : 12.2) * d.E, dt) }
      if (range) { d.fade = play * settings.hudFade; this.trainer.frame(d, training, dt, f.camera, this.cap); d.fade = play }
      this.wheel.frame(d, f.alive ? f.wheel : null, this.mode, dt); d.fade = play * open; this.hints.frame(d, dt, f.calm && !board, this.cap); this.waiting(d, f)
      d.fade = play; if (this.stats) d.text('tiny', this.stats, d.X, d.H - d.Y * 0.5, SOFT, 0.75)
    }
    d.fade = all * open; this.count(d, f, dt); this.pausing(d, f, dt); this.ticker.frame(d, dt, f.scope ? 1 : f.ads, up, f.field ? 1.6 : 0); d.fade = 1; this.kill.frame(d, dt, this.cap)
    if (play > 0.01 && f.alive && !board) { d.fade = play; this.heard.around(d, f.me.yaw); d.fade = 1 }
    this.heard.spoken(d, this.kill.shown)
    // Score, clock and hill stay through the killcam: that is when one decides where to go next.
    const top = this.live * Math.max(all, this.kill.shown); if (!range && top > 0.01) { d.fade = top * settings.hudFade; this.top.frame(d, f, dt); d.fade = 1 }
  }
  /** Nobody moves: who asked for it and how long it lasts. Before it begins a small line says that it comes. */
  private pausing(d: Ink, f: Frame, dt: number) {
    const p = this.still; if (!p || f.over) return
    this.stillAge += dt; const { E } = d, x = d.W / 2, left = Math.max(0, Math.ceil(p.left - (p.on ? this.stillAge : 0))), by = p.team > 1 ? p.by || 'The server' : f.sides[p.team], c = p.team > 1 ? INK : p.team === f.side ? OURS : THEIRS
    if (!p.on) { const t = `${by}: pause when nobody is fighting`, w = d.wide('body', t) + 2.4 * E, y = d.H * 0.24; d.slab(x - w / 2, y, w, 2 * E, NIGHT, 0.76, LEAN); d.slab(x - w / 2, y, 0.24 * E, 2 * E, c, 1, LEAN); d.text('body', t, x, y + E, INK, 1, 0.5); return }
    const w = 30 * E, h = 9.4 * E, y = d.H * 0.3, clock = `${Math.floor(left / 60)}:${left % 60 < 10 ? '0' : ''}${left % 60}`; d.slab(x - w / 2, y, w, h, NIGHT, 0.86, LEAN); d.slab(x - w / 2, y, 0.3 * E, h, c, 1, LEAN)
    d.text('word', 'PAUSE', x, y + 1.9 * E, INK, 1, 0.5, 0.9); d.text('big', clock, x, y + 5 * E, left <= 5 ? HOT : INK, 1, 0.5); d.text('body', p.team > 1 && !p.by ? 'Waiting for players to reconnect' : `Called by ${p.team < 2 && p.by ? `${p.by}, ${by}` : by}`, x, y + 8 * E, SOFT, 1, 0.5)
  }
  /** Three, two, one. */
  private count(d: Ink, f: Frame, dt: number) {
    const n = f.count > 0 ? Math.ceil(f.count) : 0; if (n !== this.counted) { this.counted = n; this.countAge = 0 } this.countAge += dt; if (!n) return
    const k = this.countAge, a = k < 0.16 ? k / 0.16 : k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1; if (a > 0) d.text('huge', say(n), d.W / 2, d.H * 0.4, n <= 3 ? HOT : INK, a, 0.5, (n <= 3 ? 1.25 : 0.88) * (1.5 - 0.5 * ease(k / 0.16)))
  }
  /** Down: how long until we are back, or whom we watch. */
  private waiting(d: Ink, f: Frame) {
    const { E } = d; if (f.alive || f.over) { this.mate = ''; this.mateDoing = ''; this.mateWays = []; return }
    if (f.spawn > 0) d.text('lead', `Respawn in ${f.spawn.toFixed(1)}`, d.W / 2 - d.wide('lead', 'Respawn in 0.0') / 2, d.H * 0.84, INK)
    if (!this.mate) return
    const tag = this.mateDoing || 'Watching', a = d.wide('body', tag) + 0.6 * E, w = a + d.wide('word', this.mate, 0.7) + 2.8 * E, h = 2.9 * E, x = d.W / 2 - w / 2, y = d.H * 0.86
    d.slab(x, y, w, h, NIGHT, 0.64, LEAN); d.slab(x - LEAN * (h / 2 - 0.14 * E), y + h - 0.28 * E, (w * this.mateHp) / 100, 0.28 * E, this.mateDoing ? HOT : OURS, 1, LEAN); d.text('body', tag, x + 1.3 * E, y + h / 2, this.mateDoing ? HOT : SOFT); d.text('word', this.mate, x + 1.3 * E + a, y + h / 2, WHITE, 1, 0, 0.7)
    // What the keys do, as pictures: they follow the controller and the keys that were chosen.
    const s = d.sheet!, r = this.view!.renderer, high = 1.25 * E, rows = this.mateWays.map(v => { const pics = (this.pad ? v.buttons.map(b => this.caps.button(s, r, b)) : v.keys.map(a => this.cap(a))).filter(Boolean), pw = pics.map(p => d.across(p, high) + 0.35 * E); return { v, pics, pw, w: pw.reduce((n, k) => n + k, 0.15 * E) + d.wide('body', v.text, 0.86) } })
    let at = d.W / 2 - (rows.reduce((n, l) => n + l.w, 0) + (rows.length - 1) * 1.6 * E) / 2; const mid = y + h + 1.25 * E
    for (const l of rows) { l.pics.forEach((p, i) => { d.own(p, at + (l.pw[i] - 0.35 * E) / 2, mid, high, 0.95); at += l.pw[i] }); d.text('body', l.v.text, at + 0.15 * E, mid, SOFT, 0.95, 0, 0.86); at += l.w - l.pw.reduce((n, k) => n + k, 0) + 1.6 * E }
  }
  /** What else is known about somebody on the scoreboard. */
  private told(r: Row): Row { const w = this.who.find(w => w.seat === r.seat); return w ? { ...r, ping: w.ping, bot: w.bot, load: w.load, badge: w.sr == null ? undefined : `badge${divisionAt(w.sr)}` } : r }
}

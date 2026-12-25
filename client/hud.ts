/** What lies over the picture during a match. The parts are in client/hud; they draw with the game's own renderer (hud/ink.ts), so the browser paints nothing while people fight. Only the scoreboard and the films at the start and the end are parts of the page. */
import type { Vector3 } from 'three'
import type { Look } from '../shared/look.ts'
import type { GameMap } from '../shared/map.ts'
import type { Who } from '../shared/net.ts'
import type { View } from './gfx/view.ts'
import { Body, inset } from './hud/body.ts'
import { Caps } from './hud/caps.ts'
import { again, el } from './hud/dom.ts'
import type { Medal } from './hud/icons.ts'
import { Hints, LESSONS } from './hud/hints.ts'
import { dye, HOT, Ink, INK, LEAN, NIGHT, OURS, SOFT, WHITE } from './hud/ink.ts'
import { KillShow } from './hud/killcard.ts'
import { Marks } from './hud/marks.ts'
import { Radar } from './hud/radar.ts'
import { ease, part, say } from './hud/say.ts'
import { patchPiece, Sheet } from './hud/sheet.ts'
import { Ticker, type Fell } from './hud/ticker.ts'
import { Top } from './hud/top.ts'
import { TrainerHud, type Training } from './hud/trainer.ts'
import type { Frame, Way } from './hud/types.ts'
import { onSettings, settings, sides, type Action } from './settings.ts'
import { paint, patchId } from './ui/emblems.ts'
import { scores } from './ui/pages/pause.ts'

const ACTIONS: Action[] = [...new Set<Action>(['use', 'jump', 'reload', ...Object.values(LESSONS).map(l => l.action)])]
export class Hud {
  readonly root = el('div', 'hud'); readonly hints = new Hints(); readonly kill = new KillShow()
  /** Whether a film has the screen, and how fast the rest makes way for it. */
  filmed: '' | 'soon' | 'at once' = ''
  private ink = new Ink(); private body = new Body(); private top = new Top(); private trainer = new TrainerHud(); private marks = new Marks(); private radar = new Radar(); private ticker = new Ticker(); private caps = new Caps(); private view: View | null = null
  private board = el('div', 'board'); private rows = ''; private frames = 0; private mode = 0; private who: Who[] = []; private pad = false
  private free = 1; private live = 1; private up = 1; private counted = 0; private countAge = 9; private stats = ''; private mate = ''; private mateHp = 0; private mateDoing = ''; private mateWays: readonly Way[] = []
  private wide = innerWidth; private high = innerHeight; private making = 0; private cap = (a: Action) => (this.ink.sheet ? this.caps.now(this.ink.sheet, this.view!.renderer, a, this.pad) : '')
  constructor(parent: HTMLElement) { this.root.append(this.board); this.root.hidden = true; parent.append(this.root); addEventListener('resize', () => { this.wide = innerWidth; this.high = innerHeight }); dye(...sides()); onSettings(() => dye(...sides())) }

  start(map: GameMap, mode: string, _kind: string, id: number) {
    this.root.hidden = false; this.mode = id; this.radar.draw(map); this.marks.clear(); this.ticker.clear(); this.body.start(); this.top.start(mode); this.trainer.clear(); this.kill.clear(); this.filmed = ''; this.free = this.live = this.up = 1; this.counted = 0; this.mate = ''; this.board.className = 'board'
  }
  stop() { this.root.hidden = true; this.hints.stop(); this.ink.begin(1, 1, 1) }

  // ---- The sheet everything is drawn from ----
  /** Behind the loading screen: letters, signs, medals, patches and keys, all sent to the card. */
  async ready(view: View, who: Who[]) { this.ahead(view, who); await this.coming; this.coming = null; if (this.ink.sheet?.em !== this.em) await this.make(); this.people(this.ink.sheet!); view.over = r => this.ink.draw(r); if (this.radar.plan) view.renderer.initTexture(this.radar.plan) }
  /** The same for any map, so it can be begun while the map still comes. */
  ahead(view: View, who: Who[]) { this.view = view; this.who = who; this.coming ??= this.make().catch(() => {}) }
  private coming: Promise<void> | null = null
  /** One step of the HUD in pixels of the canvas: it grows with the screen, so 1080p and 4K look alike. */
  private get em() { const c = this.view!.renderer.domElement; return (Math.max(13, Math.min(this.high * 0.0172, this.wide * 0.0097)) * c.width) / this.wide }
  private async make() {
    const r = this.view!.renderer, em = this.em, sheet = await Sheet.make(em); this.people(sheet); await this.caps.ready(sheet, r, ACTIONS, this.pad)
    if (sheet.em !== this.em) { sheet.dispose(); return }
    r.initTexture(sheet.texture); this.ink.sheet?.dispose(); this.ink.sheet = sheet
  }
  /** Patches of everyone, and names in letters the sheet does not have. */
  private people(sheet: Sheet) { const r = this.view!.renderer; for (const w of this.who) { const name = patchPiece(w.look.patch); if (!sheet.piece(name)) sheet.add(name, 5.4, 1, (g, x, y, size) => { g.shadowColor = 'transparent'; paint(g, patchId(w.look.patch), x, y, size) }, r); if (sheet.strange(w.name)) sheet.addWord(w.name, r) } }
  /** Somebody came or went. */
  setWho(who: Who[]) { this.who = who; if (this.ink.sheet) this.people(this.ink.sheet) }

  // ---- What happens ----
  hit(head: boolean, dead: boolean) { this.body.hit(head, dead) }
  blocked() { this.body.blocked() }
  /** From where, and how hard from 0 to 1. */
  hurt(yaw: number, power: number) { this.body.hurt(yaw, power) }
  fell(f: Fell) { this.ticker.fell(f) }
  points(n: number, what: string) { this.ticker.points(n, what) }
  /** On the range: how much a hit took. */
  number(at: Vector3, n: number, zone: number, dead: boolean) { this.trainer.number(at, n, zone, dead) }
  medal(m: Medal) { this.ticker.medal(m) }
  banner(a: string, b = '', ms = 3000, tone = '') { this.ticker.banner(a, b, ms, tone) }
  /** We are down: what the big words say about us is over. */
  hush() { this.ticker.hush() }
  /** Frames a second and the way to the server, small in the corner. */
  numbers(s: string) { this.stats = s }
  /** Whom we watch while we wait for the next round, whether they are planting/defusing, and the controls to switch. */
  watching(name: string, hp: number, doing = '', ways: readonly Way[] = []) { this.mate = name; this.mateHp = hp; this.mateDoing = doing; this.mateWays = ways }

  // ---- Every frame ----
  frame(f: Frame, dt: number, training: Training | null, looks: (seat: number) => Look | undefined, team: number) {
    const d = this.ink, c = this.view!.renderer.domElement, em = this.em; d.begin(c.width, c.height, em); if (!d.sheet) return
    // Another size of the screen wants other letters. Until they are made the old ones are stretched.
    if (Math.abs(em / d.sheet.em - 1) > 0.02) { if (!this.making) this.making = window.setTimeout(() => void this.make().finally(() => { this.making = 0 }), 400) }
    this.frames++; this.pad = f.pad; this.table(f, looks, team); if (!f.on) return
    const range = this.mode === 3, board = !!f.board && !f.over
    this.free = this.filmed === 'at once' ? 0 : part(this.free, this.filmed ? 0 : 1, dt, this.filmed ? 20 : 14); this.live = part(this.live, f.over ? 0 : 1, dt, 9)
    // While the picture shows who took us down, nothing hangs over them.
    const up = (this.up = part(this.up, f.alive || f.over || this.mate ? 1 : 0, dt, 14)), all = this.free, play = all * this.live, open = board ? 0 : 1
    if (play > 0.01) {
      d.fade = play * open * up; this.marks.frame(d, f, dt); d.fade = play * open; this.body.frame(d, f, dt, settings.dot, this.cap)
      d.fade = play; this.radar.frame(d, f, dt); if (range) this.trainer.frame(d, training, dt, f.camera); else this.top.frame(d, f, dt)
      d.fade = play * open; this.hints.frame(d, dt, f.calm && !board, this.cap); this.waiting(d, f)
      d.fade = play; if (this.stats) d.text('tiny', this.stats, inset(d), d.H * 0.985, SOFT, 0.75)
    }
    d.fade = all * open; this.count(d, f, dt); this.ticker.frame(d, dt, f.scope ? 1 : f.ads, up); d.fade = 1; this.kill.frame(d, dt, this.cap)
  }
  /** Three, two, one. */
  private count(d: Ink, f: Frame, dt: number) {
    const n = f.count > 0 ? Math.ceil(f.count) : 0; if (n !== this.counted) { this.counted = n; this.countAge = 0 } this.countAge += dt; if (!n) return
    const k = this.countAge, a = k < 0.16 ? k / 0.16 : k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1; if (a > 0) d.text('huge', say(n), d.W / 2, d.H * 0.4, n <= 3 ? HOT : INK, a, 0.5, (n <= 3 ? 1.25 : 0.88) * (1.5 - 0.5 * ease(k / 0.16)))
  }
  /** Down: how long until we are back, or whom we watch. */
  private waiting(d: Ink, f: Frame) {
    const { E } = d; if (f.alive || f.over) { this.mate = ''; this.mateDoing = ''; this.mateWays = []; return }
    if (f.spawn > 0) d.text('lead', `Back in ${f.spawn.toFixed(1)}`, d.W / 2 - d.wide('lead', 'Back in 0.0') / 2, d.H * 0.84, INK)
    if (!this.mate) return
    const tag = this.mateDoing || 'Watching', a = d.wide('body', tag) + 0.6 * E, w = a + d.wide('word', this.mate, 0.7) + 2.8 * E, h = 2.9 * E, x = d.W / 2 - w / 2, y = d.H * 0.86
    d.slab(x, y, w, h, NIGHT, 0.64, LEAN); d.slab(x - LEAN * (h / 2 - 0.14 * E), y + h - 0.28 * E, (w * this.mateHp) / 100, 0.28 * E, this.mateDoing ? HOT : OURS, 1, LEAN); d.text('body', tag, x + 1.3 * E, y + h / 2, this.mateDoing ? HOT : SOFT); d.text('word', this.mate, x + 1.3 * E + a, y + h / 2, WHITE, 1, 0, 0.7)
    // What the keys do, as pictures: they follow the controller and the keys that were chosen.
    const s = d.sheet!, r = this.view!.renderer, high = 1.25 * E, rows = this.mateWays.map(v => { const pics = (this.pad ? v.buttons.map(b => this.caps.button(s, r, b)) : v.keys.map(a => this.cap(a))).filter(Boolean), pw = pics.map(p => d.across(p, high) + 0.35 * E); return { v, pics, pw, w: pw.reduce((n, k) => n + k, 0.15 * E) + d.wide('body', v.text, 0.86) } })
    let at = d.W / 2 - (rows.reduce((n, l) => n + l.w, 0) + (rows.length - 1) * 1.6 * E) / 2; const mid = y + h + 1.25 * E
    for (const l of rows) { l.pics.forEach((p, i) => { d.own(p, at + (l.pw[i] - 0.35 * E) / 2, mid, high, 0.95); at += l.pw[i] }); d.text('body', l.v.text, at + 0.15 * E, mid, SOFT, 0.95, 0, 0.86); at += l.w - l.pw.reduce((n, k) => n + k, 0) + 1.6 * E }
  }
  /** Everyone's numbers, as long as the button is held. The page draws them, and only when one has changed. */
  private table(f: Frame, looks: (seat: number) => Look | undefined, team: number) {
    const b = f.board && !f.over && f.on ? f.board : null
    if (!b) { if (this.rows) { this.rows = ''; this.board.classList.remove('on') } return }
    if (this.rows && this.frames % 12) return
    const s = JSON.stringify([b, f.us, f.them]); if (s === this.rows) return
    const fresh = !this.rows; this.rows = s; this.board.replaceChildren(scores(b.map(r => ({ ...r, look: looks(r.seat) })), team, team ? [f.them, f.us] : [f.us, f.them], this.mode)); if (fresh) again(this.board, 'on')
  }
}

/** What lies over the picture during a match. The parts are in client/hud. */
import type { GameMap } from '../shared/map.ts'
import { Body } from './hud/body.ts'
import { again, Cell, el } from './hud/dom.ts'
import type { Medal } from './hud/icons.ts'
import { Hints } from './hud/hints.ts'
import { Marks } from './hud/marks.ts'
import { Radar } from './hud/radar.ts'
import { Ticker, type Fell } from './hud/ticker.ts'
import { Top } from './hud/top.ts'
import { TrainerHud, type Training } from './hud/trainer.ts'
import type { Frame } from './hud/types.ts'
import { settings } from './settings.ts'
import { scores } from './ui/pages/pause.ts'
import type { Vector3 } from 'three'
import type { Look } from '../shared/look.ts'

export class Hud {
  readonly root = el('div', 'hud'); readonly body = new Body(); readonly top = new Top(); readonly trainer = new TrainerHud(); readonly hints: Hints
  private marks: Marks; private radar: Radar; private ticker: Ticker; private box: Record<string, HTMLElement> = {}; private count: Cell; private wait: Cell; private watch: Cell; private stats: Cell; private frames = 0; private boarded = false; private mode = 0
  constructor(parent: HTMLElement) {
    for (const k of ['marks', 'radar', 'feed', 'points', 'medals', 'banner', 'count', 'wait', 'watch', 'hint', 'board', 'stats']) this.root.append(this.box[k] = el('div', k))
    const map = el('canvas'); this.box.radar.append(map); this.radar = new Radar(map); this.marks = new Marks(this.box.marks); this.ticker = new Ticker(this.box.feed, this.box.points, this.box.medals, this.box.banner); this.hints = new Hints(this.box.hint)
    this.count = new Cell(this.box.count); this.wait = new Cell(this.box.wait); this.watch = new Cell(this.box.watch); this.stats = new Cell(this.box.stats)
    this.box.radar.after(this.top.root, this.trainer.root, this.body.root); this.box.marks.after(this.trainer.numbers); this.root.hidden = true; parent.append(this.root)
  }
  start(map: GameMap, mode: string, kind: string, id: number) {
    this.root.hidden = false; this.root.dataset.kind = kind; this.mode = id; this.radar.draw(map); this.marks.clear(); this.ticker.clear(); this.body.start(); this.top.start(mode); this.trainer.clear(); this.box.board.className = 'board'
  }
  stop() { this.root.hidden = true; this.hints.stop() }
  hit(head: boolean, dead: boolean) { this.body.hit(head, dead) }
  hurt(yaw: number) { this.body.hurt(yaw) }
  fell(f: Fell) { this.ticker.fell(f) }
  points(n: number, what: string) { this.ticker.points(n, what) }
  /** On the range: how much a hit took. */
  number(at: Vector3, n: number, zone: number, dead: boolean) { this.trainer.number(at, n, zone, dead) }
  medal(m: Medal) { this.ticker.medal(m) }
  banner(a: string, b = '', ms = 3000, tone = '') { this.ticker.banner(a, b, ms, tone) }
  numbers(s: string) { this.stats.text(s) }
  /** Whose shoulder we look over while we wait for the next round. */
  watching(name: string, hp: number) { this.watch.cls('on', !!name); if (!name) return; this.watch.put(name, () => [el('span', '', 'Watching'), el('b', '', name), el('s')]); this.watch.css('--hp', (hp / 100).toFixed(2)) }

  frame(f: Frame, dt: number, training: Training | null, looks: (seat: number) => Look | undefined, team: number) {
    this.frames++; this.root.classList.toggle('over', f.over); this.root.classList.toggle('range', this.mode === 3)
    this.top.frame(f, dt); this.body.frame(f, dt, settings.dot); this.marks.frame(f); this.trainer.frame(f.over ? null : training, dt, f.camera)
    if (!f.over && this.frames % 2 === 0) this.radar.frame(f, dt * 2)
    const n = f.count > 0 ? `${Math.ceil(f.count)}` : ''; if (this.count.text(n) && n) { this.count.cls('on', false); again(this.count.e, 'on'); this.count.cls('last', f.count <= 3) }
    this.wait.text(!f.alive && f.spawn > 0 && !f.over ? `Back in ${f.spawn.toFixed(1)}` : ''); if (f.alive || f.over) this.watching('', 0)
    const b = f.board && !f.over ? f.board : null; this.box.board.classList.toggle('on', !!b)
    if (b && (!this.boarded || this.frames % 15 === 0)) this.box.board.replaceChildren(scores(b.map(r => ({ ...r, look: looks(r.seat) })), team, team ? [f.them, f.us] : [f.us, f.them]))
    this.boarded = !!b; this.hints.frame(dt, f.pad, f.alive && !f.over && !b)
  }
}

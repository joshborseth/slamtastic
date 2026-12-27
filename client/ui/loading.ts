/** The screen between pressing Play and standing in the match. It says where, what, with whom, and one thing worth knowing. */
import { ahead } from '../ahead.ts'
import { asset } from '../file.ts'
import type { GameInfo } from '../game.ts'
import { mapOf, MODES, PLAY_MAPS, TEAMS, told } from '../../shared/modes.ts'
import { h } from './kit.ts'
import { lineup } from './lineup.ts'
import { modeMark } from './marks.ts'
import { scene } from './scene.ts'

/** True of every match. No keys are named, for they differ. */
const TIPS: [string, string][] = [
  ['Slide cancel', 'Slide, crouch again, and jump at once. Your gun is ready and you keep the speed of the slide.'], ['Sprint', 'Your gun takes a moment to come up after a sprint, so stop before the corner.'], ['Slide', 'A slide round a corner makes you hard to hit. Do it before the shots, not after.'],
  ['Grenades', 'Hold a frag and the fuse burns in your hand. Let go to throw.'], ['Trade', 'Stay close enough to your teammate to kill whoever kills them.'], ['Aiming (ADS)', 'Your shots go where the sight points only once it is all the way up.'], ['Headshots', 'Every gun does more damage to the head.'],
  ['Footsteps', 'Enemies hear you run. Walk or crouch when they are close.'], ['Health', 'It comes back after a few seconds without a hit. Break the line of sight first.'], ['Secondary', 'Switching to it is faster than any reload.'], ['Pick 10', 'Every class has ten points. An empty slot is a point for something else.'], ['Ping', 'Mark what you see. Your team sees the mark through walls.'],
]
const MODE_TIPS: [string, string][][] = [
  [['Hardpoint', 'The hill moves every minute. Rotate early: two of you leave for the next one before it does.'], ['Hardpoint', 'Nobody scores while both teams stand in it.']],
  [['Search and Destroy', 'One life each round. Listen before you turn a corner.'], ['Search and Destroy', 'Defusing takes a while. Clear the site first.']],
  [['Overload', 'Your gun is away while you carry the core. Pass it, or let a teammate go first.'], ['Overload', 'Everyone sees where the carrier is. Go as a team.']],
  [['Range', 'The targets stand up again. Try your classes, and practice the slide cancel.']],
  [['Team Deathmatch', 'Stay near a teammate. Two guns beat one.'], ['Team Deathmatch', 'Push too far, and the enemy spawns behind you.']],
  [['Control', 'Lives are shared. Trade kills when you attack, stay alive when you defend.'], ['Control', 'Two players capture a zone faster than one.']],
]
/** Long enough to read where you are. A screen that only flashes is worse than none. */
const SHORTEST = 1600
/** A little longer than it fades, and shorter than until it is hidden (front.css). */
const FADES = 440
/** How many seconds the work on a match takes once every file is there: first a guess, then what it took the last time. */
let work = 6; const SLOT = 'slamtastic-work'
try { work = Number(localStorage.getItem(SLOT)) || work } catch { /* A private window may refuse. */ }
const learn = (s: number) => { work = s; try { localStorage.setItem(SLOT, s.toFixed(1)) } catch { /* The guess will do. */ } }
export class Loading {
  readonly root: HTMLElement; private now = 0; private since = 0; private turn = 0
  /** What the bar goes by: the bytes that were missing when it began, their share of the whole time, and how much of the work is done. */
  private road: { place: string; had: number; left: number; share: number; done: number; there: number; clock: ReturnType<typeof setInterval> } | null = null
  constructor() { this.root = document.querySelector('.load') ?? h('div', { class: 'load boot' }) }
  /** Whether it covers everything. What happens behind it nobody sees, so nothing may start there. */
  get up() { return !this.root.classList.contains('off') }
  /** The one thing there is to press while nothing goes on behind it. */
  get ask() { return this.up ? this.root.querySelector('button') : null }
  private foot(tip: [string, string]) { return h('div', { class: 'foot' }, h('p', {}, h('b', {}, tip[0]), tip[1]), h('s', { class: 'meter' }, h('i')), h('em', {}, '')) }
  /** The match and everybody in it. */
  match(info: GameInfo) {
    const map = mapOf(info.map), tips = [...(MODE_TIPS[info.mode] ?? []), ...TIPS], team = info.who.find(w => w.seat === info.seat)?.team ?? 0, ranked = info.kind === 'ranked'
    const side = (t: number) => lineup((info.teams ?? TEAMS)[t], t === team, info.who.filter(w => w.team === t).slice(0, 4).map(w => ({ name: w.name, look: w.look, gun: w.gun, sr: ranked ? w.sr ?? null : undefined, me: w.seat === info.seat })))
    this.fill('', `/ui/map/${info.map}.webp`, info.kind === 'range' ? h('div') : h('div', { class: 'left' }, side(team)),
      h('div', { class: 'name' }, h('div', { class: 'what' }, modeMark(info.mode), h('b', {}, MODES[info.mode].name)), h('h1', {}, map.name), h('p', { class: 'where' }, `${scene(info.map)} ${told(MODES[info.mode].line, info.mode, info.limit)}`)),
      info.kind === 'range' ? h('div') : h('div', { class: 'right' }, side(1 - team)), this.foot(tips[Math.floor(Math.random() * tips.length)]))
    this.since = performance.now()
    const { have, all, speed } = ahead.far(info.map), left = all - have, wait = left ? left / Math.max(1, speed) : 0
    this.road = { place: info.map, had: have, left, share: wait / (wait + work), done: 0, there: left ? 0 : this.since, clock: setInterval(() => this.tell(), 100) }
  }
  /** How much of the work is done, 0 to 1. */
  step(done: number) { if (this.road) { this.road.done = done; this.tell() } }
  private tell() {
    const r = this.road!, got = r.left ? (ahead.far(r.place).have - r.had) / r.left : 1, mb = (n: number) => Math.round(n / 1e6)
    if (got >= 1) r.there ||= performance.now()
    this.bar(r.share * got + (1 - r.share) * r.done, got < 1 && r.left > 5e6 ? `${mb(r.left * got)} of ${mb(r.left)} MB` : '')
  }
  /** Before we know where it goes. */
  find(mode: number) {
    const tip = TIPS[Math.floor(Math.random() * TIPS.length)]
    this.fill('finding', `/ui/map/${PLAY_MAPS[Math.floor(Math.random() * PLAY_MAPS.length)]}.webp`, h('div'), h('div', { class: 'name' }, h('h1', {}, 'Finding a match'), h('p', { class: 'where' }, mode < 0 ? 'Any mode' : MODES[mode].name)), h('div'), this.foot(tip))
  }
  /** The server has said something else than where it goes: there is no match for us, and the page is wanted again. */
  none() { if (this.root.classList.contains('finding')) void this.hide() }
  /** `cls` stands beside `load`, so it must not be one of the page's own names: a film once lay in a strip as tall as a line of the theater's list. */
  private fill(cls: string, pic: string, ...parts: HTMLElement[]) { if (this.dead && cls !== 'stopped') return; this.stop(); this.turn++; this.now = this.since = 0; this.root.className = `load ${cls}`; this.root.replaceChildren(h('i', { class: 'pic', style: `--pic:url(${asset(pic)})` }), ...parts) }
  private stop() { clearInterval(this.road?.clock); this.road = null }
  /** Only ever goes forward, so it never seems to lose what it had. */
  bar(n: number, more = '') {
    if (!this.up || n < this.now) return
    this.now = n; const at = `${Math.floor(n * 100)}%`
    this.root.querySelector<HTMLElement>('.meter')?.style.setProperty('--at', at)
    // The place takes on its colours as it gets nearer.
    this.root.querySelector<HTMLElement>('.pic')?.style.setProperty('--near', n.toFixed(2))
    this.root.querySelector('.foot em')?.replaceChildren(h('small', {}, more), at)
  }
  /** A file did not arrive and is asked for again. */
  waits() { if (this.up) this.root.querySelector('.foot p')?.replaceChildren(h('b', {}, 'Connection'), 'Some files did not arrive. Trying again.') }
  /** There is no 3D. Until it is back nothing may take the place of the word that says so. */
  dead = false
  /** The graphics card gave up. `again` is when starting afresh has just been tried. */
  stopped(again: boolean) {
    this.dead = true
    const b = h('button', { type: 'button', class: 'btn first', onclick: () => location.reload() }, h('b', {}, 'Load again'))
    this.fill('stopped', '', h('div'), h('div', { class: 'name' }, h('h1', {}, again ? 'No picture' : 'One moment'), h('p', { class: 'where' }, again ? 'The graphics card stopped twice. Close other tabs and games that use it, then load the page again.' : 'The graphics card stopped answering. The picture is being built again.'), again && b), h('div'))
    if (again) b.focus()
  }
  /** Gone, and one that says where it goes only once it has been up long enough. `last` is for what still has to happen while it covers everything. */
  async hide(last?: () => Promise<void>) {
    if (this.dead) return
    const mine = ++this.turn, r = this.road; if (r?.done === 1) { learn((performance.now() - (r.there || this.since)) / 1000); this.bar(1) } this.stop()
    const left = this.since ? this.since + SHORTEST - performance.now() : 0; if (left > 0) await new Promise(r => setTimeout(r, left)); if (last && mine === this.turn) await last(); if (mine !== this.turn) return
    this.root.classList.add('off')
    // Once it has faded it is emptied: everything in it would have to be hidden one by one.
    setTimeout(() => { if (mine === this.turn) this.root.replaceChildren() }, FADES)
  }
}

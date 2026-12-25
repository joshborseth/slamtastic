/** The screen between pressing Play and standing in the match. It says where, what, with whom, and one thing worth knowing. */
import { ahead } from '../ahead.ts'
import { asset } from '../file.ts'
import type { GameInfo } from '../game.ts'
import { mapOf, MODES, PLAY_MAPS, told } from '../../shared/modes.ts'
import { playerCard } from './card.ts'
import { h } from './kit.ts'

const TIPS: [string, string][] = [
  ['Jetpack', 'Hold jump in the air to burn. It fills again on the ground.'], ['Walls', 'Run along any long wall. Jump off it and you keep your speed.'], ['Slide', 'Crouch while you sprint. A slide into a jump carries a long way.'],
  ['Ledges', 'Hold jump against a ledge and you pull yourself up.'], ['Grenade', 'Hold it and the fuse burns in your hand. Let go to throw.'], ['Ropes', 'Zip lines work both ways, and you can fire while you ride.'], ['Aim', 'Shots go exactly where you look once you are aimed in.'],
  ['Heads', 'A hit to the head counts for more with every gun.'], ['Sound', 'Steps carry. With headphones you hear which side they come from.'], ['Health', 'Stay out of trouble for a few seconds and you heal.'], ['Sidearm', 'Drawing the Sidekick is faster than any reload.'],
]
const MODE_TIPS: [string, string][][] = [
  [['Lockdown', 'The zone moves every minute. Be on your way before it does.'], ['Lockdown', 'It counts only while your side is in there alone.']],
  [['Fuse', 'One life a round. Listen before you round a corner.'], ['Fuse', 'A defuse takes a while. Clear the site first.']],
  [['Dunk', 'You cannot shoot with the core. Throw it to someone who is open.'], ['Dunk', 'Fly through the ring with it for two. A throw is worth one.']],
  [['Range', 'Targets stand up again. The walls are there to run on.']],
  [['Team Deathmatch', 'Stay near one of your own. Two guns win against one.'], ['Team Deathmatch', 'Push too far and they come in behind you. Look at the map now and then.'], ['Team Deathmatch', 'A fall costs a point just like a bullet does.']],
]
const HOURS: Record<string, string> = { gold: 'Late sun', dusk: 'Sundown', noon: 'Midday', dawn: 'First light', storm: 'Storm coming in', night: 'Night', mist: 'Morning fog' }
/** Long enough to read where you are. A screen that only flashes is worse than none. */
const SHORTEST = 1600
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
    const map = mapOf(info.map), tips = [...(MODE_TIPS[info.mode] ?? []), ...TIPS], team = info.who.find(w => w.seat === info.seat)?.team ?? 0, side = (t: number) => h('div', {}, ...info.who.filter(w => w.team === t).slice(0, 4).map(w => playerCard({ name: w.name, look: w.look, team: t === team ? 0 : 1, me: w.seat === info.seat }, 'small')))
    this.fill('', `/ui/map/${info.map}.webp`,
      h('div', { class: 'name' }, h('div', { class: 'what' }, h('b', {}, MODES[info.mode].name), h('span', {}, told(MODES[info.mode].line, info.mode, info.limit))), h('h1', {}, map.name), h('p', { class: 'where' }, h('b', {}, (map.of ? mapOf(map.of) : map).place), HOURS[map.sky])),
      info.kind === 'range' ? h('div') : h('div', { class: 'sides' }, side(team), side(1 - team)), this.foot(tips[Math.floor(Math.random() * tips.length)]))
    this.since = performance.now()
    const { have, all, speed } = ahead.far(info.map), left = all - have, wait = left / speed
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
    this.fill('', `/ui/map/${PLAY_MAPS[Math.floor(Math.random() * PLAY_MAPS.length)]}.webp`, h('div', { class: 'name' }, h('h1', {}, 'Finding a match'), h('p', { class: 'where' }, mode < 0 ? 'Any mode' : MODES[mode].name)), h('div', { class: 'sides' }), this.foot(tip))
  }
  private fill(cls: string, pic: string, ...parts: HTMLElement[]) { this.stop(); this.turn++; this.now = this.since = 0; this.root.className = `load ${cls}`; this.root.replaceChildren(h('i', { class: 'pic', style: `--pic:url(${asset(pic)})` }), ...parts) }
  private stop() { clearInterval(this.road?.clock); this.road = null }
  /** Only ever goes forward, so it never seems to lose what it had. */
  bar(n: number, more = '') {
    if (!this.up || n < this.now) return
    this.now = n; const at = `${Math.floor(n * 100)}%`
    this.root.querySelector<HTMLElement>('.meter')?.style.setProperty('--at', at)
    this.root.querySelector('.foot em')?.replaceChildren(h('small', {}, more), at)
  }
  /** A file did not arrive and is asked for again. */
  waits() { if (this.up) this.root.querySelector('.foot p')?.replaceChildren(h('b', {}, 'Connection'), 'Some files do not arrive. Asking for them again.') }
  /** The graphics card gave up. `again` is when starting afresh has just been tried. */
  stopped(again: boolean) {
    const b = h('button', { type: 'button', class: 'btn first', onclick: () => location.reload() }, h('b', {}, 'Load again'))
    this.fill('stopped', '', h('div', { class: 'name' }, h('h1', {}, again ? 'No picture' : 'One moment'), h('p', { class: 'where' }, again ? 'The graphics card stopped twice. Close other tabs and games that use it, then load the page again.' : 'The graphics card stopped answering. The picture is being built again.')), h('div', { class: 'sides' }, again ? b : ''))
    if (again) b.focus()
  }
  /** Gone, and one that says where it goes only once it has been up long enough. */
  async hide() {
    const mine = ++this.turn, r = this.road; if (r?.done === 1) { learn((performance.now() - (r.there || this.since)) / 1000); this.bar(1) } this.stop()
    const left = this.since ? this.since + SHORTEST - performance.now() : 0; if (left > 0) await new Promise(r => setTimeout(r, left)); if (mine === this.turn) this.root.classList.add('off')
  }
}

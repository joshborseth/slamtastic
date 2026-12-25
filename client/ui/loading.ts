/** The screen between pressing Play and standing in the match. It says where, what, with whom, and one thing worth knowing. */
import { asset } from '../file.ts'
import type { GameInfo } from '../game.ts'
import { mapOf, MODES, PLAY_MAPS, told } from '../../shared/modes.ts'
import { playerCard } from './card.ts'
import { h } from './kit.ts'

const TIPS: [string, string][] = [
  ['Jetpack', 'Hold jump in the air to burn. It fills again on the ground.'], ['Walls', 'Run along any long wall. Jump off it and you keep your speed.'], ['Slide', 'Crouch while you sprint. A slide into a jump carries a long way.'],
  ['Ledges', 'Hold forward against a ledge and you pull yourself up.'], ['Ropes', 'Zip lines work both ways, and you can fire while you ride.'], ['Aim', 'Shots go exactly where you look once you are aimed in.'],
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
export class Loading {
  readonly root: HTMLElement; private now = 0; private since = 0; private turn = 0
  constructor() { this.root = document.querySelector('.load') ?? h('div', { class: 'load boot' }) }
  /** Whether it covers everything. What happens behind it nobody sees, so nothing may start there. */
  get up() { return !this.root.classList.contains('off') }
  private foot(tip: [string, string]) { return h('div', { class: 'foot' }, h('p', {}, h('b', {}, tip[0]), tip[1]), h('s', { class: 'meter' }, h('i')), h('em', {}, '')) }
  /** The match and everybody in it. */
  match(info: GameInfo) {
    const map = mapOf(info.map), tips = [...(MODE_TIPS[info.mode] ?? []), ...TIPS], team = info.who.find(w => w.seat === info.seat)?.team ?? 0, side = (t: number) => h('div', {}, ...info.who.filter(w => w.team === t).slice(0, 4).map(w => playerCard({ name: w.name, look: w.look, team: t === team ? 0 : 1, me: w.seat === info.seat }, 'small')))
    this.fill('', `/ui/map/${info.map}.webp`,
      h('div', { class: 'name' }, h('div', { class: 'what' }, h('b', {}, MODES[info.mode].name), h('span', {}, told(MODES[info.mode].line, info.mode, info.limit))), h('h1', {}, map.name), h('p', { class: 'where' }, h('b', {}, (map.of ? mapOf(map.of) : map).place), HOURS[map.sky])),
      info.kind === 'range' ? h('div') : h('div', { class: 'sides' }, side(team), side(1 - team)), this.foot(tips[Math.floor(Math.random() * tips.length)]))
    this.since = performance.now()
  }
  /** Before we know where it goes. */
  find(mode: number) {
    const tip = TIPS[Math.floor(Math.random() * TIPS.length)]
    this.fill('', `/ui/map/${PLAY_MAPS[Math.floor(Math.random() * PLAY_MAPS.length)]}.webp`, h('div', { class: 'name' }, h('h1', {}, 'Finding a match'), h('p', { class: 'where' }, mode < 0 ? 'Any mode' : MODES[mode].name)), h('div', { class: 'sides' }), this.foot(tip))
  }
  private fill(cls: string, pic: string, ...parts: HTMLElement[]) { this.turn++; this.now = this.since = 0; this.root.className = `load ${cls}`; this.root.replaceChildren(h('i', { class: 'pic', style: `--pic:url(${asset(pic)})` }), ...parts) }
  /** Only ever goes forward, so it never seems to lose what it had. */
  step(n: number, what = '') {
    if (!this.up || n < this.now) return
    this.now = n
    this.root.querySelector<HTMLElement>('.meter')?.style.setProperty('--at', `${Math.round(n * 100)}%`)
    const em = this.root.querySelector('.foot em'); if (em) em.textContent = `${Math.round(n * 100)}%`
    if (what && this.root.classList.contains('boot')) { const p = this.root.querySelector('.foot p'); if (p) p.textContent = what }
  }
  /** A file did not arrive and is asked for again. */
  waits() { if (this.up) this.root.querySelector('.foot p')?.replaceChildren(h('b', {}, 'Connection'), 'Some files do not arrive. Asking for them again.') }
  /** The graphics card gave up. `again` is when starting afresh has just been tried. */
  stopped(again: boolean) {
    const b = h('button', { type: 'button', class: 'btn first', onclick: () => location.reload() }, h('b', {}, 'Load again'))
    this.fill('stopped', '', h('div', { class: 'name' }, h('h1', {}, again ? 'No picture' : 'One moment'), h('p', { class: 'where' }, again ? 'The graphics card stopped twice. Close other tabs and games that use it, then load the page again.' : 'The graphics card stopped answering. The picture is being built again.')), h('div', { class: 'sides' }, again ? b : ''))
    if (again) b.focus()
  }
  /** Gone, once it has been up long enough. */
  async hide() { const mine = ++this.turn, left = this.since + SHORTEST - performance.now(); if (left > 0) await new Promise(r => setTimeout(r, left)); if (mine === this.turn) this.root.classList.add('off') }
}

/** What a gun can do, in one line and as bars that come straight from the rules. A long bar is always the better one. */
import * as L from '../../shared/layout.ts'
import { h } from './kit.ts'

const G = L.Gun
type Numbers = ArrayLike<number>
type Stat = { name: string; size: (g: Numbers) => number; say: (g: Numbers) => string }
const less = (x: number, half: number) => 1 / (1 + x / half), turn = (x: number) => `${((x * 180) / Math.PI).toFixed(2)}°`
/** The kick once the gun has settled into a burst, which is what one fights with. */
const kick = (g: Numbers, k: number) => g[k] * g[G.calm]
/** How far from the middle a shot from the hip may go while one stands: as wide as the crosshair. */
const cone = (g: Numbers) => g[G.hip] + g[G.aimed]
/** Left column, then right: what the gun does to them, and what it is like to carry. */
export const STATS: readonly Stat[] = [
  { name: 'Damage', size: g => Math.sqrt((g[G.near] * g[G.pellets]) / 110), say: g => { const n = Math.ceil(100 / (g[G.near] * g[G.pellets])); return `${n} ${n > 1 ? 'hits' : 'hit'}` } },
  { name: 'Fire rate', size: g => 60 / g[G.gap] / 950, say: g => `${Math.round(60 / g[G.gap] / 10) * 10}/min` },
  { name: 'Range', size: g => Math.sqrt((g[G.range_a] + g[G.range_b]) / 230), say: g => `${g[G.range_a].toFixed(g[G.range_a] < 10 ? 1 : 0)} m` },
  { name: 'Zoom', size: g => Math.log2(g[G.zoom]) / 2.2 + 0.06, say: g => `${g[G.zoom].toFixed(g[G.zoom] < 2 ? 2 : 1)}x` },
  { name: 'Magazine', size: g => Math.sqrt(g[G.mag] / 110), say: g => `${g[G.mag]}` },
  { name: 'Reload', size: g => 1 - (g[G.each] ? g[G.reload] * g[G.mag] : g[G.reload]) / 6, say: g => `${(g[G.each] ? g[G.reload] * g[G.mag] : g[G.reload]).toFixed(1)} s` },
  { name: 'ADS speed', size: g => 1 - (g[G.ads] - 0.08) / 0.62, say: g => `${Math.round(g[G.ads] * 1000)} ms` },
  { name: 'Vertical recoil', size: g => less(kick(g, G.kick_p), 0.0045), say: g => turn(kick(g, G.kick_p)) },
  { name: 'Horizontal recoil', size: g => less(kick(g, G.kick_y), 0.003), say: g => turn(kick(g, G.kick_y)) },
  { name: 'Hip fire', size: g => less(cone(g), 0.045), say: g => turn(cone(g)) },
  { name: 'Move speed', size: g => (g[G.move_by] - 0.75) / 0.4, say: g => `${Math.round(g[G.move_by] * 100)}%` },
  { name: 'ADS move speed', size: g => (g[G.move_by] * g[G.aim_by] - 0.28) / 0.72, say: g => `${Math.round(g[G.move_by] * g[G.aim_by] * 100)}%` },
]
/** What each gun is for, in one line. */
export const GUN_LINES: Record<number, string> = {
  0: 'Assault rifle. Steady at any range.', 1: 'Submachine gun. Best at close range.', 2: 'Bolt-action sniper rifle. One hit above the legs kills.', 3: 'Marksman rifle. Kills in two or three hits.',
  4: 'Pistol. Fast to draw when your primary is empty.', 5: 'Pump-action shotgun. Kills in one shot up close.', 6: 'Machine gun. Slow to aim, with the largest magazine.',
  7: 'Light assault rifle. Fast to aim, best up to mid range.', 8: 'Submachine gun with more range than most.', 9: 'A cat. Lasers when he miaows. Hold him steady first and he takes the wall as well.',
}
/** The same for a gun with its parts on, as the rules see it: what the Verdict promises holds as far as they let it. */
export const gunLine = (gun: number, g: Numbers) => (gun === 2 && g[G.far] < 100 ? `Bolt-action sniper rifle. Beyond ${g[G.range_a].toFixed(0)} m a body takes two shots.` : GUN_LINES[gun])
/** How much a number has changed, as it is written: "+25" for 255 ms that became 280 ms. Nothing where the written numbers are the same. */
export const gap = (s: Stat, now: Numbers, was: Numbers) => { const a = s.say(now), d = parseFloat(a) - parseFloat(s.say(was)), n = Math.abs(d).toFixed(/\.(\d+)/.exec(a)?.[1].length ?? 0); return +n ? `${d > 0 ? '+' : '-'}${n}` : '' }
export const cap = (x: number) => Math.max(0.03, Math.min(1, x))
export class Bars {
  readonly root = h('div', { class: 'bars' }); private rows
  constructor() {
    this.rows = STATS.map(s => { const base = h('i'), more = h('i', { class: 'more' }), said = h('em'), row = h('div', { class: 'stat' }, h('span', {}, s.name), h('s', { class: 'meter' }, base, more), said); this.root.append(row); return { row, base, more, said } })
  }
  /** `now` against `was`: what got better is green, what got worse is red. For a single part, all that stays the same steps back. */
  show(now: Numbers, was: Numbers, one: boolean) {
    let better = 0, worse = 0
    STATS.forEach((s, i) => {
      const { row, base, more, said } = this.rows[i], a = cap(s.size(now)), b = cap(s.size(was)), d = Math.abs(a - b) < 0.002 ? 0 : Math.sign(a - b), lo = Math.min(a, b)
      if (d > 0) better++; if (d < 0) worse++
      base.style.setProperty('--at', `${(d ? lo : a) * 100}%`); more.style.setProperty('--from', `${lo * 100}%`); more.style.setProperty('--at', `${d ? Math.max(1.2, Math.abs(a - b) * 100) : 0}%`)
      row.className = `stat ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`; said.replaceChildren(h('small', {}, d ? gap(s, now, was) : ''), s.say(now))
    })
    this.root.classList.toggle('one', one && better + worse > 0)
  }
}

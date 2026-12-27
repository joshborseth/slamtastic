/** The lower third: whoever we are with, what they hold and how it goes for them. It opens when we come to them and folds down to one line after a while. */
import { bits, PERKS } from '../../../shared/gear.ts'
import { modeCols } from '../../../shared/modes.ts'
import { GUN_NAMES } from '../../gfx/guns.ts'
import { ALARM, FIGHT, HOT, LEAN, NIGHT, SOFT, WHITE, type Ink } from '../../hud/ink.ts'
import { ease, part, say } from '../../hud/say.ts'
import { sideColour } from './bar.ts'
import type { Shown } from './types.ts'

const OPEN = 7
export class Third {
  private seat = -1; private age = 0; private open = 0; private hp = 0; private stats: [string, string][] = []
  /** Tells their numbers again. */
  again() { this.age = 0 }
  frame(d: Ink, s: Shown, dt: number) {
    const p = s.of(s.seat); if (!p || s.kind === 'above') { this.seat = -1; return }
    if (p.seat !== this.seat) { this.seat = p.seat; this.age = 0; this.open = 0; this.hp = p.hp } this.age += dt; this.open = part(this.open, this.age > 0.25 && this.age < OPEN ? 1 : 0, dt, 11); this.hp = part(this.hp, p.up ? p.hp : 0, dt, 20)
    const { E } = d, c = sideColour(p.team), k = ease(this.age / 0.22), w = 46 * E, h = 4 * E, more = 2.5 * E * this.open, x = Math.round(d.W / 2 - w / 2), y = Math.round(d.H - Math.max(d.Y, s.low) - h - more + (1 - k) * 2 * E); d.fade = k
    // Name plate, then the gun with its rounds.
    const g = LEAN * h; d.plate(x, y, w, h, NIGHT, 0.86, g, g); d.plate(x, y, 4.6 * E, h, c, 1, g, g); d.own(p.patch, x + 2.3 * E, y + h / 2, 3.1 * E); d.plate(x + g - 0.05 * E, y + h - 0.32 * E, ((w - 2 * g) * this.hp) / 100, 0.32 * E, p.hp < 35 ? FIGHT : c, 1, 0.05 * E, -0.05 * E)
    const nx = x + 5.6 * E, nw = d.text('word', p.name, nx, y + 1.45 * E, WHITE, 1, 0, Math.min(0.82, (18 * E) / Math.max(1, d.wide('word', p.name)))); d.text('body', s.sides[p.team], nx, y + 2.95 * E, c); if (p.streak > 2) { const sx = nx + nw + 1.3 * E; d.sign('flame', sx + 0.4 * E, y + 1.45 * E, 1.4 * E, HOT); d.text('lead', say(p.streak), sx + 1.4 * E, y + 1.45 * E, HOT) }
    const rx = x + w - 1.5 * E, dry = p.mag > 0 && p.ammo / p.mag < 0.26; if (p.up) {
      if (p.carry && s.mode === 2) d.text('lead', 'Carries the core', rx, y + 1.5 * E, HOT, 1, 1); else { const mw = d.text('body', `/ ${p.mag}`, rx, y + 1.6 * E, SOFT, 1, 1), aw = d.text('score', say(p.ammo), rx - mw - 0.4 * E, y + 1.42 * E, dry ? ALARM : WHITE, 1, 1, 0.94), gun = `arm${p.gun}`; d.flipped(gun, rx - mw - aw - 1.2 * E - d.across(gun, 1.9 * E) / 2, y + 1.45 * E, 1.9 * E, WHITE) }
      d.text('body', p.reload > 0 ? 'Reloading' : (GUN_NAMES[p.gun] ?? ''), rx, y + 2.95 * E, p.reload > 0 ? HOT : SOFT, 1, 1)
    } else d.text('lead', p.spawn > 0 ? `Respawn in ${p.spawn.toFixed(1)}` : 'Dead', rx, y + h / 2 - 0.2 * E, SOFT, 1, 1)
    let hx = x + 27.2 * E; if (p.up) d.text('tiny', 'HP', hx - 0.7 * E, y + 1.72 * E, SOFT); d.text('score', say(Math.round(this.hp)), hx - 1.1 * E, y + 1.42 * E, p.hp < 35 && p.up ? FIGHT : WHITE, p.up ? 1 : 0.4, 1, 0.94); for (const i of bits(p.perks)) if (i < PERKS.length) { d.sign(`perk${i}`, hx - 3.6 * E, y + 2.95 * E, 1.15 * E, SOFT); hx += 1.4 * E }
    if (this.open > 0.03) {
      const col = modeCols(s.mode), sy = y + h; d.plate(x + g, sy, w - 2 * g, more, NIGHT, 0.72, LEAN * more, LEAN * more); this.stats = [['Kills', say(p.kills)], ['Deaths', say(p.deaths)], ['Assists', say(p.assists)], ['K/D', (p.kills / Math.max(1, p.deaths)).toFixed(2)], ['Damage', `${p.damage}`], ...col.map((q): [string, string] => [q.label, q.value(p.objA, p.objB)])]
      const step = (w - 4 * E) / this.stats.length; d.fade = k * Math.max(0, this.open * 2 - 1); this.stats.forEach(([a, b], i) => { const at = x + 2 * E + (i + 0.5) * step, bw = d.wide('bold', b, 1.15), aw = d.wide('body', a) + 0.5 * E; d.text('body', a, at - (aw + bw) / 2, sy + more / 2, SOFT); d.text('bold', b, at - (aw + bw) / 2 + aw, sy + more / 2, WHITE, 1, 0, 1.15) })
    }
    d.fade = 1
  }
}

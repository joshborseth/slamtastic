/** What a side tells each other without a voice: eight calls on a wheel, and the lines that say who called what. The number of a call goes over the wire, each page finds the words for it. */
import * as L from '../../shared/layout.ts'
import { DARK, HOT, INK, NIGHT, OURS, OUR_NAME, SOFT, THEIRS, type Ink } from './ink.ts'
import type { Icon } from './icons.ts'
import { ease } from './say.ts'
import type { Ping } from './types.ts'

/** The numbers of the calls, clockwise from the top. 0 is a plain mark. */
export const CALL = { next: 1, shot: 2, behind: 3, help: 4, hold: 5, thing: 6, push: 7, going: 8 } as const
/** `foe`: it is about an enemy. `me`: it stands over whoever called, not where they looked. Some have words of their own in a mode. */
export const CALLS: Record<number, { icon: Icon; text: string; in?: Partial<Record<number, string>>; foe?: boolean; me?: boolean }> = {
  1: { icon: 'trade', text: 'Rotate' }, 2: { icon: 'head', text: 'One shot', foe: true }, 3: { icon: 'fight', text: 'Behind us', foe: true }, 4: { icon: 'cross', text: 'Need help', me: true },
  5: { icon: 'defend', text: 'Hold here', in: { [L.M_ZONE]: 'Hold the hill' } }, 6: { icon: 'zone', text: 'Here', in: { [L.M_ZONE]: 'Break the hill', [L.M_FUSE]: 'Bomb here', [L.M_DUNK]: 'Core here', [L.M_CTRL]: 'Take the zone' } }, 7: { icon: 'far', text: 'Push' }, 8: { icon: 'home', text: 'On my way', me: true },
}
export const words = (call: number, mode: number) => { const c = CALLS[call]; return c ? (c.in?.[mode] ?? c.text) : '' }
/** Which call lies that way, or 0 in the middle. */
export function callOf(x: number, y: number) { return Math.hypot(x, y) < 0.35 ? 0 : (Math.round((Math.atan2(x, y) / (2 * Math.PI)) * 8 + 8) % 8) + 1 }

export class Wheel {
  private age = 0
  /** `at` is where the stick or the mouse points, up is +y, or null while it is closed. */
  frame(d: Ink, at: { x: number; y: number } | null, mode: number, dt: number) {
    if (!at) { this.age = 0; return }
    const { E } = d, k = ease((this.age += dt) / 0.1), x = d.W / 2, y = d.H / 2, r = Math.min(11.5 * E, d.H * 0.27) * (0.9 + 0.1 * k), on = callOf(at.x, at.y), d0 = d.fade; d.fade *= k
    for (let i = 1; i <= 8; i++) {
      const c = CALLS[i], turn = ((i - 1) * Math.PI) / 4 - Math.PI / 2, px = x + Math.cos(turn) * r * 1.18, py = y + Math.sin(turn) * r, hot = i === on, text = words(i, mode), w = Math.max(8.4 * E, d.wide('bold', text) + 1.6 * E), h = 3.9 * E, tone = hot ? DARK : c.foe ? THEIRS : INK
      d.slab(px - w / 2, py - h / 2, w, h, hot ? HOT : NIGHT, hot ? 1 : 0.8); d.sign(c.icon, px, py - 0.75 * E, 1.6 * E, tone, 1, hot ? 0 : 0.8); d.text('bold', text, px, py + 1.1 * E, hot ? DARK : INK, 1, 0.5, 1, hot ? 0 : 0.85)
    }
    const l = Math.min(1, Math.hypot(at.x, at.y)); d.sign('disc', x, y, 3 * E, NIGHT, 0.7, 0); if (l > 0.1) d.sign('dart', x + (at.x / Math.hypot(at.x, at.y)) * l * 2.4 * E, y - (at.y / Math.hypot(at.x, at.y)) * l * 2.4 * E, 1.1 * E, on ? HOT : INK, 1, 1, Math.atan2(at.x, at.y)); else d.sign('disc', x, y, 0.5 * E, INK, 1, 0)
    d.fade = d0
  }
}
/** For so long a line can be read, in seconds, and so many at once. */
const READ = 4.5, LINES = 3
export class Chatter {
  private lines: { name: string; text: string; foe: boolean; age: number }[] = []
  clear() { this.lines = [] }
  add(name: string, text: string, foe: boolean) { this.lines = [{ name, text, foe, age: 0 }, ...this.lines.filter(l => l.name !== name)].slice(0, LINES) }
  /** Below the small map, the newest on top. */
  frame(d: Ink, x: number, y: number, dt: number) {
    const { E } = d, h = 1.7 * E
    for (const [i, l] of this.lines.entries()) {
      l.age += dt; const a = Math.min(ease(l.age / 0.12), (READ - l.age) / 0.4); if (a <= 0) continue
      const nw = d.wide('bold', l.name), w = nw + d.wide('body', l.text) + 2 * E, at = y + i * (h + 0.16 * E), dx = (1 - ease(l.age / 0.14)) * -1.5 * E; d.slab(x + dx, at, w, h, NIGHT, 0.74 * a); d.slab(x + dx, at, 0.22 * E, h, l.foe ? THEIRS : OURS, a)
      d.text('bold', l.name, x + dx + 0.75 * E, at + h / 2, OUR_NAME, a); d.text('body', l.text, x + dx + 1.25 * E + nw, at + h / 2, l.age < 1.2 ? INK : SOFT, a)
    }
    while (this.lines.length && this.lines[this.lines.length - 1].age > READ) this.lines.pop()
  }
}
/** The sign of a mark: what was called, or a plain one. */
export const signOf = (p: Ping): Icon | '' => CALLS[p.call]?.icon ?? ''

/** Words that come and go over the broadcast, the frame of a replay, the leaf that turns between two pictures, and what the keys do. */
import { DARK, HOT, INK, LEAN, NIGHT, SOFT, WHITE, type Ink } from '../../hud/ink.ts'
import { ease } from '../../hud/say.ts'
import type { Icon } from '../../hud/icons.ts'
import type { PadButton } from '../../input/layouts.ts'
import { sideColour } from './bar.ts'
import type { Shown } from './types.ts'

type Call = { icon: Icon; a: string; b: string; team: number; age: number; long: number }
/** How long a leaf takes to pass, and when it covers everything. */
const LEAF = 0.62, HALF = 0.3
/** What the keys do. The last says whether it stands in the short list over the picture. */
export const KEYS: readonly [key: string, what: string, short?: boolean][] = [['1-8', 'Player', true], ['V', 'First or third person', true], ['F', 'Free camera', true], ['M', 'Overhead', true], ['Shift+1-9', 'Camera spots', true], ['N', 'Save spot', true], ['G', 'Director', true], ['R', 'Replay', true], ['O', 'Outlines', true], ['U', 'Names', true], ['B', 'Score and teams', true], ['H', 'Show or hide help', true], ['Z X', 'Player before, next'], ['T', 'Player card'], ['L', 'Follow a player']]
/** What a coach has of them. */
export const COACH_KEYS: typeof KEYS = [['1-4', 'Player', true], ['Z X', 'Player before, next', true], ['V', 'First or third person', true], ['U', 'Names', true], ['B', 'Score and team', true], ['H', 'Show or hide help', true], ['T', 'Player card'], ['Esc', 'Scoreboard', true]]
export const FILM_KEYS: readonly [key: string, what: string][] = [['Space', 'Play or pause'], ['\u2190 \u2192', 'Back or on 5 seconds'], ['\u2191 \u2193', 'Speed'], [', .', 'One frame'], ['Tab', 'Next moment'], ['Y', 'Next death'], ['[ ]', 'Clip start, end'], ['K', 'Save clip'], ['J', 'Notes']]
/** The same on a controller. */
export const PAD_KEYS: readonly [buttons: PadButton[], what: string][] = [[['lb', 'rb'], 'Player before, next'], [['a'], 'Change camera'], [['y'], 'Overhead'], [['x'], 'Replay'], [['back'], 'Director'], [['r3'], 'Follow a player'], [['lt', 'rt'], 'Fly down, up'], [['l3'], 'Fly faster']]
export const PAD_COACH: typeof PAD_KEYS = [[['lb', 'rb'], 'Player before, next'], [['a'], 'First or third person'], [['start'], 'Scoreboard']]
export const PAD_FILM: readonly [buttons: PadButton[], what: string][] = [[['b'], 'Play or pause'], [['left', 'right'], '5 seconds back, on'], [['down', 'up'], 'Speed'], [['lt', 'rt'], 'Moment before, next'], [['l3'], 'Next death']]
export class Calls {
  private list: Call[] = []; private leaf = 9; private then: (() => void) | null = null
  clear() { this.list = [] }
  /** Takes one back that is no longer true. */
  drop(icon: Icon) { this.list = this.list.filter(c => c.icon !== icon) }
  say(icon: Icon, a: string, b = '', team = 2, long = 3.2) { this.list = this.list.filter(c => c.a !== a).slice(-1); this.list.push({ icon, a, b, team, age: 0, long }) }
  /** A leaf passes over the picture. Whatever has to jump does so behind it. */
  turn(then: () => void) { if (this.then) this.then(); this.then = then; this.leaf = 0 }
  frame(d: Ink, s: Shown, dt: number) {
    const { E } = d; for (const c of this.list) c.age += dt; this.list = this.list.filter(c => c.age < c.long)
    this.list.forEach((c, i) => {
      const k = Math.min(ease(c.age / 0.22), Math.max(0, (c.long - c.age) / 0.25)), w = Math.max(d.wide('lead', c.a, 1.1), d.wide('body', c.b)) + 6 * E, h = (c.b ? 3.4 : 2.5) * E, x = d.W / 2 - (w * k) / 2, y = d.H * 0.17 + i * 3.8 * E, g = LEAN * h, col = sideColour(c.team)
      d.plate(x, y, w * k, h, NIGHT, 0.84 * k, g, g); d.plate(x, y, 3.2 * E * k, h, c.team < 2 ? col : INK, k, g, g); d.fade = Math.max(0, k * 2 - 1); d.sign(c.icon, x + 1.65 * E, y + h / 2, 1.8 * E, c.team < 2 ? WHITE : DARK, 1, c.team < 2 ? 0.85 : 0); d.text('lead', c.a, x + 4.2 * E, y + (c.b ? 1.2 * E : h / 2), WHITE, 1, 0, 1.1); d.text('body', c.b, x + 4.2 * E, y + 2.5 * E, SOFT); d.fade = 1
    })
    if (s.replay >= 0) {
      // Nobody may take a replay for the match.
      const t = Math.round(0.3 * E), W = d.W, H = d.H; for (const [x, y, w, h] of [[0, 0, W, t], [0, H - t, W, t], [0, t, t, H - 2 * t], [W - t, t, t, H - 2 * t]]) d.slab(x, y, w, h, HOT); d.slab(0, H - t, W * s.replay, t, WHITE)
      const word = s.speed < 1 ? `Replay, 1/${Math.round(1 / s.speed)} speed` : 'Replay', w = d.wide('lead', word) + 2.6 * E, y = d.H * 0.135; d.plate(W / 2 - w / 2, y, w, 2.1 * E, HOT, 1, LEAN * 2.1 * E, LEAN * 2.1 * E); d.text('lead', word, W / 2, y + 1.05 * E, DARK, 1, 0.5, 1, 0)
    }
    if (s.live && !s.running) { d.text('lead', 'Paused', d.W / 2, d.H * 0.2, HOT, 1, 0.5) }
    if (s.help) this.keys(d, s)
    if (this.leaf < LEAF) {
      this.leaf += dt; if (this.leaf >= HALF && this.then) { const f = this.then; this.then = null; f() }
      const k = this.leaf / LEAF, H = d.H, lean = 0.42, wide = d.W + H * lean, x = -wide + (k * 1.06) * (d.W + wide) - H * lean * 0.5; for (const [off, c, w] of [[0, NIGHT, wide], [wide, HOT, 1.6 * E], [-1.6 * E, HOT, 1.6 * E], [wide + 2.4 * E, WHITE, 0.5 * E]] as const) d.slab(x + off, 0, w, H, c, 1, lean)
    }
  }
  private keys(d: Ink, s: Shown) {
    const { E } = d, list = (s.coach ? COACH_KEYS : KEYS).filter(k => k[2]).map(([k, t]) => [k, k === 'G' && s.auto ? 'Director off' : k === 'H' ? 'Hide help' : t]), pad = 0.5 * E, gap = 1.1 * E
    const wide = list.map(([k, t]) => d.wide('bold', k, 0.9) + 2 * pad + d.wide('body', t, 0.9) + 0.5 * E), rows: number[][] = [[]]; let w = 0; for (const [i, q] of wide.entries()) { if (w + q > d.W * 0.42) { rows.push([]); w = 0 } rows[rows.length - 1].push(i); w += q + gap }
    rows.forEach((r, n) => { let x = d.W / 2 - (r.reduce((a, i) => a + wide[i] + gap, -gap)) / 2; const y = d.H - Math.max(d.Y, s.low) - (s.kind === 'above' ? 1.2 : 8.6) * E - (rows.length - 1 - n) * 1.9 * E; for (const i of r) { const [k, t] = list[i], kw = d.wide('bold', k, 0.9) + 2 * pad; d.slab(x, y - 0.75 * E, wide[i] + 0.4 * E, 1.5 * E, NIGHT, 0.66); d.slab(x, y - 0.75 * E, kw, 1.5 * E, INK, 0.95); d.text('bold', k, x + kw / 2, y, DARK, 1, 0.5, 0.9, 0); d.text('body', t, x + kw + 0.4 * E, y, INK, 1, 0, 0.9); x += wide[i] + gap } })
  }
}

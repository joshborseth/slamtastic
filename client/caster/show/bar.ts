/** The bar on top: both teams with their points and the maps they have won, the clock, and what the mode is about right now. Nobody is "us" here. */
import * as L from '../../../shared/layout.ts'
import { inRounds, MODES, stakeOf } from '../../../shared/modes.ts'
import { DARK, FIGHT, HOT, INK, LEAN, NIGHT, OURS, SOFT, THEIRS, WHITE, type Ink } from '../../hud/ink.ts'
import { clamp01, ease, part, say } from '../../hud/say.ts'
import { SCRAP } from '../../hud/top.ts'
import { floats } from '../../match/util.ts'
import type { Shown } from './types.ts'

const M = L.Match
export const sideColour = (team: number) => (team === 0 ? OURS : team === 1 ? THEIRS : INK)
const time = (s: number) => { const n = Math.max(0, Math.ceil(s)); return `${Math.floor(n / 60)}:${say(100 + (n % 60)).slice(1)}` }
export class Bar {
  private was = [-1, -1]; private bump = [9, 9]; private lead = [0, 0]
  clear() { this.was = [-1, -1]; this.bump = [9, 9] }
  frame(d: Ink, s: Shown, dt: number) {
    const { E } = d, m = s.at.match, f = floats(m), x = Math.round(d.W / 2), y = d.Y, h = Math.round(3.1 * E), cw = 7.8 * E, sw = 5 * E, nw = 13 * E, rounds = inRounds(s.mode), score = [m[M.score_a], m[M.score_b]], bomb = s.mode === L.M_FUSE && m[M.thing] === 3, phase = m[M.phase]
    const g = LEAN * h, cut = g / 2, left = bomb ? f[M.thing_t] : phase === 1 ? f[M.clock] : f[M.phase_t], blink = bomb && left % 1 > 0.5; d.plate(x - cw / 2 - cut, y, cw + g, h, bomb ? (blink ? 0xc8230c : 0x8a1306) : NIGHT, bomb ? 0.94 : 0.82, -g, -g)
    d.text('lead', phase === 3 ? 'Final' : bomb ? Math.max(0, left).toFixed(1) : time(left), x, y + 1.16 * E, bomb ? WHITE : phase === 1 && left <= 15 && !rounds ? HOT : INK, 1, 0.5, 1.2)
    d.text('tiny', bomb ? `Bomb at ${s.map.sites[m[M.site]] ?? ''}` : phase === 2 ? 'Round over' : rounds ? `Round ${s.round}` : s.series ? `${MODES[s.mode].name}, map ${s.series.at + 1}` : MODES[s.mode].name, x, y + 2.42 * E, bomb ? WHITE : SOFT, 1, 0.5, 0.92)
    const stake = stakeOf(s.mode, score[0], score[1], s.limit, !!m[M.overtime]), need = s.series ? (s.series.plan.length + 1) / 2 : 0
    for (const i of [0, 1]) {
      const n = score[i], c = sideColour(i), dir = i ? 1 : -1, lean = i ? -LEAN : LEAN, l = i ? x + cw / 2 : x - cw / 2 - sw, nl = i ? l + sw : l - nw
      if (n !== this.was[i]) { if (this.was[i] >= 0) this.bump[i] = 0; this.was[i] = n } this.bump[i] += dt; const k = 1 - ease(this.bump[i] / 0.35)
      d.slab(nl, y, nw, h, NIGHT, 0.82, lean); d.slab(nl, y + h - 0.2 * E, nw, 0.2 * E, c, 1, lean); d.slab(l, y, sw, h, c, 0.94, lean); if (k > 0) d.slab(l, y, sw, h, WHITE, 0.6 * k, lean); d.text('score', say(n), l + sw / 2, y + h / 2, WHITE, 1, 0.5, 1.1 + 0.3 * k)
      const inner = i ? nl + 1.1 * E : nl + nw - 1.1 * E; d.text('lead', s.sides[i], inner, y + 1.24 * E, WHITE, 1, i ? 0 : 1, Math.min(1, (nw - 2.4 * E) / Math.max(1, d.wide('lead', s.sides[i]))))
      const role = rounds ? (m[M.attack] === i ? 'Attack' : 'Defend') : '', word = stake === 'final' || stake === (i ? 'theirs' : 'ours') ? 'Match point' : role; d.text('tiny', word, inner, y + 2.34 * E, word === 'Match point' ? HOT : SOFT, 1, i ? 0 : 1, 0.96)
      for (let w = 0; w < need; w++) { const won = w < s.series!.wins[i], at = x + dir * (cw / 2 + sw + 0.8 * E + w * 1.5 * E); d.slab(i ? at : at - 1.3 * E, y + h + 0.18 * E, 1.3 * E, 0.42 * E, won ? c : NIGHT, won ? 1 : 0.7, lean) }
    }
    const top = y + h + 0.18 * E
    if (s.mode === L.M_ZONE) this.hill(d, s, m, f, x, top); else if (s.mode === L.M_CTRL) this.control(d, s, m, f, x, top, dt); else if (s.mode === L.M_FUSE) this.fuse(d, s, m, x, top); else if (s.mode === L.M_DUNK) this.core(d, s, m, f, x, top)
  }
  /** Hardpoint: this hill, whose it is and for how long, then where the next one is. */
  private hill(d: Ink, s: Shown, m: Uint32Array, f: Float32Array, x: number, y: number) {
    const { E } = d, at = m[M.zone], many = s.map.zones.length, team = m[M.zone_team], c = team === 2 ? FIGHT : sideColour(team), left = f[M.zone_t], soon = left <= SCRAP, h = 2.1 * E, mid = y + h / 2, cw = 3.8 * E, w = 11 * E, g = LEAN * h, full = team < 3
    d.plate(x - cw / 2 - w, y, w, h, NIGHT, 0.82, g, 0); if (full) d.plate(x - cw / 2 - w, y, w, h, c, 0.4, g, 0); d.plate(x + cw / 2, y, w, h, NIGHT, 0.66, 0, g); d.slab(x - cw / 2, y, cw, h, soon ? HOT : full ? c : INK, 1); const dark = soon || !full || team === 2
    d.text('lead', say(Math.max(0, Math.ceil(left))), x, mid, dark ? DARK : WHITE, 1, 0.5, 1.05, dark ? 0 : 0.85)
    const name = team === 2 ? 'Contested' : s.map.zones[at] ?? ''; d.sign(team === 2 ? 'fight' : 'zone', x - cw / 2 - w + 1.5 * E, mid, 1.3 * E, full ? WHITE : INK); d.text('bold', name, x - cw / 2 - 0.7 * E, mid, INK, 1, 1, 1.05)
    d.text('tiny', 'Next', x + cw / 2 + 0.8 * E, mid, soon ? HOT : SOFT); d.text('bold', s.map.zones[(at + 1) % many] ?? '', x + cw / 2 + 3.4 * E, mid, soon ? HOT : SOFT, 1, 0, 1.05)
  }
  /** Control: both zones in their three parts, with the lives of either side beside them. */
  private control(d: Ink, s: Shown, m: Uint32Array, f: Float32Array, x: number, y: number, dt: number) {
    const { E } = d, h = 2.3 * E, w = 9.4 * E, atk = m[M.attack], names = s.map.points ?? s.map.sites
    for (const i of [0, 1]) {
      const done = f[i ? M.cap_b : M.cap_a], who = m[i ? M.at_b : M.at_a], c = done >= 1 ? sideColour(atk) : who === 2 ? FIGHT : who === atk ? sideColour(atk) : INK, l = i ? x + 0.12 * E : x - w - 0.12 * E, lean = i ? -LEAN : LEAN; this.lead[i] = part(this.lead[i], done, dt, 10)
      d.slab(l, y, w, h, NIGHT, 0.82, lean); if (who === 2 || who === atk || done >= 1) d.slab(l, y, w, h, c, 0.36, lean)
      d.text('lead', 'AB'[i], i ? l + 1.2 * E : l + w - 1.2 * E, y + h / 2, WHITE, 1, 0.5, 1); const from = i ? l + 2.4 * E : l + 0.9 * E, step = (w - 3.4 * E) / L.PARTS
      d.text('tiny', done >= 1 ? 'Captured' : who === 2 ? 'Contested' : names[i], i ? from : from + step * L.PARTS, y + 0.72 * E, who === 2 ? FIGHT : INK, 1, i ? 0 : 1, 0.95)
      for (let p = 0; p < L.PARTS; p++) { const k = clamp01(this.lead[i] * L.PARTS - p); d.slab(from + p * step, y + 1.4 * E, step - 0.2 * E, 0.42 * E, INK, 0.2); d.slab(from + p * step, y + 1.4 * E, (step - 0.2 * E) * k, 0.42 * E, sideColour(atk)) }
      const n = m[i ? M.lives_b : M.lives_a], lw = 4.8 * E, ll = i ? l + w + 0.1 * E : l - lw - 0.1 * E, few = n <= 5; d.slab(ll, y, lw, h, NIGHT, 0.82, lean); d.sign('life', ll + 1.4 * E, y + h / 2, 1.3 * E, sideColour(i)); d.text('lead', say(n), ll + lw - 1 * E, y + h / 2, few ? HOT : WHITE, 1, 1, 1)
    }
  }
  /** Search and Destroy: how many still stand on either side, and who works on the bomb. The coach of the defenders does not know where it is until it is planted. */
  private fuse(d: Ink, s: Shown, m: Uint32Array, x: number, y: number) {
    const { E } = d, h = 2 * E, { up } = s, work = s.of(m[M.worker]), carrier = m[M.thing] === 1 ? s.of(m[M.thing_by]) : undefined, lost = m[M.phase] === 1 && m[M.thing] !== 1 && (!s.coach || m[M.attack] === 0)
    const text = work?.work ? `${work.name} ${m[M.thing] === 3 ? 'defuses' : 'plants'}` : m[M.thing] === 3 ? 'Planted' : carrier ? `${carrier.name} has the bomb` : lost ? 'Bomb dropped' : '', w = Math.max(9 * E, d.wide('body', text) + 1.8 * E)
    for (const i of [0, 1]) { const l = i ? x + w / 2 + 0.1 * E : x - w / 2 - 3.1 * E; d.slab(l, y, 3 * E, h, sideColour(i), up[i] ? 0.94 : 0.35, i ? -LEAN : LEAN); d.text('lead', say(up[i]), l + 1.5 * E, y + h / 2, WHITE, up[i] ? 1 : 0.6, 0.5, 1) }
    const g = LEAN * h; d.plate(x - w / 2 - g / 2, y, w + g, h, NIGHT, 0.82, -g, -g); d.text('body', text || 'Alive', x, y + h / 2, work?.work ? HOT : text ? INK : SOFT, 1, 0.5)
  }
  private core(d: Ink, s: Shown, m: Uint32Array, f: Float32Array, x: number, y: number) {
    const { E } = d, h = 2 * E, held = m[M.thing] === 1 ? s.who(m[M.thing_by]) : undefined, lock = m[M.thing] === 0 && f[M.thing_t] < 0 ? Math.ceil(-f[M.thing_t]) : 0, text = held ? `${held.name} has the core` : lock ? `Core opens in ${lock}` : 'Core is loose', w = Math.max(10 * E, d.wide('body', text) + 4 * E), g = LEAN * h, c = held ? sideColour(held.team) : INK
    d.plate(x - w / 2 - g / 2, y, w + g, h, NIGHT, 0.82, g, g); if (held) d.plate(x - w / 2 - g / 2, y, w + g, h, c, 0.36, g, g); d.sign('core', x - w / 2 + 1.5 * E, y + h / 2, 1.3 * E, held ? WHITE : HOT); d.text('body', text, x + 0.7 * E, y + h / 2, INK, 1, 0.5)
  }
}

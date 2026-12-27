/** Lines and words a team draws on the map from above, for a moment of a film. They belong to the picture, so a clip has them too. */
import { NOTES_MOST, type Note } from '../../shared/film.ts'
import { NIGHT, WHITE, type Ink } from '../hud/ink.ts'
import { api } from '../ui/api.ts'

export const COLOURS = [0xffe11a, 0xf4f1ea, 0x6fe39a, 0xff8a3a] as const
/** How long a note stands, in seconds, and how far a point may be from a line that leaves it out, in metres. */
export const STANDS = 8; const FINE = 0.25
/** Leaves out the points of a line that are no corners. `l` is x, z, x, z. */
export function plain(l: readonly number[]): number[] {
  const n = l.length / 2; if (n < 3) return [...l]
  const ax = l[0], az = l[1], bx = l[(n - 1) * 2], bz = l[(n - 1) * 2 + 1], dx = bx - ax, dz = bz - az, long = Math.hypot(dx, dz); let far = 0, at = 0
  for (let i = 1; i < n - 1; i++) { const x = l[i * 2] - ax, z = l[i * 2 + 1] - az, d = long > 0.01 ? Math.abs(x * dz - z * dx) / long : Math.hypot(x, z); if (d > far) { far = d; at = i } }
  return far < FINE ? [ax, az, bx, bz] : [...plain(l.slice(0, at * 2 + 2)).slice(0, -2), ...plain(l.slice(at * 2))]
}
export class Notes {
  list: Note[] = []
  /** Whose notes they are, 2 for one's own after watching, or -1 for somebody who was not in this match: then nobody keeps them. */
  team = -1; drawing = false; colour: number = COLOURS[0]
  /** What is drawn right now, and which note one is at. */
  private line: number[] | null = null; now: Note | null = null
  /** Something changed that the list beside the map has to show. */
  onChange = () => {}; onError = (_: string) => {}
  constructor(private film: string) {}
  load() { return api<{ team: number; notes: Note[] }>(`film/notes?id=${this.film}`).then(a => { const drawn = this.list.length > 0; this.team = a.team; this.list = [...a.notes, ...this.list]; if (drawn) this.keep(); else this.onChange() }, () => {}) }
  /** Gives them to one of the teams. */
  send(team: number) { return api(`film/notes?id=${this.film}&to=${team}`, { notes: this.list }) }
  private late = 0
  private keep() { this.onChange(); if (this.team < 0) return; clearTimeout(this.late); this.late = window.setTimeout(() => { if (JSON.stringify(this.list).length > NOTES_MOST) { this.onError('That is too much for one film.'); return } void api(`film/notes?id=${this.film}`, { notes: this.list }).catch((e: Error) => this.onError(e.message)) }, 700) }
  /** Lines drawn while the same moment stands belong together. `at` is in seconds from the start of the film. */
  from(at: number, x: number, z: number) {
    if (!this.now || at < this.now.from - 1 || at > this.now.till) { this.now = { from: Math.max(0, at - 0.2), till: at + STANDS, color: this.colour, text: '', lines: [] }; this.list.push(this.now); this.list.sort((a, b) => a.from - b.from) }
    this.now.color = this.colour; this.line = [x, z]
  }
  to(x: number, z: number) { const l = this.line; if (!l) return; const n = l.length; if (Math.hypot(x - l[n - 2], z - l[n - 1]) > 0.3 && n < 800) l.push(x, z) }
  end() { const l = this.line; this.line = null; if (l && l.length > 3) this.now!.lines.push(plain(l).map(v => Math.round(v * 10) / 10)); if (this.now && !this.now.lines.length && !this.now.text) this.list = this.list.filter(n => n !== this.now); this.keep() }
  say(n: Note, text: string) { n.text = text.slice(0, 80); this.keep() }
  drop(n: Note) { this.list = this.list.filter(x => x !== n); if (this.now === n) this.now = null; this.keep() }
  back() { const n = this.now; if (!n) return; n.lines.pop(); if (!n.lines.length && !n.text) this.drop(n); else this.keep() }

  /** `x` and `y` say where a place on the floor is in the picture. */
  frame(d: Ink, at: number, x: (x: number, z: number) => number, y: (x: number, z: number) => number) {
    const { E } = d
    for (const n of this.list) {
      const a = Math.min(1, (at - n.from) / 0.25, (n.till - at) / 0.5); if (a <= 0 && n !== this.now) continue
      const k = n === this.now && this.drawing ? 1 : a, live = n === this.now && this.line ? [this.line] : []; if (k <= 0) continue
      for (const l of [...n.lines, ...live]) for (const [w, c, al] of [[0.62 * E, NIGHT, 0.55 * k], [0.34 * E, n.color, k]] as const) for (let i = 0; i + 3 < l.length; i += 2) { const x0 = x(l[i], l[i + 1]), y0 = y(l[i], l[i + 1]), x1 = x(l[i + 2], l[i + 3]), y1 = y(l[i + 2], l[i + 3]), far = Math.hypot(x1 - x0, y1 - y0) || 1, over = (w * 0.3) / far; d.line(x0 - (x1 - x0) * over, y0 - (y1 - y0) * over, x1 + (x1 - x0) * over, y1 + (y1 - y0) * over, w, c, al) }
      const first = n.lines[0] ?? live[0]; if (n.text && first) { const px = x(first[0], first[1]), py = y(first[0], first[1]) - 1.7 * E, w = d.wide('bold', n.text) + 1.2 * E; d.slab(px - w / 2, py - 0.85 * E, w, 1.7 * E, NIGHT, 0.85 * k); d.slab(px - w / 2, py + 0.85 * E, w, 0.2 * E, n.color, k); d.text('bold', n.text, px, py, WHITE, k, 0.5) }
    }
  }
}

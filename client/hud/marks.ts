/** Signs that stand over places in the world, the names over friends, and the name of the enemy in the sights. */
import { Vector3 } from 'three'
import { FIGHT, INK, NIGHT, OURS, OUR_NAME, SOFT, THEIR_NAME, WHITE, type Ink } from './ink.ts'
import { part } from './say.ts'
import { toneOf } from './top.ts'
import type { Frame, Marker, Tag } from './types.ts'

const v = new Vector3()
export class Marks {
  private seen = new Map<string, number>(); private meters = new Map<number, string>(); private taken: number[] = []; private near = new Map<number, number>()
  private foe = ''; private foeAt = new Vector3(); private foeShown = 0; private foeAge = 0; private lift = 4
  clear() { this.seen.clear(); this.near.clear(); this.foe = ''; this.foeShown = 0 }

  frame(d: Ink, f: Frame, dt: number) {
    this.taken.length = 0; for (const t of f.tags) this.tag(d, t, f, dt); for (const m of f.marks) this.mark(d, m, f, dt); this.enemy(d, f, dt)
  }
  private mark(d: Ink, m: Marker, f: Frame, dt: number) {
    const { E, W, H } = d; v.copy(m.at).project(f.camera)
    // It stands on its place with all that is written under it, so it covers nobody there.
    const size = 2.6 * E * (m.far > 45 ? 0.86 : 1), ring = m.part !== undefined, words = size * 0.5 + (ring ? 0.98 : 0.78) * E, foot = m.borne ? 0 : words + 1.66 * E
    let x = v.x, y = v.y + (foot * 2) / H, edge = false, crowded = false
    if (v.z > 1 || Math.abs(x) > 0.93 || Math.abs(y) > 0.8) { if (v.z > 1) { x = -x; y = -Math.abs(y) - 0.4 } const k = Math.max(Math.abs(x) / 0.93, Math.abs(y) / (y > 0 ? 0.62 : 0.6), 1e-3); if (v.z > 1 || k > 1) { x /= k; y /= k; edge = true } }
    const px = (x * 0.5 + 0.5) * W; let py = (-y * 0.5 + 0.5) * H; if (m.borne && !edge) { d.sign(m.icon, px, py - 2.9 * E, 1.7 * E, FIGHT, f.scope ? 0.3 : 1, 1); return }
    // At the edge signs stand over one another, and one that makes way for a second may not land on a third.
    for (let i = this.on(px, py, H), way = 0, n = 0; i >= 0 && n < 5; i = this.on(px, py, H), n++) { if (!edge) { crowded = true; break } way ||= this.taken[i + 1] > H * 0.6 ? -1 : 1; py = this.taken[i + 1] + way * H * 0.08 }
    if (!m.here) this.taken.push(px, py)
    // Under the sights a sign must never hide who stands there, and whoever stands in the place needs no sign to it.
    const mid = Math.hypot((x * W) / H, Math.max(y - (foot * 2) / H, Math.min(0, y))), wish = m.here || (m.far < 3 && !edge) ? 0 : f.scope ? 0.25 : mid < 0.16 ? (f.ads > 0.6 ? 0.1 : 0.26) : f.ads > 0.6 ? 0.5 : 1, a = part(this.seen.get(m.id) ?? 0, wish, dt, 14); this.seen.set(m.id, a); if (a < 0.02) return
    const c = toneOf(m.tone)
    if (ring) { const r = size * 0.63; d.arc(px, py, r - 0.1 * E, r + 0.1 * E, 0, 4, NIGHT, 0.5 * a, 1.2); const half = Math.PI * Math.min(1, m.part!); if (half > 0.01) d.arc(px, py, r - 0.1 * E, r + 0.1 * E, half - Math.PI / 2, half, c, a, 1.2) }
    const s = size * (ring ? 0.88 : 1), ink = m.tone === 'open' ? INK : m.tone === 'ours' ? 0x04121d : m.tone === 'theirs' ? 0x1d0503 : 0x1a0f00
    if (m.tone === 'open') { d.sign('disc', px, py, s, NIGHT, 0.75 * a, 0); if (!ring) d.arc(px, py, s * 0.44, s * 0.47, 0, 4, INK, a, 1.2) } else d.sign(m.tone === 'ours' ? 'shield' : m.tone === 'theirs' ? 'diamond' : 'disc', px, py, m.tone === 'theirs' ? s * 1.16 : s, c, a, 0.7)
    const up = m.tone === 'ours' ? -0.03 * s : 0; if (m.letter) d.text('lead', m.letter, px, py + up, ink, a, 0.5, 1.02, m.tone === 'open' ? 0.85 : 0); else d.sign(m.icon, px, py + up, s * (m.tone === 'theirs' ? 0.52 : 0.6), ink, a, m.tone === 'open' ? 0.85 : 0)
    if (crowded) return
    let ty = py + words; if (!edge) { d.text('bold', m.label, px, ty, WHITE, a, 0.5, 0.94); ty += 1.16 * E } d.text('tiny', this.far(m.far), px, ty, SOFT, a, 0.5)
  }
  /** Which sign already stands there, or -1. */
  private on(x: number, y: number, H: number) { for (let i = 0; i < this.taken.length; i += 2) if (Math.abs(this.taken[i] - x) < H * 0.06 && Math.abs(this.taken[i + 1] - y) < H * 0.075) return i; return -1 }
  private far(n: number) { let s = this.meters.get(n); if (!s) this.meters.set(n, (s = `${n} m`)); return s }

  private tag(d: Ink, t: Tag, f: Frame, dt: number) {
    v.copy(t.at).project(f.camera); if (v.z > 1 || Math.abs(v.x) > 1.02 || Math.abs(v.y) > 1.05) return
    const { E } = d, x = (v.x * 0.5 + 0.5) * d.W, y = (-v.y * 0.5 + 0.5) * d.H, far = t.far > 26, mid = Math.hypot(x - d.W / 2, y - d.H / 2) < 5 * E, wish = f.scope ? 0.3 : (t.far > 55 ? 0.6 : 1) * (mid ? 0.35 : 1), a = part(this.near.get(t.seat) ?? wish, wish, dt, 14); this.near.set(t.seat, a)
    if (far) { d.sign('down', x, y - 0.36 * E, 0.8 * E, OURS, a); d.text('bold', t.name, x, y - 1.2 * E, OUR_NAME, a, 0.5, 0.86); return }
    const w = 3.3 * E; d.slab(x - w / 2, y - 0.6 * E, w, 0.28 * E, NIGHT, 0.7 * a); d.slab(x - w / 2, y - 0.6 * E, (w * t.hp) / 100, 0.28 * E, t.hp < 40 ? WHITE : OURS, a); d.text('bold', t.name, x, y - 1.32 * E, OUR_NAME, a, 0.5, 0.94)
    if (t.work) d.sign('bomb', x, y - 2.9 * E, 1.7 * E, FIGHT, a * (0.7 + 0.3 * Math.sin(performance.now() / 120)), 1)
  }

  /** Over their head and never lower than well above the crosshair, or above the window of the sight, so it hides neither them nor whoever stands behind. Only after a moment, so a sweep over a crowd stays quiet. */
  private enemy(d: Ink, f: Frame, dt: number) {
    if (f.target && f.targetAt) { this.foeAge = f.target === this.foe ? this.foeAge + dt : 0; if (f.target !== this.foe) this.foeShown = 0; this.foe = f.target; this.foeAt.copy(f.targetAt) } else this.foeAge = 0
    this.foeShown = part(this.foeShown, f.target && this.foeAge > 0.12 ? 1 : 0, dt, f.target ? 18 : 7); if (this.foeShown < 0.02 || !this.foe) return
    v.copy(this.foeAt).project(f.camera); if (v.z > 1) return
    const { E } = d; this.lift = part(this.lift, f.scope ? 3.4 : f.ads > 0.6 ? 10.4 : Math.max(3.4, Math.min(5.8, (f.spread * d.H) / 2 / E) + 1.6), dt, 14)
    const x = Math.max(8 * E, Math.min(d.W - 8 * E, (v.x * 0.5 + 0.5) * d.W)), y = Math.max(d.H * 0.27, Math.min((-v.y * 0.5 + 0.5) * d.H - 0.7 * E, d.H / 2 - this.lift * E))
    d.text('bold', this.foe, x, y, THEIR_NAME, this.foeShown * (f.scope ? 0.8 : 1), 0.5, 0.96, 1)
  }
}

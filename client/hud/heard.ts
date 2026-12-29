/** Sound for the eyes, for whoever plays without hearing all of it: what the announcer says as words, and where an enemy can be heard as marks around the middle. */
import type { Cue } from '../audio.ts'
import type { Icon } from './icons.ts'
import { INK, LEAN, NIGHT, WHITE, type Ink } from './ink.ts'
import { ease } from './say.ts'

/** One can tell this many directions apart and no more: as fine as ears are. */
const WAYS = 16
/** How long a mark stands after the last sound from there, in seconds, and how long words stay after the voice, so they can be read. */
const STAYS: Record<Cue, number> = { step: 1, shot: 1.2, move: 1 }, READ = 1.3
/** His name under what he says. */
const TEAL = 0x5ff2ff
const SIGNS: Record<Cue, Icon> = { step: 'steps', shot: 'shot', move: 'three' }
export class Heard {
  private cues = new Map<number, { what: Cue; yaw: number; loud: number; at: number }>(); private words = ''; private from = 0; private till = 0; private mew = ''; private mewFrom = 0; private mewTill = 0
  clear() { this.cues.clear(); this.till = this.mewTill = 0 }
  /** What a cat is thinking. */
  cat(words: string) { this.mew = words; this.mewFrom = performance.now(); this.mewTill = this.mewFrom + 1500 + words.length * 45 }
  line(words: string, secs: number) { if (!words) return; const now = performance.now(); if (now > this.till) this.from = now; this.words = words; this.till = now + (secs + READ) * 1000 }
  /** A shot from somewhere says more than a step from there. */
  cue(what: Cue, yaw: number, loud: number) {
    const way = (Math.round((yaw / (2 * Math.PI)) * WAYS) + WAYS) % WAYS, now = performance.now(), was = this.cues.get(way), fresh = was && now - was.at < STAYS[was.what] * 1000
    this.cues.set(way, { what: fresh && was.what === 'shot' ? 'shot' : what, yaw: (way / WAYS) * 2 * Math.PI, loud: fresh ? Math.max(loud, was.loud * 0.85) : loud, at: now })
  }
  /** `yaw` is where we look. The louder, the thicker. */
  around(d: Ink, yaw: number) {
    const { E } = d, now = performance.now(), x = d.W / 2, y = d.H / 2, r = d.H * 0.235
    for (const [way, c] of this.cues) {
      const left = 1 - (now - c.at) / (STAYS[c.what] * 1000); if (left <= 0) { this.cues.delete(way); continue }
      const a = Math.min(1, left * 2.5) * (0.55 + 0.45 * c.loud), mid = yaw - c.yaw - Math.PI / 2, t = (0.16 + 0.34 * c.loud) * E, half = Math.PI / WAYS - 0.03, ix = x + Math.cos(mid) * (r + 1.9 * E), iy = y + Math.sin(mid) * (r + 1.9 * E)
      d.arc(x, y, r - t / 2 - 0.09 * E, r + t / 2 + 0.09 * E, mid, half + 0.008, NIGHT, 0.6 * a, 1.2); d.arc(x, y, r - t / 2, r + t / 2, mid, half, WHITE, a, 1.2); d.sign('disc', ix, iy, 2.7 * E, NIGHT, 0.78 * a, 0); d.sign(SIGNS[c.what], ix, iy, 1.9 * E, WHITE, a, 0)
    }
  }
  /** What the announcer says, low in the middle. `card` is how far the card of the killcam is there: it stands over that. */
  spoken(d: Ink, card = 0) {
    const now = performance.now(); if (now < this.mewTill) this.thought(d, now, card); if (now > this.till) return
    const { E } = d, a = Math.min(ease((now - this.from) / 90), (this.till - now) / 200), w = d.wide('bold', this.words, 1.2) + 2.2 * E, h = 2.3 * E, y = d.H * 0.835 * (1 - card) + (d.H * 0.915 - 9.9 * E) * card - h
    d.slab(d.W / 2 - w / 2, y, w, h, NIGHT, 0.82 * a, LEAN); d.text('bold', this.words, d.W / 2, y + h / 2, INK, a, 0.5, 1.2)
  }
  /** As under a film: his name, and the words. */
  private thought(d: Ink, now: number, card: number) {
    const { E } = d, a = Math.min(ease((now - this.mewFrom) / 120), (this.mewTill - now) / 250) * (1 - card), name = 'Benny:', gap = 0.5 * E, w = d.wide('bold', name, 1.15) + gap + d.wide('body', this.mew, 1.15), x = d.W / 2 - w / 2, y = d.H * 0.765, pad = 0.9 * E
    d.slab(x - pad, y - 0.95 * E, w + 2 * pad, 1.9 * E, NIGHT, 0.62 * a, LEAN); d.text('bold', name, x, y, TEAL, a, 0, 1.15); d.text('body', this.mew, x + w, y, INK, a, 1, 1.15)
  }
}

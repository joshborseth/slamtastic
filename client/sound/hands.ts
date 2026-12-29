/** What hands and guns sound like as they work, each click at the moment one sees it. */
import * as L from '../../shared/layout.ts'
import type { Sound } from '../audio.ts'
import type { HandsState } from '../gfx/hands.ts'
import type { Item } from '../gfx/hands/items.ts'

/** How far through a move (0 to 1), or how many seconds after a shot or after coming back, what is heard, and at which pitch. */
type Beat = readonly [when: number, name: string, rate?: number]
type Moves = { reload: readonly Beat[]; empty: readonly Beat[]; raise: readonly Beat[]; cycle?: readonly Beat[]; /** The pull at the bolt when it is looked over. */ check: readonly Beat[] }
// Read off the frames of public/arms/moves.bin: where the magazine leaves and comes back, where the bolt is pulled and let go.
const MOVES: Moves[] = [
  { reload: [[0.21, 'magout'], [0.57, 'magin'], [0.69, 'maghit']], empty: [[0.22, 'magout'], [0.525, 'magin'], [0.7, 'boltback'], [0.825, 'boltfwd']], raise: [[0.5, 'boltback'], [0.8, 'boltfwd']], check: [[0.24, 'boltback'], [0.6, 'boltfwd']] },
  { reload: [[0.22, 'magout', 1.1], [0.635, 'magin', 1.1], [0.77, 'maghit', 1.12]], empty: [[0.16, 'magout', 1.1], [0.46, 'magin', 1.1], [0.735, 'boltback', 1.14], [0.855, 'boltfwd', 1.14]], raise: [[0.57, 'boltback', 1.14], [0.96, 'boltfwd', 1.14]], check: [[0.15, 'boltback', 1.14], [0.59, 'boltfwd', 1.14]] },
  { reload: [[0.17, 'magout', 0.9], [0.39, 'magin', 0.9], [0.7, 'boltup'], [0.732, 'boltpull'], [0.838, 'boltpush'], [0.9, 'boltdown']], empty: [[0.17, 'magout', 0.9], [0.39, 'magin', 0.9], [0.7, 'boltup'], [0.732, 'boltpull'], [0.838, 'boltpush'], [0.9, 'boltdown']], raise: [[0.5, 'boltup'], [0.57, 'boltpull'], [0.8, 'boltpush'], [0.96, 'boltdown']], cycle: [[0.35, 'boltup'], [0.45, 'boltpull'], [0.65, 'boltpush'], [0.79, 'boltdown']], check: [[0.28, 'boltup'], [0.36, 'boltpull'], [0.51, 'boltpush'], [0.62, 'boltdown']] },
  { reload: [[0.255, 'magout', 0.94], [0.71, 'magin', 0.94], [0.82, 'maghit', 0.94]], empty: [[0.145, 'magout', 0.94], [0.39, 'magin', 0.94], [0.66, 'boltback', 0.92], [0.785, 'boltfwd', 0.92]], raise: [[0.12, 'boltback', 0.92], [0.47, 'boltfwd', 0.92]], check: [[0.25, 'boltback', 0.92], [0.52, 'boltfwd', 0.92]] },
  { reload: [[0.17, 'magout', 1.2], [0.645, 'magin', 1.2]], empty: [[0.1, 'magout', 1.2], [0.435, 'magin', 1.2], [0.84, 'boltfwd', 1.24]], raise: [[0.5, 'boltback', 1.24], [0.82, 'boltfwd', 1.24]], check: [[0.19, 'boltback', 1.24], [0.56, 'boltfwd', 1.24]] },
  { reload: [[0.4, 'shell']], empty: [[0.4, 'shell']], raise: [[0.45, 'pumpback'], [0.75, 'pumpfwd']], cycle: [[0.25, 'pumpback'], [0.465, 'pumpfwd']], check: [[0.38, 'pumpback'], [0.72, 'pumpfwd']] },
  { reload: [[0.085, 'boltback', 0.88], [0.27, 'coveropen'], [0.355, 'boxout'], [0.505, 'boxin'], [0.57, 'belt'], [0.69, 'covershut'], [0.915, 'boltfwd', 0.88]], empty: [[0.085, 'boltback', 0.88], [0.27, 'coveropen'], [0.355, 'boxout'], [0.505, 'boxin'], [0.57, 'belt'], [0.69, 'covershut'], [0.915, 'boltfwd', 0.88]], raise: [[0.2, 'raise', 0.9], [0.5, 'maghit', 0.85]], check: [[0.34, 'boltback', 0.88], [0.77, 'boltfwd', 0.88]] },
  { reload: [[0.225, 'magout', 1.05], [0.655, 'magin', 1.05], [0.72, 'maghit', 1.06]], empty: [[0.18, 'magout', 1.05], [0.455, 'magin', 1.05], [0.65, 'boltback', 1.06], [0.76, 'boltfwd', 1.06]], raise: [[0.3, 'boltback', 1.06], [0.52, 'boltfwd', 1.06]], check: [[0.36, 'boltback', 1.06], [0.57, 'boltfwd', 1.06]] },
  { reload: [[0.23, 'magout', 1.14], [0.67, 'magin', 1.14], [0.76, 'maghit', 1.15]], empty: [[0.175, 'magout', 1.14], [0.47, 'magin', 1.14], [0.69, 'boltback', 1.18], [0.78, 'boltfwd', 1.18]], raise: [[0.33, 'boltback', 1.18], [0.54, 'boltfwd', 1.18]], check: [[0.11, 'boltback', 1.18], [0.46, 'boltfwd', 1.18]] },
  // Benny. He is stroked, washes a paw and has something to say about it.
  { reload: [[0.04, 'cat_purr'], [0.86, 'cat_mrrp']], empty: [[0.04, 'cat_purr'], [0.86, 'cat_mrrp']], raise: [[0.2, 'cat_purr']], check: [] },
]
/** When the magazine leaves a gun and when the next one goes in, as parts of the reload. */
export function swapped(gun: number, empty: boolean): [number, number] {
  const list = MOVES[gun]?.[empty ? 'empty' : 'reload'] ?? [], when = (...names: string[]) => list.find(b => names.includes(b[1]))?.[0] ?? -1
  return [when('magout', 'boxout'), when('magin', 'boxin')]
}
/** How long after a shot its case comes out: at once, or when the bolt or the pump is pulled. */
export const pulled = (gun: number) => MOVES[gun]?.cycle?.find(b => b[1] === 'boltpull' || b[1] === 'pumpback')?.[0] ?? 0
/** A gun or a knife being looked at, as `hands.over` tells it. */
type Look = { what: 'gun' | 'knife' | null; t: number; pull: number }
/** What each thing sounds like from the first grip until it has left the hand. A frag that was held has lost its pin already. */
const OFF: readonly Beat[] = [[0.02, 'spoon'], [0.12, 'throw']]
const USE: Record<Item, readonly Beat[]> = { frag: [[0, 'pin'], ...OFF], semtex: [[0, 'arm'], [0.12, 'throw']], stun: [[0, 'pin', 1.25], [0.12, 'throw']], smoke: [[0, 'pin', 1.12], [0.12, 'throw']], stim: [[0.02, 'pin', 1.5], [0.43, 'stim']] }
/** A grenade in the hand counts its own time, a little higher each time, so nobody has to look. A semtex only arms once. */
const COOK: readonly Beat[] = [[0.07, 'pin'], [0.6, 'fuse'], [1.2, 'fuse', 1.06], [1.7, 'fuse', 1.12], [2.05, 'fuse', 1.2], [2.3, 'fuse', 1.3]]
const ARM: readonly Beat[] = [[0.05, 'arm']], RELEASE: readonly Beat[] = [[0.12, 'throw']]
export class HandSounds {
  private was: HandsState | null = null; private fresh = 9; private pull = -1; private spun = 0; private breath: ReturnType<Sound['hum']> | null = null
  constructor(private s: Sound) {}
  /** Back in play: the gun is brought up, and at the start of a round loaded. */
  begin(flourish = true) { this.fresh = flourish ? 0 : 9; this.was = null; this.s.play('raise') }
  frame(dt: number, h: HandsState, look?: Look) {
    // A cat has no works that click: he draws a breath, louder and higher the deeper it is.
    const cat = h.gun === L.BENNY; if (cat) (this.breath ??= this.s.hum('cat_charge')).set(h.shot > 0.1 ? h.ads ** 1.4 : 0, undefined, 0.6 + h.ads * 0.9); else if (this.breath) { this.breath.stop(); this.breath = null }
    const s = this.s, w = this.was, m = MOVES[h.gun] ?? MOVES[0], still = h.ads < 0.05 && h.sprint < 0.1 && h.melee < 0 && h.nade < 0 && h.shot > 0.3 && h.reload < 0 && h.swap < 0
    const run = (beats: readonly Beat[] | undefined, a: number, b: number) => { if (beats && b >= 0 && b > a) for (const [t, name, rate] of beats) if (a < t && b >= t) s.play(name, { rate }) }
    if (this.fresh < 9) { const a = this.fresh; this.fresh = still ? a + dt : 9; if (still) run(m.raise, a, this.fresh) }
    if (w && w.gun === h.gun) {
      const again = h.reload < w.reload - 0.3
      run(h.empty ? m.empty : m.reload, again ? -1 : w.reload, h.reload)
      if (h.reload < 0) run(m.cycle, h.shot < w.shot ? 0 : w.shot, h.shot)
    }
    if (look) {
      run(m.check, this.pull, look.pull); this.pull = look.pull
      const t = look.what === 'knife' ? look.t : 0; if (t >= 0.7 && this.spun < 0.7) s.play('knifeout', { gain: 0.5, rate: 0.9 }); this.spun = t
    }
    if (w) {
      if (!cat && h.ads > 0.12 && w.ads <= 0.12) s.play('aim'); if (!cat && h.ads < 0.8 && w.ads >= 0.8) s.play('aimoff')
      const item = h.item ?? 'frag', held = (w.cook ?? -1) >= 0, what = USE[item]
      run(item === 'semtex' ? ARM : COOK, held ? w.cook! : -1, h.cook ?? -1)
      if (h.nade >= 0 && !(held && w.nade < 0)) run(what, w.nade, h.nade); else if (h.nade >= 0) run(item === 'semtex' ? RELEASE : OFF, w.nade, h.nade)
      if (h.melee >= 0 && w.melee < 0) { s.play(cat ? 'cat_hiss' : 'knifeout'); s.play('knifeswing', { delay: 0.03 }) }
      if ((h.mantle ?? -1) >= 0 && (w.mantle ?? -1) < 0) s.mantle()
    }
    this.was = { ...h }
  }
  /** Somebody else has the picture. */
  rest() { this.was = null; this.breath?.stop(); this.breath = null }
}
/** Somebody else loads: the same clicks, from where they stand. */
export function reloading(s: Sound, gun: number, at: { x: number; y: number; z: number }, foe: boolean, secs: number, dry = false) { for (const [t, name, rate] of MOVES[gun]?.[dry ? 'empty' : 'reload'] ?? []) s.play(name, { at: { x: at.x, y: at.y + 1.2, z: at.z }, foe, rate, delay: t * secs }) }

/** What stands beside the settings: both sticks and triggers as the game reads them, the colours of the two sides over a piece of the world, and the crosshair. */
import { crossOf, paintCross } from '../../hud/cross.ts'
import { hands, stick } from '../../input.ts'
import { settings as s, sides } from '../../settings.ts'
import { h } from '../kit.ts'

const INK = '#f7f8f8', HOT = '#3ef2c8', TAIL = 90
/** Both sticks: where the thumb is, where the dead zone ends and full speed begins, and what is left of it in the game. */
export function stickView() {
  const c = h('canvas', { class: 'sticks', width: 960, height: 520 } as object), q = c.getContext('2d')!, trail: [number, number][][] = [[], []]; let least = 0, watch = 0, done: ((far: [number, number]) => void) | null = null, most: [number, number] = [0, 0]
  const ring = (x: number, y: number, r: number, ink: string, wide: number, dash: number[] = []) => { q.beginPath(); q.arc(x, y, Math.max(0, r), 0, 7); q.setLineDash(dash); q.strokeStyle = ink; q.lineWidth = wide; q.stroke(); q.setLineDash([]) }
  const one = (i: 0 | 1, x: number, y: number, sx: number, sy: number, look: boolean) => {
    const R = 150, dead = look ? s.dead : s.deadMove, l = Math.hypot(sx, sy), t = trail[i]; t.push([sx, sy]); if (t.length > TAIL) t.shift()
    q.fillStyle = 'rgba(255,255,255,.05)'; q.beginPath(); q.arc(x, y, R, 0, 7); q.fill(); ring(x, y, R, 'rgba(255,255,255,.35)', 3); ring(x, y, R * s.edge, HOT, 3, [10, 9])
    q.fillStyle = l > dead ? 'rgba(62,242,200,.16)' : 'rgba(255,77,109,.3)'; q.beginPath(); q.arc(x, y, R * dead, 0, 7); q.fill(); ring(x, y, R * dead, l > dead ? HOT : '#ff4d6d', 3)
    t.forEach(([a, b], n) => { q.globalAlpha = (n / TAIL) * 0.35; q.fillStyle = INK; q.beginPath(); q.arc(x + a * R, y + b * R, 5, 0, 7); q.fill() }); q.globalAlpha = 1
    const [ox, oy] = stick(sx, sy, look); if (ox || oy) { q.strokeStyle = HOT; q.lineWidth = 6; q.lineCap = 'round'; q.beginPath(); q.moveTo(x, y); q.lineTo(x + ox * R, y + oy * R); q.stroke() }
    q.fillStyle = INK; q.beginPath(); q.arc(x + sx * R, y + sy * R, 8, 0, 7); q.fill()
    q.textAlign = 'center'; q.font = '600 24px "Slam Text", sans-serif'; q.fillStyle = INK; q.fillText(look ? 'Looking' : 'Moving', x, 382); q.font = '400 21px "Slam Text", sans-serif'; q.fillStyle = '#b4b6b9'; q.fillText(l > dead ? `${Math.round(l * 100)}% out, counts as ${Math.round(Math.hypot(ox, oy) * 100)}%` : `At rest, ${(l * 100).toFixed(1)}% out`, x, 412)
  }
  const trigger = (x: number, v: number, point: number, name: string) => {
    const w = 380, y = 462; q.fillStyle = 'rgba(255,255,255,.12)'; q.fillRect(x, y, w, 20); q.fillStyle = v > point ? HOT : INK; q.fillRect(x, y, w * v, 20); q.fillStyle = '#ff4d6d'; q.fillRect(x + w * point - 2, y - 7, 4, 34)
    q.textAlign = 'left'; q.font = '400 21px "Slam Text", sans-serif'; q.fillStyle = '#b4b6b9'; q.fillText(name, x, y - 10); q.textAlign = 'right'; q.fillText(v > point ? 'Pulled' : `${Math.round(v * 100)}%`, x + w, y - 10)
  }
  return {
    root: c,
    /** Watches both sticks for two seconds and tells how far each strays: the one that moves, then the one that looks. */
    measure(f: (far: [number, number]) => void) { watch = 2; most = [0, 0]; done = f },
    get left() { return watch },
    update(g: Gamepad | null, dt: number) {
      const [mx, my, lx, ly] = hands(g?.axes ?? []); least = Math.max(0, least - dt)
      if (watch > 0) { watch -= dt; most = [Math.max(most[0], Math.hypot(mx, my)), Math.max(most[1], Math.hypot(lx, ly))]; if (watch <= 0) { done?.(most); done = null } }
      q.clearRect(0, 0, 960, 520); q.fillStyle = '#0b0b0d'; q.fillRect(0, 0, 960, 520)
      const left: [number, number, boolean] = s.southpaw ? [lx, ly, true] : [mx, my, false], right: [number, number, boolean] = s.southpaw ? [mx, my, false] : [lx, ly, true]
      one(0, 250, 188, ...left); one(1, 710, 188, ...right); trigger(60, g?.buttons[6]?.value ?? 0, s.triggerL, 'Left trigger'); trigger(520, g?.buttons[7]?.value ?? 0, s.triggerR, 'Right trigger')
      if (watch > 0) { q.fillStyle = 'rgba(12,17,23,.72)'; q.fillRect(0, 150, 960, 76); q.textAlign = 'center'; q.fillStyle = HOT; q.font = '600 34px "Slam Text", sans-serif'; q.fillText(`Thumbs off. ${watch.toFixed(1)}`, 480, 200) }
    },
  }
}
/** Two marks as they stand over people, in the colours chosen, over light and dark ground, at the size and strength chosen. */
export function colourView() {
  const root = h('div', { class: 'colours' }), sights = ['dawn', 'dust', 'dark'].map(() => h('canvas', { width: 300, height: 345 } as object)), mark = (cls: string, name: string) => h('div', { class: `mark ${cls}` }, h('b', {}, name), h('i'))
  root.append(...['dawn', 'dust', 'dark'].map((g, i) => h('div', { class: `ground ${g}` }, sights[i], mark('ours', 'Friend'), mark('theirs', 'Enemy'))))
  /** `near` shows the crosshair large, to build it. */
  return { root, update(near = false) { const [ours, theirs] = sides(); root.style.setProperty('--ours', ours); root.style.setProperty('--theirs', theirs); root.style.setProperty('--much', `${s.hudFade}`); root.style.setProperty('--size', `${s.hudSize}`); root.classList.toggle('near', near); for (const c of sights) paintCross(c, crossOf(s.cross), near ? 38 : 19 * s.hudSize) } }
}

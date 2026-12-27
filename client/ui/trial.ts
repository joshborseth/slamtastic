/** A small shooting gallery inside the settings. It turns exactly as the game does, so a slider can be felt the moment it moves. */
import { dropLock, grab, hands, lockedElement, mouseTurn, padTurn } from '../input.ts'
import { Leaps } from '../input/aim.ts'
import { settings } from '../settings.ts'
import { h } from './kit.ts'

type P3 = [number, number, number]
type Target = { at: P3; born: number; hit: number }
const W = 960, H = 540, EYE = 1.65, NEAR = 0.15, SIZE = 0.42, TARGETS = 3

/** `shots` says what the device in hand does here. */
export function trial(rumble: () => void, play: (name: string) => void) {
  const c = h('canvas', { width: W, height: H } as object), g = c.getContext('2d')!, say = h('p'), score = h('b'), root = h('div', { class: 'trial' }, c, say, score)
  let yaw = 0, pitch = 0, ads = 0, aiming = false, pulled = false, zoom = 1.35, time = 0, shots = 0, spent = 0, hits = 0, last = 0, flash = 0, held = false, focal = 1
  const list: Target[] = []
  /** Into the picture, or nothing if it is behind. */
  const look = ([x, y, z]: P3): P3 => { const s = Math.sin(yaw), k = Math.cos(yaw), a = x * k - z * s, b = x * s + z * k, u = y - EYE, sp = Math.sin(pitch), cp = Math.cos(pitch); return [a, u * cp + b * sp, -(b * cp - u * sp)] }
  const put = (p: P3): [number, number] => [W / 2 + (p[0] / p[2]) * focal, H / 2 - (p[1] / p[2]) * focal]
  const line = (a: P3, b: P3) => {
    let p = look(a), q = look(b)
    if (p[2] < NEAR && q[2] < NEAR) return
    if (p[2] < NEAR) [p, q] = [q, p]
    if (q[2] < NEAR) { const t = (p[2] - NEAR) / (p[2] - q[2]); q = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, NEAR] }
    g.moveTo(...put(p)); g.lineTo(...put(q))
  }
  const place = (): Target => { for (;;) { const a = (Math.random() - 0.5) * 1.7, d = 8 + Math.random() * 7, at: P3 = [Math.sin(a) * d, 0.7 + Math.random() * 3.6, -Math.cos(a) * d]; if (list.every(t => Math.hypot(t.at[0] - at[0], t.at[1] - at[1]) > 2.4)) return { at, born: time, hit: -1 } } }
  while (list.length < TARGETS) list.push(place())
  const fire = () => {
    shots++; flash = 1; play('dry'); rumble()
    const t = list.find(o => { if (o.hit >= 0) return false; const p = look(o.at); return p[2] > 0 && Math.hypot(p[0], p[1]) < SIZE * p[2] / Math.hypot(...p) + 0.02 })
    if (!t) return
    t.hit = time; hits++; spent += Math.min(4, time - last); last = time; play('hit')
  }
  const leaps = new Leaps(), move = (e: MouseEvent) => { if (leaps.absurd(e.movementX, e.movementY, performance.now())) return; const [y, p] = mouseTurn(e.movementX, e.movementY, ads, zoom, aiming); turn(y, p) }
  /** How much closer the sights bring things at this moment. */
  const near = () => 1 + (zoom - 1) * ads
  const turn = (y: number, p: number) => { yaw = Math.max(-1.4, Math.min(1.4, yaw + y)); pitch = Math.max(-0.6, Math.min(0.8, pitch + p)) }
  const button = (e: MouseEvent) => { if (!held) return; e.preventDefault(); if (e.button === 2) { if (!settings.aimToggle) aiming = e.type === 'mousedown'; else if (e.type === 'mousedown') aiming = !aiming } else if (e.type === 'mousedown') fire() }
  const lock = () => { const now = lockedElement() === c; if (now && !held) last = time; held = now; aiming = false; root.classList.toggle('held', held) }
  c.addEventListener('click', () => { if (!held) grab(c) }); c.addEventListener('mousedown', button); c.addEventListener('mouseup', button); c.addEventListener('contextmenu', e => e.preventDefault()); c.addEventListener('mousemove', e => { if (held) move(e) })
  document.addEventListener('pointerlockchange', lock); document.addEventListener('webkitpointerlockchange', lock)
  const draw = () => {
    const sky = g.createLinearGradient(0, 0, 0, H), rim = H / 2 + Math.tan(pitch) * focal
    g.globalAlpha = 1; g.fillStyle = '#0c1117'; g.fillRect(0, 0, W, H)
    sky.addColorStop(0, '#0c1219'); sky.addColorStop(Math.min(1, Math.max(0.01, rim / H)), '#2b3b49'); g.fillStyle = sky; g.fillRect(0, 0, W, Math.max(0, rim))
    g.lineWidth = 2; g.strokeStyle = 'rgba(244,241,234,.13)'; g.beginPath(); for (let i = -20; i <= 20; i += 2) { line([i, 0, -40], [i, 0, 2]); line([-20, 0, i - 20], [20, 0, i - 20]) } g.stroke()
    g.lineWidth = 7; g.strokeStyle = 'rgba(244,241,234,.2)'; g.beginPath(); for (const [x, z] of [[-9, -12], [-4, -17], [4, -17], [9, -12]]) line([x, 0, z], [x, 5.5, z]); line([-9, 5.5, -12], [-4, 5.5, -17]); line([-4, 5.5, -17], [4, 5.5, -17]); line([4, 5.5, -17], [9, 5.5, -12]); g.stroke()
    for (const t of list) {
      const p = look(t.at); if (p[2] < NEAR) continue
      const [x, y] = put(p), k = t.hit >= 0 ? (time - t.hit) / 0.28 : 0, grow = Math.min(1, (time - t.born) / 0.14), r = (SIZE / p[2]) * focal * grow
      g.globalAlpha = Math.max(0, 1 - k); g.fillStyle = '#ffe11a'; g.beginPath(); g.arc(x, y, r * (1 - k * 0.5), 0, 7); g.fill(); g.fillStyle = '#0b0f14'; g.beginPath(); g.arc(x, y, r * 0.62 * (1 - k * 0.5), 0, 7); g.fill(); g.fillStyle = '#ffe11a'; g.beginPath(); g.arc(x, y, r * 0.24, 0, 7); g.fill()
      if (k > 0) { g.lineWidth = 4 * (1 - k) + 1; g.strokeStyle = '#f4f1ea'; g.beginPath(); g.arc(x, y, r * (1 + k * 1.3), 0, 7); g.stroke() }
    }
    g.globalAlpha = 1; g.strokeStyle = '#f4f1ea'; g.lineWidth = 3; g.beginPath(); const gap = 7 + flash * 9 - ads * 4; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(W / 2 + x * gap, H / 2 + y * gap); g.lineTo(W / 2 + x * (gap + 11), H / 2 + y * (gap + 11)) } g.stroke()
  }
  return {
    root, fire,
    /** How close the sights being tried bring things. */
    set zoom(z: number) { zoom = z },
    /** `pad` is the controller, when that is what is tried out. */
    frame(dt: number, pad: Gamepad | null) {
      time += dt; flash = Math.max(0, flash - dt * 7)
      if (pad) { const pull = (pad.buttons[6]?.value ?? 0) > settings.triggerL, [, , sx, sy] = hands(pad.axes), [y, p] = padTurn(sx, sy, ads, zoom, dt, 1, aiming); aiming = settings.padAimToggle ? (pull && !pulled ? !aiming : aiming) : pull; pulled = pull; if (y || p) turn(y, p); if (time - last > 6) last = time }
      ads += ((aiming ? 1 : 0) - ads) * (1 - Math.exp(-dt * 16))
      focal = (W / 2 / Math.tan((settings.fov * Math.PI) / 360)) * near()
      for (let i = 0; i < list.length; i++) if (list[i].hit >= 0 && time - list[i].hit > 0.28) list[i] = place()
      say.textContent = pad ? `${settings.southpaw ? 'Left' : 'Right'} stick turns, triggers aim and fire` : held ? 'Escape lets go' : 'Click to try it here'
      score.textContent = hits > 1 ? `${Math.round((100 * hits) / shots)}% hit, ${(spent / hits).toFixed(2)} s each` : ''
      draw()
    },
    gone() { document.removeEventListener('pointerlockchange', lock); document.removeEventListener('webkitpointerlockchange', lock); if (held) dropLock() },
  }
}

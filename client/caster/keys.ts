/** What the hands of a caster do: keys, mouse and controller, read here because none of it is a move in the match. */
import { grab, hands, lockedElement, dropLock, mouseTurn, pads, padTurn, stick, type PadButton } from '../input.ts'
import { ORDER } from '../input/layouts.ts'

const OURS = new Set(['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Quote', 'Backspace'])
export class Keys {
  /** Off while a page lies over the match. */
  on = false
  /** Which way to go: right, up and ahead, each from -1 to 1. How far the view turned since the last frame. */
  readonly go = { x: 0, y: 0, z: 0 }; readonly turn = { yaw: 0, pitch: 0 }
  /** Faster and slower keys, and how far the wheel went. */
  fast = false; slow = false; wheel = 0
  /** Seconds since anything was touched. */
  still = 0; pad = false
  /** A click on the picture takes the pointer, where there is something to turn. */
  takes = false
  onKey: (code: string, shift: boolean) => void = () => {}
  onPad: (b: PadButton) => void = () => {}
  private held = new Set<string>(); private was: boolean[] = []; private away = true; private x = 0; private y = 0; private off = new AbortController(); private smooth = { yaw: 0, pitch: 0 }
  constructor(private target: HTMLElement) {
    const { signal } = this.off, on = <K extends keyof WindowEventMap>(k: K, f: (e: WindowEventMap[K]) => void, o = {}) => addEventListener(k, f, { signal, ...o })
    on('keydown', e => {
      // The key that has just closed a page is not one for the match.
      const t = e.target; if (!this.on || e.defaultPrevented || (t instanceof HTMLInputElement && t.type !== 'range') || t instanceof HTMLTextAreaElement) return
      if (OURS.has(e.code) || e.ctrlKey) e.preventDefault()
      this.touch(false); this.held.add(e.code); if (!e.repeat || e.code.startsWith('Arrow')) this.onKey(e.code, e.shiftKey)
    })
    on('keyup', e => { this.held.delete(e.code) }); on('blur', () => this.held.clear())
    on('mousedown', e => { if (this.on && e.target === target && this.takes) { if (e.button === 0) { if (this.locked) dropLock(); else grab(target) } } })
    on('mousemove', e => { if (!this.on) return; this.touch(false); if (!this.locked || Math.abs(e.movementX) > 700 || Math.abs(e.movementY) > 700) return; this.x += e.movementX; this.y += e.movementY })
    on('wheel', e => { if (!this.on || e.target !== target) return; e.preventDefault(); this.touch(false); this.wheel -= Math.sign(e.deltaY) }, { passive: false })
  }
  get locked() { return lockedElement() === this.target }
  private touch(pad: boolean) { this.still = 0; this.pad = pad }
  down(...codes: string[]) { return codes.some(c => this.held.has(c)) }
  /** Once a frame. `zoom` is how much closer the picture is than usual. */
  poll(dt: number, zoom: number) {
    // The button that has just closed a page is still down and does nothing here.
    this.still += dt; const g = this.on ? pads()[0] : undefined, b = g ? g.buttons.map((x, i) => (i === 6 || i === 7 ? x.value > 0.4 : x.pressed)) : [], was = this.away ? b : this.was; this.was = b; this.away = !this.on
    const { go, turn, smooth } = this, d = (c: string) => +this.held.has(c)
    if (!this.on) { this.held.clear(); go.x = go.y = go.z = turn.yaw = turn.pitch = this.x = this.y = this.wheel = 0; return }
    go.x = d('KeyD') - d('KeyA'); go.z = d('KeyW') - d('KeyS'); go.y = +this.down('Space', 'KeyE') - +this.down('KeyC', 'KeyQ', 'ControlLeft')
    this.fast = this.down('ShiftLeft', 'ShiftRight'); this.slow = this.down('AltLeft')
    const [yaw, pitch] = mouseTurn(this.x, this.y, 0, 1); this.x = this.y = 0; turn.yaw = yaw / zoom; turn.pitch = pitch / zoom
    if (!g) return
    const [mx, my, tx, ty] = hands(g.axes), [lx, ly] = stick(mx, my, false), [y, p] = padTurn(tx, ty, 0, 1, 1), k = 1 - Math.exp(-dt * 9)
    if (b.some((x, i) => x && !was[i]) || [mx, my, tx, ty].some(v => Math.abs(v) > 0.35)) this.touch(true)
    // A thumb is no tripod: what it does to the picture comes in and goes out softly.
    smooth.yaw += (y * 0.55 - smooth.yaw) * k; smooth.pitch += (p * 0.55 - smooth.pitch) * k; turn.yaw += (smooth.yaw * dt) / zoom; turn.pitch += (smooth.pitch * dt) / zoom
    go.x += lx; go.z -= ly; go.y += (g.buttons[7]?.value ?? 0) - (g.buttons[6]?.value ?? 0); this.fast ||= !!b[10]
    ORDER.forEach((n, i) => { if (b[i] && !was[i]) this.onPad(n) })
  }
  dispose() { this.off.abort(); dropLock() }
}

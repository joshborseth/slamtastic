/** A slide to try in the settings: somebody runs, and one's own keys or buttons slide and cancel by the same `Legs` and the same numbers as in a match. It says how long the slide was, and whether the cancel was in time. */
import * as K from '../../../shared/layout.ts'
import { padBinds, pads, type PadButton } from '../../input.ts'
import { ORDER } from '../../input/layouts.ts'
import { Legs, type Press } from '../../input/legs.ts'
import { settings as s, ways } from '../../settings.ts'
import { h } from '../kit.ts'

const INK = '#f4f1ea', HOT = '#ffe11a', DIM = '#b1bac3', GOOD = '#7dffb0', LATE = '#ff7a63', WIDE = 960, HIGH = 330
/** Seconds that fit on the strip, and seconds without a press after which it is over. */
const SPAN = 3.2, QUIET = 7
type Moment = { t: number; to: number; what: 'slide' | 'air' | 'crouch' | 'jump' | 'low'; tone: string }
export function laneView() {
  const c = h('canvas', { class: 'sticks', width: WIDE, height: HIGH } as object), q = c.getContext('2d')!
  const held = new Set<string>(), hit = new Set<string>()
  let legs = new Legs(), on = false, now = 0, acc = 0, still = 0, slide = -1, last = -9, air = 0, was = 0, low = false, said = '', tone = INK, marks: Moment[] = []
  /** Who pressed: the way of sliding can be another one on a controller. */
  let thumb = false
  const key = (e: KeyboardEvent | MouseEvent, down: boolean) => {
    if (!on || (e instanceof KeyboardEvent && (e.code === 'Escape' || e.repeat))) return
    const code = e instanceof KeyboardEvent ? e.code : `Mouse${e.button}`, a = (['crouch', 'jump'] as const).find(k => s.keys[k] === code || s.keys2[k] === code)
    if (!a) return; e.preventDefault(); e.stopPropagation(); thumb = false; still = 0; if (down) { held.add(a); hit.add(a) } else held.delete(a)
  }
  const downs = (e: KeyboardEvent | MouseEvent) => key(e, true), ups = (e: KeyboardEvent | MouseEvent) => key(e, false)
  for (const [t, f] of [['keydown', downs], ['keyup', ups], ['mousedown', downs], ['mouseup', ups]] as const) window.addEventListener(t, f as EventListener, true)
  const press = (a: string): Press => ({ hit: hit.has(a), hold: held.has(a) })
  const mark = (what: Moment['what'], live: boolean, colour: string) => { const m = marks.findLast(x => x.what === what && x.to < 0); if (live && !m) marks.push({ t: now, to: -1, what, tone: colour }); else if (!live && m) { m.to = now; return m } return null }
  const tell = (text: string, colour: string) => { said = text; tone = colour }
  const step = () => {
    now += K.DT; const crouch = press('crouch'), jump = press('jump'), run = press('run'), sliding = slide >= 0, k = legs.step(crouch, jump, { ...run, hold: true }, true, false, ways(thumb), { sliding, grounded: air <= 0, speed: low ? 2.9 : 8 }), down = !!(k & K.CROUCH), fresh = k & ~was; was = k
    mark('crouch', crouch.hit || crouch.hold, DIM); mark('jump', jump.hit || jump.hold, DIM); hit.clear()
    const landed = air > 0 && (air -= K.DT) <= 0; if (landed) mark('air', false, '')
    if (slide < 0 && air <= 0 && (fresh & K.CROUCH || (down && landed)) && !low) { slide = 0; const weak = now - last < K.NEXT_SLIDE; last = now; mark('slide', true, weak ? DIM : HOT); tell(weak ? 'Too soon after the last one: a weak slide' : 'Slide', weak ? LATE : INK) }
    else if (slide >= 0) {
      slide += K.DT
      const leaps = !!(fresh & K.JUMP), ends = !down && slide >= K.COMMIT
      if (leaps || ends || slide >= K.SLIDE) {
        const m = mark('slide', false, '')!, real = m.tone === HOT, time = `${slide.toFixed(2)} s`; if (leaps) tell(`Leapt out after ${time}`, INK); else if (!ends) tell('Slid all the way', INK); else if (slide <= K.CLEAN + 0.001 && real) { m.tone = GOOD; tell(`Clean cancel after ${time}`, GOOD) } else tell(real ? `Canceled after ${time}, too late to be clean` : `Canceled a weak slide`, LATE); slide = -1
      }
    }
    if (fresh & K.JUMP && air <= 0) { air = 0.62; mark('air', true, INK); if (slide < 0 && !said.startsWith('Leapt')) tell('Jump', INK) }
    low = down && slide < 0 && air <= 0; mark('low', low, DIM); if (low) tell('Crouched', INK)
    marks = marks.filter(m => m.to < 0 || now - m.to < SPAN)
  }
  return {
    root: c,
    get on() { return on },
    start() { on = true; legs = new Legs(); held.clear(); hit.clear(); marks = []; still = now = acc = was = air = 0; slide = -1; last = -9; low = false; tell('Go: crouch, and cancel it', HOT) },
    stop() { on = false; held.clear(); marks = [] },
    gone() { for (const [t, f] of [['keydown', downs], ['keyup', ups], ['mousedown', downs], ['mouseup', ups]] as const) window.removeEventListener(t, f as EventListener, true) },
    update(dt: number) {
      if (on) {
        const g = pads()[0], binds = padBinds(); if (g) for (const a of ['crouch', 'jump'] as const) { const live = ORDER.some((b, i) => binds[b as PadButton] === a && g.buttons[i]?.pressed), name = `pad:${a}`; if (live && !held.has(name)) { held.add(name); held.add(a); hit.add(a); thumb = true; still = 0 } else if (!live && held.delete(name)) held.delete(a) }
        still += dt; acc = Math.min(acc + dt, 0.1); while (acc >= K.DT) { acc -= K.DT; step() } if (still > QUIET) this.stop()
      }
      const x = (t: number) => WIDE - 60 - ((now - t) / SPAN) * (WIDE - 60), line = (y: number, high: number, m: Moment) => { const a = Math.max(0, x(m.t)), b = x(m.to < 0 ? now : m.to); q.fillStyle = m.tone; q.fillRect(a, y, Math.max(4, b - a), high) }
      q.clearRect(0, 0, WIDE, HIGH); q.fillStyle = '#0c1117'; q.fillRect(0, 0, WIDE, HIGH); q.textBaseline = 'alphabetic'
      q.textAlign = 'left'; q.font = '800 italic 40px Slam, sans-serif'; q.fillStyle = on ? tone : INK; q.fillText(on ? said : 'Try it here', 34, 62)
      if (!on) { q.font = '400 23px "Slam Text", sans-serif'; q.fillStyle = DIM; q.fillText('Select "Try your slide", then use your own crouch and jump.', 34, 104) }
      // Where a cancel counts, as long as a slide goes on.
      const m = marks.findLast(k => k.what === 'slide' && k.to < 0); if (m) { q.fillStyle = 'rgba(125,255,176,.16)'; const a = x(m.t + K.COMMIT), b = x(m.t + K.CLEAN); q.fillRect(a, 116, b - a, 92) }
      q.fillStyle = 'rgba(244,241,234,.1)'; q.fillRect(0, 208, WIDE - 60, 3); q.fillStyle = 'rgba(244,241,234,.3)'; q.fillRect(WIDE - 61, 104, 3, 200)
      for (const k of marks) if (k.what === 'slide') line(160, 48, k); else if (k.what === 'low') line(184, 24, k); else if (k.what === 'air') line(120, 26, k); else if (k.what === 'crouch') line(236, 16, k); else line(272, 16, k)
      q.font = '400 20px "Slam Text", sans-serif'; q.fillStyle = DIM; q.textAlign = 'left'; q.fillText('Crouch', 34, 232); q.fillText('Jump', 34, 308)
    },
  }
}

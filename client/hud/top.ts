/** The score, the clock, who is up, and what the match is about right now. */
import { cells, el, type Cell } from './dom.ts'
import { icon } from './icons.ts'
import { TONES, type Frame, type Mate } from './types.ts'

export class Top {
  readonly root = el('div', 'top'); private c: Record<string, Cell>; private up = [0, 0]; private was = [-1, -1]; private bumps: [number, number] = [0, 0]
  constructor(private mode = '') {
    this.root.innerHTML = `<div class="crew ours" data-c="ours"></div><div class="side ours" data-c="us"><i></i><b data-c="usN"></b></div><div class="clock" data-c="clock"><b data-c="time"></b><span data-c="mode"></span></div><div class="side theirs" data-c="them"><i></i><b data-c="themN"></b></div><div class="crew theirs" data-c="theirs"></div><div class="state" data-c="state"><i data-c="sign"></i><b data-c="what"></b><em data-c="left"></em></div>`
    this.c = cells(this.root)
  }
  start(mode: string) { this.mode = mode; this.was = [-1, -1] }
  frame(f: Frame, dt: number) {
    const c = this.c, s = Math.max(0, Math.ceil(f.clock))
    for (const [i, n, box, num] of [[0, f.us, c.us, c.usN], [1, f.them, c.them, c.themN]] as const) {
      if (num.text(`${n}`) && this.was[i] >= 0) this.bumps[i] = 0.35
      this.was[i] = n; this.bumps[i] = Math.max(0, this.bumps[i] - dt); box.cls('bump', this.bumps[i] > 0); box.cls('lead', n > (i ? f.us : f.them)); if (f.limit) box.css('--at', (n / f.limit).toFixed(3))
    }
    c.time.text(f.limit || f.bomb ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'Warm-up'); c.clock.cls('urgent', f.urgent); c.clock.cls('bomb', f.bomb); c.clock.cls('warm', !f.limit && !f.bomb); c.mode.text(f.bomb ? 'Bomb' : this.mode)
    this.crew(c.ours, f.ours, 0); this.crew(c.theirs, f.theirs, 1)
    c.state.cls('off', !f.status); if (!f.status) return
    c.state.tone(f.status.tone, TONES); c.sign.html(icon(f.status.icon)); c.what.text(f.status.text); c.left.text(f.status.time); c.state.css('--part', Math.max(0, Math.min(1, f.status.part)).toFixed(3))
  }
  /** One bar for each: how much is left of our own, up or down for the others. */
  private crew(box: Cell, list: Mate[], side: 0 | 1) {
    box.put(list.map(m => `${m.seat}${m.me ? 'm' : ''}${m.carry ? 'c' : ''}`).join(), () => list.map(m => { const i = el('i', m.me ? 'me' : ''); i.append(el('s')); if (m.carry) i.classList.add('carry'); return i }))
    let n = 0
    list.forEach((m, i) => { const e = box.e.children[i] as HTMLElement, hp = `${m.up ? Math.round(side ? 100 : m.hp) : 0}`; if (m.up) n++; if (e.dataset.hp !== hp) { e.dataset.hp = hp; e.style.setProperty('--hp', `${+hp / 100}`); e.classList.toggle('down', !m.up); e.classList.toggle('low', m.up && +hp < 40) } })
    this.up[side] = n
  }
}

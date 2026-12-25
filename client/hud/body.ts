/** What belongs to the player: the sights, health, the gun in hand, the jet, and what can be done here. */
import { GUN_NAMES } from '../gfx/guns.ts'
import { glyph } from '../ui/glyphs.ts'
import { again, Cell, cells, el } from './dom.ts'
import { icon } from './icons.ts'
import type { Frame } from './types.ts'

const ARC = 74
export class Body {
  readonly root = el('div', 'self'); private c: Record<string, Cell>; private hurts: { yaw: number; age: number; e: HTMLElement }[] = []; private tick: SVGElement; private hitAge = 9; private calm = 0; private full = 0; private rounds: HTMLElement; private kept = -1; private lastHp = 100
  constructor() {
    this.root.innerHTML = `
      <div class="lens" data-c="lens"><svg viewBox="-100 -100 200 200"><path d="M-78 0H-13M13 0H78M0 13V78" class="post"/><path d="M-13 0H-3M3 0H13M0 3V13M0-78V-3" class="hair"/><path d="M-9.500-1.800v3.600M-6.500-1.300v2.600M6.500-1.300v2.600M9.500-1.800v3.600M-1.800 6.500h3.600M-1.300 9.500h2.600"class="hair"/><circle r=".7" class="dot"/></svg></div>
      <div class="hurts" data-c="hurts"></div>
      <div class="cross" data-c="cross"><i></i><i></i><i></i><i></i><b></b></div>
      <svg class="tick" viewBox="-30 -30 60 60"><path class="a" d="M-16-16L-7-7M16-16L7-7M-16 16L-7 7M16 16L7 7"/><circle class="c" r="19"/></svg>
      <svg class="fuel" viewBox="-100 -100 200 200" data-c="fuel"><path class="bed" d="${arc(1)}"/><path class="run" pathLength="1" d="${arc(1)}"/></svg>
      <div class="target" data-c="target"></div>
      <div class="life" data-c="life"><i class="sign">${icon('cross')}</i><b data-c="hp"></b><s>${'<i></i>'.repeat(4)}</s></div><div class="streak" data-c="streak"><i>${icon('flame')}</i><b data-c="run"></b></div>
      <div class="arms" data-c="arms"><div class="held" data-c="held"></div><div class="line"><span data-c="name"></span><div class="nades" data-c="nades"></div><b data-c="ammo"></b><em data-c="mag"></em></div><div class="rounds" data-c="rounds"></div><div class="other" data-c="other"><i></i></div></div>
      <div class="prompt" data-c="prompt"><i data-c="key"></i><b data-c="do"></b></div>`
    this.c = cells(this.root); this.tick = this.root.querySelector('.tick')!; this.rounds = this.c.rounds.e as HTMLElement
  }
  start() { for (const h of this.hurts) h.e.remove(); this.hurts = []; this.kept = -1 }
  hit(head: boolean, dead: boolean) { this.tick.setAttribute('class', `tick ${dead ? 'dead' : ''} ${head ? 'head' : ''}`); again(this.tick, 'on'); this.hitAge = 0 }
  /** From where it hurt. */
  hurt(yaw: number) { const e = el('i'); this.c.hurts.e.append(e); this.hurts.push({ yaw, age: 0, e }); if (this.hurts.length > 6) this.hurts.shift()!.e.remove() }

  frame(f: Frame, dt: number, dot: boolean) {
    const c = this.c, live = f.alive && !f.over
    this.root.classList.toggle('gone', !live)
    c.lens.cls('on', f.scope && live)
    c.cross.cls('off', f.scope || f.ads > 0.6 || f.carry); c.cross.css('--gap', `${Math.round(Math.min(110, f.spread + f.sprint * 12))}px`); c.cross.css('opacity', Math.max(0, 1 - f.sprint * 0.55 - f.ads * 1.4).toFixed(2)); c.cross.cls('foe', !!f.target); c.cross.cls('dotted', dot)
    this.hitAge += dt; if (this.hitAge > 0.5) this.tick.classList.remove('on')
    c.target.text(f.target); c.target.cls('off', !f.target)
    // Health steps back while nothing is wrong.
    const hp = Math.ceil(f.hp); this.calm = f.hp > 99.5 ? this.calm + dt : 0; if (hp < this.lastHp - 1) again(c.life.e, 'struck'); this.lastHp = hp
    c.hp.text(`${hp}`); c.life.css('--hp', (f.hp / 100).toFixed(3)); c.life.cls('low', f.hp < 36); c.life.cls('calm', this.calm > 2.5)
    c.streak.cls('off', f.streak < 2); c.run.text(`${f.streak}`); c.streak.cls('hot', f.streak >= 5)
    // The gun, its rounds, and the other one.
    c.held.css('--gun', `var(--gun${f.gun})`); c.held.css('--long', `var(--long${f.gun})`); c.name.text(f.carry ? 'Core' : GUN_NAMES[f.gun]); c.arms.cls('carry', f.carry)
    if (c.ammo.text(`${f.ammo}`) && f.ammo === f.mag) again(c.ammo.e, 'filled')
    c.mag.text(`${f.mag}`); const few = f.ammo <= Math.max(1, f.mag * 0.25); c.arms.cls('few', few); c.arms.cls('busy', f.reload >= 0); c.arms.css('--reload', Math.max(0, f.reload).toFixed(2))
    c.other.css('--gun', `var(--gun${f.spare})`); c.nades.put(`${f.nades}`, () => Array.from({ length: Math.max(1, f.nades) }, () => el('i', f.nades ? '' : 'none')))
    if (this.kept !== f.mag) { this.kept = f.mag; this.full = -1; this.rounds.replaceChildren(...Array.from({ length: Math.min(40, f.mag) }, () => el('i'))) }
    const shown = Math.ceil((f.ammo / f.mag) * this.rounds.children.length); if (shown !== this.full) { this.full = shown; [...this.rounds.children].forEach((e, i) => e.classList.toggle('out', i >= shown)) }
    c.fuel.cls('on', f.fuel < 0.995 || f.burning); c.fuel.cls('burning', f.burning); c.fuel.cls('low', f.fuel < 0.2); c.fuel.css('--at', f.fuel.toFixed(3))
    const p = live ? f.prompt : null; c.prompt.cls('on', !!p)
    if (p) { c.key.put(`${p.action}${f.pad}`, () => [glyph(p.action, f.pad)]); c.do.text(p.text); c.prompt.cls('hold', p.hold >= 0); c.prompt.css('--at', Math.max(0, p.hold).toFixed(3)) }
    this.hurts = this.hurts.filter(h => { h.age += dt; if (h.age > 1.5) { h.e.remove(); return false } h.e.style.transform = `rotate(${(-(h.yaw - f.me.yaw) * 180) / Math.PI}deg)`; h.e.style.opacity = `${Math.min(1, (1.5 - h.age) * 1.5)}`; return true })
  }
}
/** The fuel lies as an arc to the left of the sights. */
function arc(k: number) { const p = (deg: number) => `${(Math.cos((deg * Math.PI) / 180) * ARC).toFixed(2)} ${(Math.sin((deg * Math.PI) / 180) * ARC).toFixed(2)}`; return `M${p(180 - 27)}A${ARC} ${ARC} 0 0 1 ${p(180 - 27 + 54 * k)}` }

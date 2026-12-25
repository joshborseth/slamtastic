/** What the range says about our shooting: the read-out at the top, the clock of a run, its result, and how much each hit took. */
import * as THREE from 'three'
import { again, Cell, cells, el } from './dom.ts'
import { badge } from './icons.ts'

export type Training = {
  title: string; time: string; best: string; count: number; pips: [number, number] | null; cells: [string, string][]
  card: { title: string; time: string; rank: number; name: string; best: boolean; gap: number; wanted: string; cells: [string, string][] } | null
}
const p = new THREE.Vector3(), ZONES = ['legs', '', 'head']
export class TrainerHud {
  readonly root = el('div', 'drill off'); readonly numbers = el('div', 'r-num'); private c: Record<string, Cell>; private list: Cell[] = []; private pool: { e: HTMLElement; at: THREE.Vector3; age: number; x: number }[] = []; private next = 0; private card: Training['card'] = null; private pips = -1
  constructor() {
    this.root.innerHTML = `<div class="r-strip" data-c="strip"><div class="r-what"><b data-c="title"></b><span data-c="best"></span></div><div class="r-time" data-c="time"></div><div class="r-cells" data-c="cells"></div><div class="r-pips" data-c="pips"></div></div><div class="r-card" data-c="card"></div>`
    this.c = cells(this.root)
    for (let i = 0; i < 18; i++) { const e = el('b'); this.numbers.append(e); this.pool.push({ e, at: new THREE.Vector3(), age: 9, x: 0 }) }
  }
  /** So much damage, there. */
  number(at: THREE.Vector3, n: number, zone: number, dead: boolean) {
    const q = this.pool[this.next++ % this.pool.length]; q.at.copy(at); q.age = 0; q.x = (Math.random() - 0.5) * 34 + (this.next % 2 ? 16 : -16); q.e.textContent = `${n}`; q.e.className = `${ZONES[zone]} ${dead ? 'dead' : ''}`; again(q.e, 'on')
  }
  frame(t: Training | null, dt: number, camera: THREE.PerspectiveCamera) {
    this.root.classList.toggle('off', !t); if (!t) return
    const c = this.c
    for (const q of this.pool) {
      if (q.age > 1) continue
      q.age += dt; p.copy(q.at).project(camera); if (q.age > 1 || p.z > 1) { q.e.className = ''; continue }
      q.e.style.translate = `${((p.x + 1) / 2) * innerWidth + q.x}px ${((1 - p.y) / 2) * innerHeight - 18 - q.age * 46}px`
    }
    c.strip.cls('run', !!t.pips); c.strip.cls('off', !!t.card && !t.pips); c.title.text(t.title); c.best.text(t.best); c.time.text(t.time)
    if (t.cells.length !== this.list.length) { this.list = []; c.cells.e.replaceChildren(...t.cells.map(() => { const e = el('div'), b = el('b'), s = el('span'); e.append(b, s); this.list.push(new Cell(b), new Cell(s)); return e })) }
    t.cells.forEach(([k, v], i) => { this.list[i * 2]?.text(v); this.list[i * 2 + 1]?.text(k) })
    const [done, many] = t.pips ?? [0, 0]; if (many * 100 + done !== this.pips) { this.pips = many * 100 + done; if (c.pips.e.children.length !== many) c.pips.e.replaceChildren(...Array.from({ length: many }, () => el('i'))); [...c.pips.e.children].forEach((e, i) => e.classList.toggle('on', i < done)) }
    if (t.card !== this.card) { this.card = t.card; const k = t.card; c.card.cls('on', false); if (k) { c.card.e.innerHTML = result(k); again(c.card.e, 'on'); c.card.cls('on', true) } }
  }
  clear() { for (const q of this.pool) { q.age = 9; q.e.className = '' } this.card = null; this.c.card.cls('on', false); this.root.classList.add('off') }
}
const result = (k: NonNullable<Training['card']>) => `<div class="r-badge r${k.rank}">${k.rank ? badge(k.rank === 3 ? 'run15' : 'attack', k.rank as 1 | 2 | 3) : ''}<b>${k.name}</b></div>
  <div class="r-main"><span>${k.title}</span><b>${k.time}</b><em class="${k.best ? 'good' : 'late'}">${k.best ? (k.gap ? `New best, ${Math.abs(k.gap).toFixed(2)} s faster` : 'First time on the board') : `${k.gap.toFixed(2)} s off your best`}</em></div>
  <div class="r-cells">${k.cells.map(([a, b]) => `<div><b>${b}</b><span>${a}</span></div>`).join('')}</div>${k.wanted ? `<div class="r-wanted">${k.wanted}</div>` : ''}`

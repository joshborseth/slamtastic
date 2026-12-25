/** Signs that stand over places in the world, and the names over friends. */
import { Vector3 } from 'three'
import { Cell, el } from './dom.ts'
import { icon } from './icons.ts'
import { TONES, type Frame, type Marker, type Tag } from './types.ts'

type Shown = { box: Cell; tile: Cell; label: Cell; far: Cell; seen: number; x: number; y: number }
const v = new Vector3()
export class Marks {
  private marks = new Map<string, Shown>(); private tags = new Map<number, { box: Cell; name: Cell; life: Cell; seen: number }>(); private turn = 0
  constructor(private root: HTMLElement) {}
  clear() { this.root.replaceChildren(); this.marks.clear(); this.tags.clear() }

  frame(f: Frame) {
    const W = innerWidth, H = innerHeight, taken: [number, number][] = []; this.turn++
    for (const m of f.marks) this.mark(m, f, W, H, taken)
    for (const t of f.tags) this.tag(t, f, W, H)
    for (const [k, m] of this.marks) if (m.seen !== this.turn) { m.box.e.remove(); this.marks.delete(k) }
    for (const [k, m] of this.tags) if (m.seen !== this.turn) { m.box.e.remove(); this.tags.delete(k) }
  }
  private mark(m: Marker, f: Frame, W: number, H: number, taken: [number, number][]) {
    let s = this.marks.get(m.id)
    if (!s) { const box = el('div', 'mark'), tile = el('i', 'tile'), label = el('b'), far = el('span'); box.append(tile, label, far); this.root.append(box); s = { box: new Cell(box), tile: new Cell(tile), label: new Cell(label), far: new Cell(far), seen: 0, x: 0, y: 0 }; this.marks.set(m.id, s) }
    s.seen = this.turn; v.copy(m.at).project(f.camera)
    let x = v.x, y = v.y, edge = false
    if (v.z > 1 || Math.abs(x) > 0.93 || Math.abs(y) > 0.8) { if (v.z > 1) { x = -x; y = -Math.abs(y) - 0.4 } const k = Math.max(Math.abs(x) / 0.93, Math.abs(y) / (y > 0 ? 0.62 : 0.6), 1e-3); if (v.z > 1 || k > 1) { x /= k; y /= k; edge = true } }
    let px = (x * 0.5 + 0.5) * W, py = (-y * 0.5 + 0.5) * H, crowded = false
    for (const [ax, ay] of taken) if (Math.abs(ax - px) < H * 0.06 && Math.abs(ay - py) < H * 0.075) { if (edge) py = ay + (ay > H * 0.6 ? -1 : 1) * H * 0.08; else crowded = true }
    taken.push([px, py])
    s.box.e.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`
    // Under the sights a sign must never hide who stands there.
    const mid = Math.hypot((x * W) / H, y); s.box.css('opacity', m.far < 3 && !edge ? '0' : f.scope ? '.3' : mid < 0.14 ? (f.ads > 0.6 ? '.16' : '.32') : f.ads > 0.6 ? '.6' : '1'); s.box.css('--size', m.far > 45 ? '.86' : '1')
    s.box.tone(m.tone, TONES); s.box.cls('edge', edge); s.box.cls('crowded', crowded); s.box.cls('ring', m.part !== undefined)
    if (m.part !== undefined) s.box.css('--part', m.part.toFixed(2))
    s.tile.html(m.letter ? `<b>${m.letter}</b>` : icon(m.icon)); s.label.text(m.label); s.far.text(`${m.far} m`)
  }
  private tag(t: Tag, f: Frame, W: number, H: number) {
    v.copy(t.at).project(f.camera)
    if (v.z > 1 || Math.abs(v.x) > 1.02 || Math.abs(v.y) > 1.05) return
    let s = this.tags.get(t.seat)
    if (!s) { const box = el('div', 'tag'), name = el('b'), life = el('s'); life.append(el('i')); box.append(name, life); this.root.append(box); s = { box: new Cell(box), name: new Cell(name), life: new Cell(life), seen: 0 }; this.tags.set(t.seat, s) }
    s.seen = this.turn; s.box.e.style.transform = `translate(${((v.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-v.y * 0.5 + 0.5) * H).toFixed(1)}px)`
    s.name.text(t.name); s.life.css('--hp', (t.hp / 100).toFixed(2)); s.life.cls('low', t.hp < 40); s.box.cls('far', t.far > 26); s.box.css('opacity', f.scope ? '.35' : t.far > 55 ? '.55' : '1')
  }
}

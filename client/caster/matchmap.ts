/** A match on one map from above, from its film: where everybody was, the ways they took, and who took down whom from where. An element for any page: `matchMap(id, { mine, seat, open })`. */
import { at } from '../file.ts'
import { Film } from '../../shared/film.ts'
import { TEAMS } from '../../shared/modes.ts'
import type { GameMap } from '../../shared/map.ts'
import { TICK } from '../../shared/net.ts'
import { GUN_NAMES } from '../gfx/guns.ts'
import { ask } from '../helper.ts'
import { Radar } from '../hud/radar.ts'
import { h, write } from '../ui/kit.ts'
import { FilmReel } from './reel.ts'
import { Stats, type Kill } from './stats.ts'
import { EVERY, Tracks } from './tracks.ts'

export type Told = { film: Film; map: GameMap; stats: Stats; tracks: Tracks; plan: HTMLCanvasElement }
/** The last few films stay, so that going to and fro between them asks nobody. */
const known = new Map<string, Promise<Told>>()
export async function fetchFilm(id: string) { const r = await fetch(at(`/api/film?id=${encodeURIComponent(id)}`)); if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'That film could not be loaded.'); return new Film(new Uint8Array(await r.arrayBuffer())) }
export function told(id: string): Promise<Told> {
  let p = known.get(id); if (p) return p
  p = fetchFilm(id).then(async film => {
    const map = await ask('map', film.head.map), who = film.who(film.steps - 1), of = (s: number) => who.find(w => w.seat === s), stats = new Stats(s => of(s)?.team ?? 0, s => of(s)?.name ?? 'Someone', map, film.head.mode), first = film.head.first
    for (const t of new FilmReel(film).between(first - 1, first + film.steps)) { const at = t.tick - first, { a } = t.e; stats.heard(t, a < 8 && film.here(at, a) ? [film.one(at, a, 'x'), film.one(at, a, 'z')] : null) }
    const r = new Radar(); r.draw(map); const plan = r.plan!.image as HTMLCanvasElement; r.plan!.dispose(); return { film, map, stats, tracks: Tracks.of(film), plan }
  })
  known.set(id, p); p.catch(() => known.delete(id)); if (known.size > 4) known.delete(known.keys().next().value!); return p
}
export type Seen = 'heat' | 'ways' | 'kills'
const NAMES: [Seen, string][] = [['heat', 'Time spent'], ['ways', 'Paths'], ['kills', 'Kills and deaths']], SIDE = ['#4f8dff', '#ff4d6d'], HOT = '#3ef2c8', CELL = 0.5
/** How long somebody was at each place, as a cloud: thin where they passed, thick where they stayed. */
export function cloud(rows: readonly (readonly number[])[], [x0, z0, x1, z1]: readonly number[]) {
  const w = Math.ceil((x1 - x0) / CELL), d = Math.ceil((z1 - z0) / CELL); let a = new Float32Array(w * d), b = new Float32Array(w * d)
  for (const r of rows) for (let i = 0; i < r.length; i += 2) { const x = Math.floor((r[i] - x0) / CELL), z = Math.floor((r[i + 1] - z0) / CELL); if (x >= 0 && z >= 0 && x < w && z < d) a[z * w + x]++ }
  // Three soft passes are as good as a round one.
  for (let n = 0; n < 3; n++) for (const [step, most, side] of [[1, w, d], [w, d, w]]) { for (let s = 0; s < side; s++) for (let i = 0; i < most; i++) { const at = s * (step === 1 ? w : 1) + i * step; let sum = 0; for (let k = -2; k <= 2; k++) if (i + k >= 0 && i + k < most) sum += a[at + k * step]; b[at] = sum / 5 } ;[a, b] = [b, a] }
  const some = a.filter(v => v > 0.02).sort(), top = some[Math.floor(some.length * 0.985)] || 1; return { w, d, v: a.map(v => Math.min(1, v / top)) }
}
type Way = { mine?: number; /** Whom it begins with, else with our side. */ seat?: number; /** Opens the film at a moment through somebody's eyes. */ open?: (seconds: number, seat: number) => void; first?: Seen }
export function matchMap(id: string, o: Way = {}): HTMLElement {
  const canvas = h('canvas', { class: 'plan' }), tip = h('span', { class: 'tip', hidden: true }), facts = h('div', { class: 'sum' }), kinds = h('nav'), people = h('div', { class: 'people' }), box = h('div', { class: 'matchmap' }, h('div', { class: 'of' }, kinds, people), h('div', { class: 'over' }, canvas, tip), facts), g = canvas.getContext('2d')!
  // Everybody, a side (8 and 9), or one seat.
  let what = o.first ?? 'heat', who = o.seat ?? (o.mine !== undefined ? 8 + o.mine : 10), t: Told | null = null, near: Kill | null = null
  const colour = (team: number) => SIDE[o.mine === 1 ? 1 - team : team] ?? HOT, cast = () => t!.film.who(t!.film.steps - 1), side = (seat: number) => cast().find(w => w.seat === seat)?.team ?? 0, name = (seat: number) => cast().find(w => w.seat === seat)?.name ?? 'Someone'
  const seats = () => cast().filter(w => who === 10 || w.team === who - 8 || w.seat === who).map(w => w.seat)
  const draw = () => {
    if (!t || !canvas.clientWidth) return; const { bounds } = t.map, [x0, z0, x1, z1] = bounds
    // All of it has to be on the screen at once.
    canvas.style.maxWidth = `calc(var(--tall, 62vh) * ${((x1 - x0) / (z1 - z0)).toFixed(3)})`; const px = canvas.clientWidth * Math.min(2, devicePixelRatio), k = px / (x1 - x0), X = (x: number) => (x - x0) * k, Z = (z: number) => (z - z0) * k, chosen = new Set(seats()); canvas.width = px; canvas.height = (z1 - z0) * k
    g.fillStyle = '#12161b'; g.fillRect(0, 0, canvas.width, canvas.height); g.globalAlpha = what === 'kills' ? 0.5 : 0.62; g.drawImage(t.plan, 0, 0, canvas.width, canvas.height); g.globalAlpha = 1; g.lineCap = g.lineJoin = 'round'
    const c = who === 10 ? HOT : colour(who < 8 ? side(who) : who - 8)
    if (what === 'heat') {
      const { w, d, v } = cloud([...chosen].map(s => t!.tracks.rows[s]), bounds), s = document.createElement('canvas'); s.width = w; s.height = d; const p = s.getContext('2d')!, im = p.createImageData(w, d), rgb = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
      for (let i = 0; i < v.length; i++) { const n = v[i], white = Math.max(0, n - 0.55) / 0.45; for (let j = 0; j < 3; j++) im.data[i * 4 + j] = rgb[j] + (255 - rgb[j]) * white * 0.85; im.data[i * 4 + 3] = 235 * n ** 0.7 } p.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, canvas.width, canvas.height)
    } else if (what === 'ways') for (const s of chosen) {
      const r = t.tracks.rows[s]; g.strokeStyle = who < 8 ? c : colour(side(s)); g.lineWidth = Math.max(1, 0.16 * k); g.globalAlpha = who < 8 ? 0.5 : 0.24; g.beginPath(); let on = false
      for (let i = 0; i < r.length; i += 2) { if (Number.isNaN(r[i]) || (on && Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]) > 5)) { on = false; if (Number.isNaN(r[i])) continue } if (on) g.lineTo(X(r[i]), Z(r[i + 1])); else g.moveTo(X(r[i]), Z(r[i + 1])); on = true } g.stroke(); g.globalAlpha = 1
    } else for (const q of t.stats.kills) {
      const by = chosen.has(q.by) && q.by !== q.to, to = chosen.has(q.to); if (!by && !to) continue; const hot = q === near, one = who !== 10
      if (q.from && q.by !== q.to && (by || hot)) { g.strokeStyle = colour(side(q.by)); g.globalAlpha = hot ? 1 : near ? 0.16 : 0.5; g.lineWidth = Math.max(1, (hot ? 0.3 : 0.13) * k); g.beginPath(); g.moveTo(X(q.from[0]), Z(q.from[1])); g.lineTo(X(q.x), Z(q.z)); g.stroke(); g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(X(q.from[0]), Z(q.from[1]), 0.34 * k, 0, 7); g.fill() }
      const r = 0.44 * k; g.globalAlpha = hot ? 1 : near ? 0.3 : by || !one ? 0.95 : 0.8; for (const [w, col] of [[0.44 * k, '#0b0f14'], [0.22 * k, colour(side(q.to))]] as const) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(X(q.x) - r, Z(q.z) - r); g.lineTo(X(q.x) + r, Z(q.z) + r); g.moveTo(X(q.x) + r, Z(q.z) - r); g.lineTo(X(q.x) - r, Z(q.z) + r); g.stroke() } g.globalAlpha = 1
    }
  }
  /** What the film knows of whoever is chosen. */
  const sum = () => {
    if (!t) return; const chosen = new Set(seats()), n = Math.max(1, chosen.size), kills = t.stats.kills.filter(q => chosen.has(q.by) && q.foe), deaths = t.stats.kills.filter(q => chosen.has(q.to)), far = kills.reduce((a, q) => a + q.far, 0) / Math.max(1, kills.length)
    let way = 0, up = 0; for (const s of chosen) { const r = t.tracks.rows[s]; for (let i = 2; i < r.length; i += 2) { const d = Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]); if (!Number.isNaN(r[i])) up++; if (d < 5) way += d } }
    const f = (v: string, what: string) => h('div', {}, h('b', {}, v), h('span', {}, what)); facts.replaceChildren(f(`${kills.length}`, 'Kills'), f(`${deaths.length}`, 'Deaths'), f(kills.length ? `${Math.round((100 * kills.filter(q => q.head).length) / kills.length)}%` : '0%', 'Headshots'), f(`${far.toFixed(0)} m`, 'Average kill distance'), f(`${(way / 1000 / n).toFixed(1)} km`, n > 1 ? 'Distance per player' : 'Distance run'), f(`${((up * EVERY * TICK) / Math.max(1, deaths.length)).toFixed(0)} s`, 'Average time alive'))
  }
  const all = () => {
    kinds.replaceChildren(...NAMES.map(([k, n]) => h('button', { type: 'button', key: `see:${k}`, class: k === what ? 'on' : '', onclick: () => { what = k; near = null; all() } }, n)))
    if (t) { const b = (n: string, to: number, c = '') => { const e = h('button', { type: 'button', key: `of:${to}`, class: to === who ? 'on' : '', onclick: () => { who = to; near = null; all() } }, n); if (c) e.style.setProperty('--c', c); return e }, order = o.mine === 1 ? [1, 0] : [0, 1]; people.replaceChildren(b('All players', 10), ...order.map(q => h('div', {}, b((t!.film.head.teams ?? TEAMS)[q].name, 8 + q, colour(q)), ...cast().filter(w => w.team === q).map(w => b(w.name, w.seat, colour(q)))))) }
    draw(); sum()
  }
  canvas.onpointermove = e => {
    if (!t || what !== 'kills') return; const r = canvas.getBoundingClientRect(), [x0, z0, x1] = t.map.bounds, m = (x1 - x0) / r.width, x = x0 + (e.clientX - r.left) * m, z = z0 + (e.clientY - r.top) * m, chosen = new Set(seats()); let best = 1.6, now: Kill | null = null
    for (const q of t.stats.kills) if (chosen.has(q.by) || chosen.has(q.to)) { const d = Math.hypot(q.x - x, q.z - z); if (d < best) { best = d; now = q } }
    if (now !== near) { near = now; draw(); tip.hidden = !near; canvas.style.cursor = near && o.open ? 'pointer' : ''; if (near) { const s = (near.tick - t.film.head.first) * TICK; write(tip, `${near.by === near.to ? '' : `${name(near.by)}, ${GUN_NAMES[near.how] ?? 'equipment'}, ${near.far.toFixed(0)} m, `}${name(near.to)} down at ${Math.floor(s / 60)}:${`${Math.floor(s % 60)}`.padStart(2, '0')}`) } }
    if (near) { tip.style.left = `${Math.min(r.width - tip.offsetWidth, Math.max(0, e.clientX - r.left - tip.offsetWidth / 2))}px`; tip.style.top = `${e.clientY - r.top - 34}px` }
  }
  canvas.onpointerleave = () => { if (near) { near = null; tip.hidden = true; draw() } }; canvas.onclick = () => { if (near && t && o.open) o.open(Math.max(0, (near.tick - t.film.head.first) * TICK - 4), near.by) }
  new ResizeObserver(draw).observe(canvas); write(facts, 'Loading the film'); all()
  told(id).then(x => { t = x; all() }, (e: Error) => write(facts, e.message)); return box
}

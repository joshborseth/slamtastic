/** The broadcast alone, over a still, at any moment of a film: `await at(seconds, seat, kind)`. It needs no fast graphics card. `/booth.html?film=<id>&bg=/some.jpg` */
import * as THREE from 'three'
import { Auto } from '../../client/caster/auto.ts'
import { FilmReel } from '../../client/caster/reel.ts'
import { Show } from '../../client/caster/show.ts'
import { Stats } from '../../client/caster/stats.ts'
import { Tracks } from '../../client/caster/tracks.ts'
import type { Kind } from '../../client/caster/views.ts'
import type { Game } from '../../client/game.ts'
import { press } from '../../client/gfx/squeeze.ts'
import type { View } from '../../client/gfx/view.ts'
import { Hud } from '../../client/hud.ts'
import { drawArms } from '../../client/hud/arms.ts'
import { Rules } from '../../client/match/rules.ts'
import * as L from '../../shared/layout.ts'
import { Core } from '../../shared/core.ts'
import { Film } from '../../shared/film.ts'
import { wholeMap } from '../../shared/maps/index.ts'
import { ORDER, TEAMS } from '../../shared/modes.ts'

const ask = new URLSearchParams(location.search), film = new Film(new Uint8Array(await (await fetch(`/api/film?id=${ask.get('film')}`)).arrayBuffer())), reel = new FilmReel(film), map = wholeMap(film.head.map), { mode } = film.head, who = film.who(film.steps - 1)
const canvas = document.querySelector('canvas')!, r = new THREE.WebGLRenderer({ canvas, antialias: false }), camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.06, 900), view = { renderer: r, over: null, camera } as unknown as View; press.start(r); r.setPixelRatio(1); r.autoClear = false; r.setSize(innerWidth, innerHeight, false)
const bg = ask.get('bg'), back = new THREE.Scene(); if (bg) { back.background = await new THREE.TextureLoader().loadAsync(bg); (back.background as THREE.Texture).colorSpace = THREE.SRGBColorSpace } else back.background = new THREE.Color(0x3c4650)
const hud = new Hud(document.body); await drawArms(r); hud.start(map, 'Film', 'ranked', mode); await hud.ready(view, who)
const g = { map, mode, who, teams: film.head.teams ?? TEAMS, series: ask.has('series') ? { wins: [1, 2], at: 3, won: [0, 1, 1], games: [], plan: ORDER.map(mode => ({ map: film.head.map, mode, first: -1 })) } : null, last: reel.at(reel.first), view, hud, rules: new Rules(await Core.load(await (await fetch('/slam.wasm')).arrayBuffer()), map), people: new Map(), side: (s: number) => who.find(w => w.seat === s)?.team ?? 0, name: (s: number) => who.find(w => w.seat === s)?.name ?? 'Someone' } as unknown as Game
const stats = new Stats(g.side, g.name, map, mode); for (const t of reel.between(reel.first - 1, reel.last)) stats.heard(t)
const tracks = Tracks.of(film), show = new Show(g, stats), auto = new Auto(stats, () => undefined)
/** Runs the last seconds before a moment, so that all that comes and goes stands where it would. */
function at(seconds: number, seat = 0, kind: Kind = 'eyes', more: Partial<{ help: boolean; replay: number; speed: number; auto: boolean; live: boolean; behind: number; running: boolean; place: string; before: number }> = {}) {
  const end = reel.first + seconds * 60, from = end - (more.before ?? 6) * 60; show.clear(); show.help = !!more.help; let kept = seat
  for (let t = from; t <= end; t++) {
    const s = reel.at(t); g.last = s; if (ask.has('perks')) for (const [i, u] of s.everyone!.entries()) if (u) u[L.Player.perks] = 0b100101001 << (i % 3)
    if (more.auto) { const w = auto.frame(s, 1 / 60); if (w && 'seat' in w) kept = w.seat }
    const x = s.seen.find(q => q.seat === kept); if (kind === 'above') { const [x0, z0, x1, z1] = map.bounds, high = Math.max(z1 - z0 + 6, (x1 - x0 + 6) / camera.aspect); camera.fov = 24; camera.position.set((x0 + x1) / 2, high / 2 / Math.tan((12 * Math.PI) / 180), (z0 + z1) / 2); camera.rotation.set(-Math.PI / 2, 0, 0, 'YXZ') } else if (x) { camera.fov = 74; camera.position.set(x.x, x.y + 1.6, x.z); camera.rotation.set(x.pitch, x.yaw, 0, 'YXZ') }
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(); for (const e of reel.between(t - 1, t)) show.heard(e, kind === 'eyes' ? kept : -1)
    hud.paint((d, plan) => show.frame(d, plan, 1 / 60, { at: s, tick: t, seat: kept, kind, hidden: kind === 'eyes' ? kept : -1, place: more.place ?? '', trails: tracks.rows.map((_, i) => tracks.trail(i, t, kind === 'above' ? 9 : 3.5)), replay: more.replay ?? -1, speed: more.speed ?? 1, running: more.running ?? true, auto: !!more.auto, live: !!more.live, behind: more.behind ?? 0, low: 0, notes: null, since: 0, floor: 0 }))
  }
  r.clear(); r.render(back, camera); view.over!(r); return (hud as unknown as { ink: { many: number } }).ink.many
}
Object.assign(window, { at, show, stats, marks: stats.marks.map(m => [Math.round((m.tick - reel.first) / 60), m.kind, m.text]), ready: true })

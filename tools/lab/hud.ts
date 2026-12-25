/** The HUD alone, over a still, in moments made up for it: `await moment('fight')`. It needs no match and no fast graphics card, so every size and state can be looked at. `/hud.html?bg=/some.jpg` */
import * as THREE from 'three'
import type { View } from '../../client/gfx/view.ts'
import { press } from '../../client/gfx/squeeze.ts'
import { Hud } from '../../client/hud.ts'
import { drawArms } from '../../client/hud/arms.ts'
import type { Frame } from '../../client/hud/types.ts'
import type { Training } from '../../client/hud/trainer.ts'
import { wholeMap } from '../../shared/maps/index.ts'
import type { Who } from '../../shared/net.ts'
import { plain } from '../../shared/look.ts'

const canvas = document.querySelector('canvas')!, r = new THREE.WebGLRenderer({ canvas, antialias: false }), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.06, 900), view = { renderer: r, over: null, camera } as unknown as View
press.start(r); r.setPixelRatio(1); r.autoClear = false; r.setSize(innerWidth, innerHeight, false); addEventListener('resize', () => { r.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() })
const bg = new URLSearchParams(location.search).get('bg'), back = new THREE.Scene(); if (bg) { back.background = await new THREE.TextureLoader().loadAsync(bg); (back.background as THREE.Texture).colorSpace = THREE.SRGBColorSpace }
const names = ['Recruit 1001', 'Vasquez', 'Teller', 'Okafor', 'Marrow', 'Bishop', 'Lind', 'Pike'], who = names.map((name, seat) => ({ seat, name, team: seat > 3 ? 1 : 0, look: { ...plain(), patch: seat }, gun: 0, away: false, pad: false }) as unknown as Who)
const hud = new Hud(document.body), map = wholeMap('drydock'); await drawArms(r); hud.start(map, 'Lockdown', 'quick', 0); await hud.ready(view, who)
camera.position.set(0, 1.7, 0); camera.updateMatrixWorld()
const at = (x: number, y: number, far: number) => { const t = Math.tan((camera.fov * Math.PI) / 360) * far; return new THREE.Vector3(x * t * camera.aspect, 1.7 + y * t, -far) }
const base = (): Frame => ({
  on: true, calm: false, camera, me: { x: 0, z: 0, yaw: 0.4 }, target: '', targetAt: null, frags: [], stake: '', us: 48, them: 36, limit: 100, clock: 261, urgent: false, bomb: false, status: { icon: 'defend', text: 'Center', time: '24', tone: 'ours', part: 0.4 },
  aim: { x: 0, y: 0 }, marks: [{ id: 'zone', at: at(0.42, 0.16, 24), icon: 'defend', tone: 'ours', label: 'Center', far: 24, part: 0.4 }], pings: [], tags: [{ seat: 1, at: at(-0.36, 0.12, 14), name: 'Vasquez', hp: 70, far: 14, work: false }, { seat: 2, at: at(-0.62, 0.2, 34), name: 'Teller', hp: 100, far: 34, work: false }],
  dots: [{ x: -5, z: -9, yaw: 0.2, ours: true, loud: 1, dead: false, carry: false, up: 0, shot: 9, hurt: 9, fell: 9 }, { x: 4, z: 6, yaw: 2, ours: true, loud: 1, dead: false, carry: false, up: 0, shot: 9, hurt: 9, fell: 9 }, { x: 9, z: 3, yaw: 2, ours: true, loud: 1, dead: true, carry: false, up: 0, shot: 9, hurt: 9, fell: 9 }, { x: 6, z: -8, yaw: 2, ours: false, loud: 0.8, dead: false, carry: false, up: 3, shot: 9, hurt: 9, fell: 9 }, { x: -9, z: 1, yaw: 2, ours: false, loud: 0.4, dead: false, carry: false, up: 0, shot: 9, hurt: 9, fell: 9 }], falls: [],
  ours: [0, 1, 2, 3].map(seat => ({ seat, up: seat !== 3, hp: [100, 70, 32, 0][seat], me: !seat, carry: false })), theirs: [4, 5, 6, 7].map(seat => ({ seat, up: seat !== 5, hp: 100, me: false, carry: false })),
  alive: true, spawn: 0, count: 0, hp: 100, streak: 2, ammo: 27, mag: 32, reload: -1, gun: 0, spare: 4, nades: 2, fuel: 1, burning: false, carry: false, bag: false, prompt: null, spread: 0.09, ads: 0, scope: false, over: false, sprint: 0, board: null, pad: false,
})
let training: Training | null = null, f = base()
const run = (secs: number) => { for (let t = 0; t < secs; t += 1 / 60) hud.frame(f, 1 / 60, training, seat => who[seat].look, 0) }
const MOMENTS: Record<string, () => void> = {
  calm: () => { run(3); f.calm = true; run(4) },
  fight: () => { run(3); f.hp = 64; f.streak = 5; f.ammo = 19; f.target = 'Marrow'; f.targetAt = at(0.02, 0.1, 18); f.fuel = 0.5; f.burning = true; hud.fell({ by: 'Teller', byOurs: true, who: 'Bishop', whoOurs: false, how: 1, mine: false, alone: false, signs: [] }); hud.fell({ by: 'Marrow', byOurs: false, who: 'Okafor', whoOurs: true, how: 21, mine: false, alone: false, signs: [] }); run(0.5); hud.fell({ by: names[0], byOurs: true, who: 'Pike', whoOurs: false, how: 0, mine: true, alone: false, signs: ['skull', 'flame'] }); hud.points(100, 'Headshot'); hud.points(25, 'Assist'); hud.medal('double'); hud.medal('head'); hud.medal('clutch'); run(0.7); hud.hurt(1.4, 0.5); hud.hurt(-1.7, 0.2); hud.hit(false, false); run(0.08) },
  kill: () => { run(3); f.ads = 1; f.ammo = 6; f.target = 'Marrow'; f.targetAt = at(0.005, 0.07, 26); run(0.4); hud.hit(true, true); hud.points(100, 'Headshot'); hud.medal('head'); run(0.12) },
  dry: () => { run(3); f.ammo = 0; f.hp = 22; f.nades = 0; f.prompt = { action: 'use', text: 'Plant the bomb', hold: 0.6 }; hud.hurt(3.1, 1); run(0.4) },
  reload: () => { run(3); f.ammo = 6; f.reload = 0.6; f.hp = 81; hud.banner('New zone', 'Loading dock', 1800); hud.medal('guard'); run(0.5) },
  scope: () => { run(3); f.gun = 2; f.mag = 5; f.ammo = 1; f.scope = true; f.ads = 1; f.target = 'Marrow'; f.targetAt = at(0.01, 0.12, 60); run(0.5) },
  killcam: () => { run(3); f.alive = false; f.spawn = 2.3; hud.filmed = 'soon'; hud.kill.open({ name: 'Marrow', ours: false, patch: 4, gun: 0, how: 'Ripsaw', hot: 'Headshot', more: ['23 m'], duel: '2 : 1', hp: 45, parts: new URLSearchParams(location.search).has('bare') ? '' : 'Reflex, Suppressor, Foregrip, Extended' }); hud.kill.count(2.3); run(0.8) },
  down: () => { run(1); f.alive = false; f.spawn = 0; hud.watching('Vasquez', 70, '', [{ keys: ['ads', 'fire'], buttons: ['lb', 'rb'], text: 'Switch' }, { keys: ['jump'], buttons: ['y'], text: 'Third person' }]); run(0.6) },
  count: () => { f.count = 2.6; run(0.4) },
  frag: () => { run(3); f.frags = [{ yaw: 0.4 + 1.2, far: 5.5 }, { yaw: 0.4 - 2.4, far: 2 }]; f.stake = 'ours'; f.us = 96; f.status = { icon: 'fight', text: 'Contested', time: '8', tone: 'fight', part: 0.13, inside: true }; f.marks.push({ id: 'next', at: at(-0.5, 0.05, 48), icon: 'zone', tone: 'open', label: 'Next', far: 48, part: 0.8 }); f.dots[0].shot = 0.05; f.dots[1].hurt = 0.1; f.dots[2].fell = 0.5; run(0.3) },
  ping: () => { run(3); f.pings = [{ seat: 1, at: at(-0.32, 0.04, 18), name: 'Vasquez', danger: false, far: 18, age: 0.2, life: 6 }, { seat: 2, at: at(0.03, 0.01, 26), name: 'Teller', danger: true, far: 26, age: 0.15, life: 6 }]; f.dots[0].shot = 0.08; f.dots[1].hurt = 0.12; f.dots[2].fell = 1.2; run(0.25) },
  carry: () => { run(3); f.carry = true; f.status = { icon: 'core', text: 'You have the core', time: '', tone: 'ours', part: 0 }; f.stake = 'theirs'; f.marks = []; run(0.5) },
  bag: () => { f.bag = true; f.status = { icon: 'attack', text: 'You have the bomb', time: '', tone: 'theirs', part: 0 }; f.marks = [{ id: 'bomb', at: f.tags[0].at, icon: 'bomb', tone: 'ours', label: 'Escort', far: 14, borne: true }]; f.dots[0].carry = true; run(3) },
  work: () => { f.tags[0].work = true; run(3) },
  bomb: () => { f.bomb = f.urgent = true; f.clock = 23; f.limit = 4; f.us = 2; f.them = 3; f.status = { icon: 'bomb', text: 'Bomb at A', time: '', tone: 'fight', part: 0.5 }; f.marks = [{ id: 'a', at: at(0.3, 0.1, 20), icon: 'attack', tone: 'theirs', label: 'Plant', far: 20, letter: 'A' }, { id: 'b', at: at(-0.3, 0.1, 50), icon: 'bomb', tone: 'fight', label: 'Defuse', far: 50, part: 0.4 }, { id: 'c', at: at(4, 0.1, 50), icon: 'core', tone: 'open', label: 'Core', far: 9 }]; run(3); hud.banner('Bomb planted', 'Site A', 2200, 'bad'); run(0.5) },
  race: () => { hud.start(map, 'Team Deathmatch', 'quick', 0); f.limit = 50; f.us = 49; f.them = 44; f.stake = 'ours'; f.status = null; f.marks = []; run(3); hud.banner('One more', 'The next kill wins', 2600, 'good'); run(0.6) },
  end: () => { run(1); f.over = true; hud.banner('Victory', '100 to 86', 2600, 'large good'); run(0.8) },
  range: () => { hud.start(wholeMap('range'), 'Range', 'range', 3); training = { title: 'Ripsaw', time: '', best: 'Best 21.4', count: 0, pips: null, cells: [['Hits', '64%'], ['Head', '12%'], ['Damage a second', '410']], card: null }; f.marks = []; run(3); hud.number(at(0.1, 0.1, 12), 34, 1, false); hud.number(at(0.2, 0.1, 12), 88, 2, true); run(0.2) },
  course: () => { hud.start(wholeMap('range'), 'Range', 'range', 3); training = { title: 'Course', time: '12.42', best: 'Best 21.4', count: 0, pips: [7, 20], cells: [['Hits', '64%'], ['Head', '12%']], card: { title: 'Drill, Ripsaw', time: '19.86', rank: 2, name: 'Gold', best: true, gap: -1.54, wanted: 'Elite at 17.0', cells: [['Hits', '82%'], ['Head', '31%'], ['Shots', '64']] } }; f.marks = []; run(2) },
}
Object.assign(window, { hud, base, moment: (name: string) => { hud.stop(); hud.start(map, 'Lockdown', 'quick', 0); training = null; f = base(); f.pad = pad; MOMENTS[name](); r.clear(); if (bg) r.render(back, camera); view.over!(r); return (hud as unknown as { ink: { many: number } }).ink.many }, ready: true })
const pad = new URLSearchParams(location.search).has('pad')

/** Frames of a match that is none, with everything on the display that a fight can bring. Drawn behind the loading screen, they make sure that no word is measured and no part of the display is drawn for the first time while somebody plays. */
import { Vector3, type PerspectiveCamera } from 'three'
import { PARTS } from '../../shared/kits.ts'
import * as L from '../../shared/layout.ts'
import type { GameMap } from '../../shared/map.ts'
import { MODES } from '../../shared/modes.ts'
import type { Who } from '../../shared/net.ts'
import { GUN_NAMES } from '../gfx/guns.ts'
import { MEDALS, type Medal } from './icons.ts'
import type { KillShow } from './killcard.ts'
import type { Ticker } from './ticker.ts'
import type { Frame } from './types.ts'

/** What is written large or beside the points in every match. */
const SAID = [['Go', ''], ['New hill', ''], ['Attack', ''], ['Defend', ''], ['Round won', 'Everyone eliminated'], ['Round lost', 'Time is up'], ['Goal', ''], ['Bomb planted', 'Site A'], ['Last one standing', '1v3'], ['Sides changed', 'The enemy now spawns at the other end'], ['One more kill', 'It wins the match'], ['Overtime', 'Next point wins']] as const
const EARNED = ['Kill', 'Headshot', 'Assist', 'Melee', 'Hill captured', 'Teammate killed']
const SHOWN = Object.keys(MEDALS) as Medal[], KINDS = PARTS.map(l => l.map(p => p.name))

/** One frame after another. Before each it tells the feed and the card what they show. */
export function* dry(map: GameMap, who: readonly Who[], mode: number, me: number, camera: PerspectiveCamera, ticker: Ticker, kill: KillShow): Generator<Frame> {
  const team = who.find(w => w.seat === me)?.team ?? 0, ahead = new Vector3(0, 0, -12).applyQuaternion(camera.quaternion).add(camera.position), names = [...new Set([...(map.calls ?? []).map(c => c.name), ...map.zones, ...map.sites, ...(map.points ?? [])])], turns = Math.max(16, who.length * 2, names.length)
  for (let i = 0; i < turns; i++) {
    const w = who[i % who.length], other = who[(i + 1) % who.length], ours = w.team === team, name = names[i % names.length] ?? '', [a, b] = SAID[i % SAID.length], alive = i % 2 === 0, by = who[(i >> 1) % who.length], gun = i % L.GUNS, tone = ours ? 'ours' : 'theirs', at = ahead.clone().add(new Vector3((i % 5) - 2, (i % 3) - 1, 0))
    ticker.fell({ by: w.name, byOurs: ours, who: other.name, whoOurs: other.team === team, how: gun, mine: i % 3 === 0, alone: false, signs: i % 2 ? ['head'] : [], trade: i % 5 === 0 }); ticker.points(100, EARNED[i % EARNED.length]); ticker.medal(SHOWN[i % SHOWN.length]); ticker.banner(a, b || name, 900, ours ? 'good' : 'bad')
    if (!alive) kill.open({ name: by.name, ours: by.team === team, patch: by.look.patch, gun, how: GUN_NAMES[gun], hot: 'Headshot', more: [`${i + 10} m`], duel: `${i % 10} : ${(i + 1) % 10}`, hp: 100 - i, parts: KINDS.map(l => l[1 + (i % (l.length - 1))]).join(', ') }); else kill.close()
    const tag = (w: Who, k: number) => ({ seat: w.seat, at: at.clone().add(new Vector3(k / 2, 1, 0)), name: w.name, hp: 100 - k * 9, far: 8 + k * 7, work: k === 1 })
    const f: Frame = {
      side: team, sides: ['', ''], on: true, calm: false, camera, aim: { x: 0, y: 0 }, me: { x: 0, z: 0, yaw: i / 2 }, target: ours ? '' : w.name, targetAt: ours ? null : at,
      marks: [{ id: 'zone', at, icon: 'zone', tone, label: name, far: i, part: 0.4, letter: 'A', area: true }, { id: 'next', at: at.clone().setX(at.x + 900), icon: 'attack', tone: 'fight', label: 'Contested', far: 12, area: true }],
      pings: [{ seat: w.seat, at, name: w.name, danger: !ours, far: 12, age: 1, life: 6, call: 0, text: '' }], tags: who.filter(w => w.team === team).map(tag),
      dots: who.map((w, k) => ({ x: k * 3 - 9, z: k * 2 - 7, yaw: k, ours: w.team === team, loud: 1, dead: k === i % 8, carry: k === 2, up: k - 3, shot: 0.1, hurt: 0.1, fell: k === i % 8 ? 0.2 : 9 })), falls: [{ x: 4, z: 4, age: 1 }], frags: [{ yaw: i, far: 4 }],
      us: 17 + i, them: 23 + i, limit: MODES[mode].limit, clock: 40 - i, urgent: i % 2 > 0, bomb: false, stake: '', status: { icon: 'zone', text: name, time: `${i}`, tone, part: 0.5, inside: alive }, round: 0, attack: ours, alone: 0, series: null, field: null, zones: [], lives: null,
      ours: who.filter(w => w.team === team).map(w => ({ seat: w.seat, up: true, hp: 100, me: w.seat === me, carry: false })), theirs: who.filter(w => w.team !== team).map((w, k) => ({ seat: w.seat, up: k > 0, hp: 60, me: false, carry: false })), hill: mode === L.M_ZONE ? { at: 1 + (i % 5), name, next: 2, then: names[(i + 1) % names.length] ?? '', left: 9, many: 5 } : null,
      alive, spawn: alive ? 0 : 2.4, count: 0, hp: 100 - i * 4, streak: i % 5, ammo: i, mag: 30, reload: i % 6 === 2 ? 0.5 : -1, gun, spare: L.SIDEARM, carry: false, bag: false, prompt: null, lethal: { icon: 'frag', n: 1, of: 1 }, tac: { icon: 'smoke', n: 1, of: 1 }, back: 0, cook: i % 6 === 4 ? 0.5 : -1, perks: 7, legs: 1 - i / turns, flat: false,
      spread: 0.05, ads: i % 6 === 5 ? 1 : 0, scope: false, over: false, sprint: 0, board: i % 8 === 6 ? who.map(w => ({ seat: w.seat, name: w.name, team: w.team, ours: w.team === team, me: w.seat === me, away: false, pad: w.seat % 2 > 0, kills: 9, deaths: 8, assists: 7, score: 1650, objA: 34, objB: 2, alive: w.seat % 3 > 0 })) : null, pad: false, places: map.zones.map((n, k) => ({ x: k * 6 - 12, z: 5 - k * 3, w: 4, d: 3, label: `${k + 1}`, name: n, tone: 'open' as const, on: k === i % 5 ? 2 : 0 })),
      home: { x: 0, z: 9 }, clouds: [{ x: 6, z: 6, left: 5 }], place: name, chart: i % 8 === 7, wheel: null,
    }
    yield f
  }
}

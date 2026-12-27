/** Whoever leaves in the middle of a match is gone: no dot, no name and no body stays behind, neither from the last steps that still come late nor from a film they are in. */
import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { plain } from '../shared/look.ts'

const any: object = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, construct: () => any, set: () => true })
class Deaf { postMessage() {} addEventListener() {} terminate() {} }
Object.assign(globalThis, { document: any, window: globalThis, Path2D: Deaf, Worker: Deaf, localStorage: { getItem: () => null, setItem() {} }, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, location: { search: '', href: 'http://x/', origin: 'http://x' } })
const { People } = await import('../client/match/people.ts'), { Replay } = await import('../client/match/replay.ts')
type Folk = InstanceType<typeof People>; type Snaps = Parameters<Folk['show']>[0]

const seen = (seat: number, alive = true) => ({ seat, team: seat & 1, x: seat * 3, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, h: 1.8, hp: 100, alive, gun: 0, kit: 0, ads: 0, sprint: 0, reload: -1, melee: -1, nade: -1, swap: -1, ground: true, slide: false })
const snap = (tick: number, ...seats: number[]) => ({ tick, seen: seats.map(s => seen(s)), match: new Uint32Array(64), events: [], nades: [], own: new Uint32Array(64) })
/** Four in a match, ourselves on seat 0, and a page that draws nothing. */
function page() {
  const idle = { cut() {}, show() {}, leave() {}, clear() {}, add() {}, of() {}, wade() {}, shown() {}, slid() {} }, g = { me: 0, team: 0, who: [0, 1, 2, 3].map(seat => ({ seat, team: seat & 1, name: `P${seat}`, look: plain() })), last: null as unknown, group: new THREE.Group(), view: { camera: new THREE.PerspectiveCamera(), people: [], cut: false }, teams: [{ name: 'X' }, { name: 'Y' }], cast: () => 1, time: 0, trainer: null, map: {}, sound: idle, news: idle, fx: idle, pov: idle, things: idle }
  const people = Object.assign(Object.create(People.prototype) as object, { g, all: new Map(), rest: [], parted: new Set(), hush: true, glints: idle, lasers: idle }) as unknown as Folk; Object.assign(g, { people })
  const show = (tick: number, ...of: ReturnType<typeof snap>[]) => { g.last = of.at(-1); people.show(of as unknown as Snaps, tick, 0.016, 0, true) }
  /** They leave: the page is told who is left, and who is left is what counts from now on. */
  const goes = (seat: number) => { g.who = g.who.filter(w => w.seat !== seat); people.setWho(g.who as never) }
  const there = () => ({ bodies: [...people.all.keys()].sort(), dots: people.rest.filter(o => o.seen?.alive).map(o => o.seat).sort(), mates: people.mates().map(o => o.seat) })
  show(2, snap(0, 0, 1, 2, 3), snap(3, 0, 1, 2, 3)); expect(there()).toEqual({ bodies: [0, 1, 2, 3], dots: [1, 2, 3], mates: [2] })
  return { g, people, show, goes, there }
}
const LEFT = { bodies: [0, 1, 3], dots: [1, 3], mates: [] }

test('the picture is a little behind the news, and the steps in which somebody was still there do not bring them back', () => {
  const { show, goes, there } = page(); goes(2); expect(there()).toEqual(LEFT)
  show(2.5, snap(0, 0, 1, 2, 3), snap(3, 0, 1, 2, 3)); expect(there()).toEqual(LEFT)
  show(5, snap(3, 0, 1, 2, 3), snap(6, 0, 1, 3)); show(8, snap(6, 0, 1, 3), snap(9, 0, 1, 3)); expect(there()).toEqual(LEFT)
})
test('a film shows them once more, and with its end they are gone again', () => {
  const { g, people, show, goes, there } = page(), film = Array.from({ length: 24 }, (_, i) => snap(i, 0, 1, 2, 3)); goes(2); show(8, snap(6, 0, 1, 3), snap(9, 0, 1, 3))
  const r = new Replay(g as never); Object.assign(r, { snaps: film, deed: { kind: 'kill', tick: 12, by: 2, to: 1 }, on: true }); r.seek(6, -1); for (let i = 0; i < 4; i++) r.frame(0.05)
  expect([...people.all.keys()].sort()).toEqual([0, 1, 2, 3]); expect(people.get(2)!.man.root.visible).toBe(true)
  r.stop(); expect(there()).toEqual(LEFT)
})
test('somebody who has just come is there before the news of who they are', () => {
  const { g, show, there, people } = page(); show(5, snap(3, 0, 1, 2, 3), snap(6, 0, 1, 2, 3, 4)); expect(there().bodies).toEqual([0, 1, 2, 3, 4])
  const body = people.get(4)!.man; g.who = [...g.who, { seat: 4, team: 0, name: 'P4', look: plain() }]; people.setWho(g.who as never); show(8, snap(6, 0, 1, 2, 3, 4), snap(9, 0, 1, 2, 3, 4)); expect(people.get(4)!.man).toBe(body); expect(there().dots).toEqual([1, 2, 3, 4])
})

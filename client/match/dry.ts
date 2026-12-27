/** What is gone through behind the loading screen: everything the browser would otherwise do for the first time, and slowly, in the middle of a fight. None of it is needed to play. A piece that fails is told once and left out, the next ones go on, and nobody is kept out of a match for the sake of a smooth picture. */
import { Vector3 } from 'three'
import type { Game } from '../game.ts'
import { breath } from '../gfx/breath.ts'
import { readSnapshot, stirred } from '../../shared/net.ts'
import { Down } from './down.ts'
import { wayAhead } from './entrance.ts'
import { cover } from './filled.ts'
import { STIRRED } from './people.ts'

/** One piece: what it is called, and what it does, at once or in steps between which the page may draw. */
export type Piece = readonly [name: string, go: () => Iterable<unknown> | void]

/** Does one piece after the other. Whoever has left (`off`) waits for none of them, and hears of nothing that fails then. */
export async function tried(pieces: Iterable<Piece>, off: AbortSignal) {
  const failed = (name: string, e: unknown) => { if (!off.aborted) console.error(`Left out before the match: ${name}.`, e) }
  try {
    for (const [name, go] of pieces) {
      if (off.aborted) return
      try { for (const _ of go() ?? []) { await breath(); if (off.aborted) return } } catch (e) { failed(name, e) }
      await breath()
    }
  } catch (e) { failed('all that was still to come', e) }
}
/** Something that nobody sees or hears, all of it at once. However it ends, everything stands as it stood before. */
export function unseen(g: Game, what: () => void) {
  const { sound, people, input, eyes, replay, pov, things, fx, view, news, smoke, rules } = g, own = rules.own.u.slice(), hands = view.handsOn, all = people.keep(), thrown = [...news.thrown], many = smoke.length, eye = view.camera.position.clone(), way = view.camera.quaternion.clone()
  sound.quiet = people.hush = input.numb = true
  try { what() } finally {
    for (const back of [
      () => { rules.own.u.set(own) }, () => replay.stop(), () => replay.forget(), () => pov.leave(), () => things.cut(), () => things.hide(), () => fx.clear(), () => fx.hold(null), () => { smoke.length = Math.min(many, smoke.length); news.thrown.splice(0, news.thrown.length, ...thrown) }, all,
      () => { view.camera.position.copy(eye); view.camera.quaternion.copy(way) }, () => eyes.fresh(), () => { view.handsOn = hands },
    ]) try { back() } catch (e) { console.error('Not put back before the match:', e) }
    sound.quiet = people.hush = input.numb = false
  }
}
/** Everything there is to go through before this match. */
export function* pieces(g: Game): Generator<Piece> {
  const { people, view, map } = g, fights = !g.trainer && !g.booth
  yield ['a fall', () => people.rehearse()]
  yield ['what one can hide behind', () => { cover(map) }]
  if (fights) yield ['the display', () => g.hud.rehearse(map, g.me, view.camera)]
  if (!g.trainer) yield ['the films', () => g.cine.ahead()]
  // The rest is about ourselves in the match as it is now, and while we wait here somebody may take us down.
  const now = (name: string, what: () => void): Piece[] => (fights && g.last && g.alive ? [[name, () => unseen(g, what)]] : [])
  const foe = () => people.rest.find(o => o.who?.team !== g.team), news = () => g.tape.cut(g.last!.tick - 60, g.last!.tick)
  yield* now('what lies around', () => { const s = { ...g.last!, nades: [] }; g.things.show(s, 0.01, g.me, [s], s.tick, true) })
  yield* now('a film', () => { const by = foe(); if (by) g.replay.rehearse(news(), by.seat, g.me) })
  yield* now('the first shots', () => g.news.rehearse())
  yield* now('the others', () => { const raw = news().at(-1), l = raw ? stirred(raw, STIRRED).map(readSnapshot) : []; if (!l.length) return; g.kept.push(l); people.stirred(l, o => g.pov.rehearse(o)) })
  yield* now('our hands', () => g.eyes.rehearse())
  yield* now('our own fall', () => { const down = new Down(g, view.camera.position.clone(), foe()?.seat ?? -1, new Vector3(), new Vector3(1, 0, 0)); g.kept.push(down); down.frame(0.01) })
  yield* now('what the display is told', () => { g.kept.push(g.screen.rehearse()) })
  if (fights && g.last && g.alive) yield ['the way in', () => wayAhead(g)]
}

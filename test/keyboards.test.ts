/** The ready sets of keys, and the one stick: every one of them can play the whole game. */
import { expect, test } from 'bun:test'
import { KEYBOARDS } from '../client/input/keyboards.ts'
import { LAYOUTS, OWN_LAYOUT } from '../client/input/layouts.ts'
import { hands, menuButton, oneHand, padBinds, useOneHand } from '../client/input/pads.ts'
import { settings, type Action } from '../client/settings.ts'

const MUST: Action[] = ['forward', 'back', 'left', 'right', 'jump', 'crouch', 'sprint', 'fire', 'ads', 'reload', 'swap', 'melee', 'nade', 'tac', 'use', 'ping', 'scores', 'map']
test('no key does two things, and nothing is left without one', () => {
  for (const k of KEYBOARDS) {
    const all = [...Object.values(k.keys), ...Object.values(k.keys2)].filter(Boolean)
    expect([k.name, all.filter((c, i) => all.indexOf(c) !== i)]).toEqual([k.name, []])
    expect([k.name, MUST.filter(a => !k.keys[a] && !k.keys2[a])]).toEqual([k.name, []])
  }
})
test('one stick walks and turns, and looks around while one aims', () => {
  const was = { one: settings.oneStick, south: settings.southpaw }
  try {
    settings.oneStick = true; settings.southpaw = false
    expect(hands([0.5, -1, 0, 0])).toEqual([0, -1, 0.5, 0]); expect(hands([0.5, -1, 0, 0], true)).toEqual([0, 0, 0.5, -1])
    settings.southpaw = true; expect(hands([0, 0, 0.5, -1])).toEqual([0, -1, 0.5, 0])
  } finally { settings.oneStick = was.one; settings.southpaw = was.south }
})
test('one hand reaches what a fight needs, and the menus', () => {
  const was = structuredClone(settings), NEED: Action[] = ['fire', 'ads', 'jump', 'crouch', 'reload', 'swap', 'melee'], LEFT = ['lt', 'lb', 'l3', 'up', 'down', 'left', 'right', 'back'], RIGHT = ['rt', 'rb', 'r3', 'a', 'b', 'x', 'y', 'start']
  try {
    for (const [hand, side] of [[1, LEFT], [2, RIGHT]] as const) {
      useOneHand(hand); expect(oneHand()).toBe(hand); const does = padBinds()
      expect(NEED.filter(a => !side.some(b => does[b as 'a'] === a))).toEqual([])
      for (const l of LAYOUTS) expect(Object.values(LAYOUTS[0].does).filter(a => !Object.values(l.does).includes(a))).toEqual([])
    }
    useOneHand(1); expect([menuButton('l3'), menuButton('lt')]).toEqual(['a', 'b']); useOneHand(0); expect([menuButton('l3'), settings.layout, LAYOUTS[OWN_LAYOUT].name]).toEqual(['l3', 0, 'Custom'])
  } finally { Object.assign(settings, was) }
})

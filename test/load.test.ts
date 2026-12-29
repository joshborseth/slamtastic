/** The ten points: what a class may hold, what it costs, what goes when it is too much, and what ranked makes of it. */
import { expect, test } from 'bun:test'
import { catless, banned, bannedPerk, className, cost, inHand, MOST_WILD, partsOn, POINTS, READY, ROLES, roomFor, seconds, strict, tidyLoad, within, type Load } from '../shared/classes.ts'
import { codeOf, fromCode } from '../shared/code.ts'
import { bits, DANGER, EACH, GREED, GUNFIGHTER, LETHALS, many, OVERKILL, PERKS, perksIn, PLACES, SECOND_GUNFIGHTER, TACTICALS, WILDCARDS } from '../shared/gear.ts'
import { GRIP, LASER, partOf, partsFor, SLOTS, tidyKit, withPart } from '../shared/kits.ts'
import * as L from '../shared/layout.ts'
import { MAINS } from '../shared/modes.ts'
import { offers, over, pieceName, pieces, pressed, spare, swaps, wish, without } from '../shared/pieces.ts'

const NONE: Load = { gun: 0, kit: 0, second: L.NO_GUN, kit2: 0, perks: 0, lethal: 0, lethals: 0, tac: 0, tacs: 0, wild: 0 }
let seed = 11; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, upTo = (n: number) => Math.floor(rnd() * n)
/** Anything at all, as a stranger might send it. */
const odd = () => ({ gun: rnd() < 0.1 ? L.NO_GUN : upTo(12), kit: upTo(65536), second: rnd() < 0.3 ? L.NO_GUN : upTo(12), kit2: upTo(65536), perks: upTo(4096), lethal: upTo(4), lethals: upTo(4), tac: upTo(5), tacs: upTo(4), wild: upTo(128) })
const some = (n: number) => Array.from({ length: n }, () => tidyLoad(odd()))
/** Without its name. */
const bare = ({ name: _, ...x }: { name: string } & Load): Load => x
/** Everything one press on the page can ask for. */
const asks = (l: Load): Partial<Load>[] => [
  ...MAINS.filter(g => g !== l.gun).map(gun => ({ gun, kit: tidyKit(gun, l.kit) })), ...(l.gun === L.NO_GUN ? [] : SLOTS.flatMap((_, s) => partsFor(l.gun, s).map(p => ({ kit: withPart(l.kit, s, p) })))),
  ...[L.SIDEARM, ...MAINS].filter(g => g !== l.gun && g !== l.second).map(second => ({ second, kit2: 0 })), ...(l.second === L.NO_GUN ? [] : SLOTS.flatMap((_, s) => partsFor(l.second, s).map(p => ({ kit2: withPart(l.kit2, s, p) })))),
  ...PERKS.map((_, i) => ({ perks: pressed(l, i) })), ...[1, 2].flatMap(k => [1, 2].flatMap(n => [{ lethal: k, lethals: n }, { tac: k, tacs: n }])), ...WILDCARDS.map((_, i) => ({ wild: l.wild | (1 << i) })),
]

test('three places for perks with four in each, and every thing says what it does', () => {
  expect(PERKS).toHaveLength(PLACES * EACH); for (let p = 0; p < PLACES; p++) expect(perksIn(p)).toEqual([0, 1, 2, 3].map(i => p * EACH + i))
  for (const x of [...PERKS, ...LETHALS.slice(1), ...TACTICALS.slice(1), ...WILDCARDS]) { expect(x.name).toBeTruthy(); expect(x.gives).toMatch(/\.$/); expect(x.gives.length).toBeLessThan(75) }
  // The numbers of the rules, in the order of the names.
  expect([L.PK_FLAK, L.PK_MASK, L.PK_QUICK, L.PK_TOUGH, L.PK_HANDS, L.PK_GUNG, L.PK_RESTOCK, L.PK_STEADY, L.PK_SILENT, L.PK_DOUBLE, L.PK_LIGHT, L.PK_AWARE].map(b => PERKS[Math.log2(b)].name)).toEqual(PERKS.map(p => p.name))
  expect([L.FRAG, L.SEMTEX].map(i => LETHALS[i].name)).toEqual(['Frag', 'Semtex']); expect([L.STUN, L.SMOKE, L.STIM].map(i => TACTICALS[i].name)).toEqual(['Stun', 'Smoke', 'Stim'])
  expect(bits(0b10110)).toEqual([1, 2, 4]); expect(many(0b10110)).toBe(3); expect(bits(0)).toEqual([])
})
test('each thing costs one point, and nothing costs nothing', () => {
  expect(cost(NONE)).toBe(1); expect(cost({ ...NONE, kit: 0x1111 })).toBe(5); expect(cost({ ...NONE, second: 4, kit2: 0x1010 })).toBe(4); expect(cost({ ...NONE, perks: 0b100010001 })).toBe(4)
  expect(cost({ ...NONE, lethal: 1, lethals: 2, wild: DANGER })).toBe(4); expect(cost({ ...NONE, tac: 1, tacs: 2 })).toBe(3); expect(cost({ ...NONE, gun: L.NO_GUN, kit: 0x1111, second: 4 })).toBe(1)
})
test('three parts and two, one lethal, two tacticals, one perk a place, and a wildcard for each step beyond', () => {
  const full: Load = { gun: 0, kit: 0x1111, second: 0, kit2: 0x1111, perks: 0xfff, lethal: 1, lethals: 2, tac: 1, tacs: 2, wild: 0 }, w = within(full)
  expect([partsOn(w.kit), w.second, partsOn(w.kit2), w.lethals, w.tacs, many(w.perks)]).toEqual([3, L.SIDEARM, 2, 1, 2, 3]); expect(partOf(w.kit, 3)).toBe(0)
  expect(partsOn(within({ ...full, wild: GUNFIGHTER }).kit)).toBe(4); expect(within({ ...full, wild: DANGER }).lethals).toBe(2)
  for (let p = 0; p < PLACES; p++) { const o = within({ ...full, wild: GREED << p }); expect(perksIn(p).filter(i => (o.perks >> i) & 1)).toHaveLength(2); expect(many(o.perks)).toBe(4) }
  const both = within({ ...full, second: 1, wild: OVERKILL }); expect([both.second, partsOn(both.kit2)]).toEqual([1, 2]); expect(partsOn(within({ ...full, second: 1, wild: OVERKILL | SECOND_GUNFIGHTER }).kit2)).toBe(3 + +(partsFor(1, 0).includes(1)))
  // Never the same gun twice, never more than three wildcards, never nobody armed.
  expect(within({ ...full, second: 0, wild: OVERKILL }).second).toBe(L.SIDEARM); expect(seconds({ ...full, wild: OVERKILL })).not.toContain(0); expect(seconds(full)).toEqual([L.SIDEARM])
  expect(within({ ...full, wild: 127 }).wild).toBe(7); expect(within({ ...full, gun: L.NO_GUN, second: L.NO_GUN }).second).toBe(L.SIDEARM); expect(inHand(within({ ...full, gun: L.NO_GUN, second: 4 })).gun).toBe(4)
  // Without a kind there is none, and with one there is at least one.
  expect(within({ ...full, lethal: 0 }).lethals).toBe(0); expect(within({ ...full, lethals: 0, tacs: 0 })).toMatchObject({ lethals: 1, tacs: 1 })
})
test('whatever is sent becomes a class that keeps to every rule, and a sound one stays as it is', () => {
  for (const x of [null, undefined, 7, 'no', [], {}, { gun: 'x', kit: -1, perks: 1e9, lethals: NaN }]) { const l = tidyLoad(x); expect(cost(l)).toBeLessThanOrEqual(POINTS); expect(l.gun).toBe(MAINS[0]) }
  for (let i = 0; i < 1500; i++) {
    const l = tidyLoad(odd()), room = roomFor(l)
    expect(cost(l)).toBeLessThanOrEqual(POINTS); expect(tidyLoad(l)).toEqual(l); expect(within(l)).toEqual(l); expect(many(l.wild)).toBeLessThanOrEqual(MOST_WILD); expect(l.gun === L.NO_GUN && l.second === L.NO_GUN).toBe(false)
    expect(partsOn(l.kit)).toBeLessThanOrEqual(room.kit); expect(partsOn(l.kit2)).toBeLessThanOrEqual(room.kit2); expect(l.lethals).toBeLessThanOrEqual(room.lethals); expect(!!l.lethals).toBe(!!l.lethal); expect(!!l.tacs).toBe(!!l.tac)
    if (l.gun !== L.NO_GUN) expect(tidyKit(l.gun, l.kit)).toBe(l.kit); if (l.second !== L.NO_GUN) { expect(tidyKit(l.second, l.kit2)).toBe(l.kit2); expect(seconds(l)).toContain(l.second) }
  }
})
test('a class is as many pieces as it costs, each with a name, and each can go', () => {
  for (const l of some(400)) {
    const all = pieces(l); expect(all).toHaveLength(cost(l))
    for (const p of all) {
      expect(pieceName(l, p)).toBeTruthy(); const o = without(l, p); expect(tidyLoad(o)).toEqual(o)
      if ((p.kind === 'gun' && l.second === L.NO_GUN) || (p.kind === 'second' && l.gun === L.NO_GUN)) expect(o).toEqual(l); else expect(cost(o)).toBeLessThan(cost(l))
    }
  }
  expect(without({ ...NONE, second: 1, kit2: 0x110, wild: OVERKILL }, { kind: 'wild', i: 2 })).toMatchObject({ second: L.SIDEARM, kit2: 0, wild: 0 })
})
test('nothing is forbidden: whatever one asks for brings its wildcard, and what could make room for it is offered until it fits', () => {
  let deep = 0
  for (const was of [...READY.map(bare), ...some(60)]) for (const x of asks(was)) {
    const want = wish(was, x); let l = want, steps = 0
    if (!over(l)) { expect(tidyLoad(l)).toEqual(l); continue }
    // Whichever is taken: here always the first.
    while (over(l)) { const list = offers(l, was); if (!list.length) throw new Error(`Nothing to drop from ${JSON.stringify([was, x])}`); l = spare(l, was, list[0]); expect(++steps).toBeLessThan(5) }
    deep = Math.max(deep, steps); expect(tidyLoad(l)).toEqual(l); expect(cost(l)).toBeLessThanOrEqual(POINTS)
    for (const [k, v] of Object.entries(x)) if (k !== 'wild' && k !== 'lethals' && k !== 'tacs' && k !== 'kit' && k !== 'kit2') expect([was, x, l[k as keyof Load]]).toEqual([was, x, k === 'perks' ? l.perks : v])
    if (x.perks) expect(l.perks & x.perks & ~was.perks).toBe(x.perks & ~was.perks)
    if (x.wild) expect(l.wild & x.wild & ~was.wild).toBe(x.wild & ~was.wild)
  }
  expect(deep).toBeGreaterThan(1)
})
test('a press on a perk takes it, swaps it or drops it', () => {
  const l = { ...NONE, perks: 0b1 }; expect(pressed(l, 0)).toBe(0); expect(pressed(l, 2)).toBe(0b100); expect(pressed(l, 5)).toBe(0b100001)
  const two = { ...NONE, perks: 0b11, wild: GREED }; expect(pressed({ ...l, wild: GREED }, 1)).toBe(0b11); expect(pressed(two, 3)).toBe(0b1001); expect(pressed(two, 1)).toBe(0b1)
})
test('the gun from the second place and the first change places', () => {
  const was = tidyLoad({ gun: 0, kit: 0x0111, second: 1, kit2: 0x0011, wild: OVERKILL }), now = wish(was, { gun: 1, kit: 0 }); expect(now).toMatchObject({ gun: 1, kit: 0x0011, second: 0, kit2: 0x0011, wild: OVERKILL }); expect(tidyLoad(now)).toEqual(now)
  expect(wish(tidyLoad({ gun: L.NO_GUN, second: 1, wild: OVERKILL }), { gun: 1, kit: 0 })).toMatchObject({ gun: 1, second: L.NO_GUN })
})
test('a fourth part swaps with one that is on, or comes with its wildcard', () => {
  const was = tidyLoad({ gun: 0, kit: 0x0111, second: 4, perks: 0b100010001, lethal: 1, lethals: 1, tac: 1, tacs: 1 }), want = wish(was, { kit: 0x1111 }); expect(cost(was)).toBe(10); expect([cost(want), want.wild]).toEqual([12, GUNFIGHTER])
  const first = offers(want, was)[0]; expect(first.kind).toBe('part'); expect(spare(want, was, first)).toMatchObject({ wild: 0, perks: was.perks })
  // With room for both nothing has to go.
  const light = tidyLoad({ gun: 0, kit: 0x0111 }); expect(over(wish(light, { kit: 0x1111 }))).toBe(0); expect(wish(light, { kit: 0x1111 }).wild).toBe(GUNFIGHTER)
  expect(wish(light, { second: 1 }).wild).toBe(OVERKILL); expect(wish(light, { lethal: 1, lethals: 2 }).wild).toBe(DANGER); expect(wish(light, { perks: 3 }).wild).toBe(GREED)
})
test('ranked: what it leaves out goes, a rifle comes where no gun is left, and the words say just that', () => {
  const l = tidyLoad({ gun: 5, kit: 0x100, second: 4, kit2: LASER << 8, perks: L.PK_RESTOCK | L.PK_FLAK }), s = strict(l)
  expect([s.gun, s.kit2, s.perks]).toEqual([0, 0, L.PK_FLAK]); expect(banned(l)).toEqual(['Breaker', 'Laser', 'Restock']); expect(swaps(l)).toEqual(['Breaker becomes Ripsaw.', 'Laser and Restock come off.'])
  for (const x of [...READY, ...some(500)]) {
    const o = strict(x); expect(banned(o)).toEqual([]); expect(swaps(o)).toEqual([]); expect(strict(o)).toEqual(o); expect(tidyLoad(o)).toEqual(tidyLoad(o)); expect(cost(o)).toBeLessThanOrEqual(cost(x))
    expect(banned(x).length > 0).toBe(swaps(x).length > 0); if (!banned(x).length) expect(o).toEqual(within(x)); expect(o.gun === L.NO_GUN && o.second === L.NO_GUN).toBe(false)
    expect(bits(o.perks).some(bannedPerk) || [o.kit, o.kit2].some(k => partOf(k, GRIP) === LASER)).toBe(false)
  }
})
test('a code is twelve letters, brings the same class back, and notices a slip', () => {
  for (const l of [...READY.map(bare), ...some(500).map(catless)]) { const c = codeOf(l); expect(c).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){2}$/); expect(fromCode(c)).toEqual(l) }
  const l = bare(READY[0]), c = codeOf(l)
  for (const x of [c.toLowerCase(), c.replaceAll('-', ''), c.replaceAll('-', ' '), ` ${c}\n`, `try this: ${c}`, c.replaceAll('0', 'O').replaceAll('1', 'I')]) expect(fromCode(x)).toEqual(l)
  let missed = 0, tried = 0
  for (const l of some(60).map(catless)) { const c = codeOf(l); for (let i = 0; i < c.length; i++) if (c[i] !== '-') for (const x of 'ABC123') if (x !== c[i]) { tried++; if (fromCode(c.slice(0, i) + x + c.slice(i + 1))) missed++ } }
  expect(missed / tried).toBeLessThan(0.02)
  for (const x of ['', 'hello', 'ABCD-EFGH', 'ZZZZ-ZZZZ-ZZZZ', '0000-0000-0000', c + 'A']) expect(fromCode(x)).toBeNull()
  // Every part has room in it.
  for (const g of [...MAINS, L.SIDEARM]) { expect(g).toBeLessThan(15); SLOTS.forEach((_, s) => { for (const p of partsFor(g, s)) expect(p).toBeLessThan(4) }) }
})
test('the ready classes are good: ten points spent, and fit for ranked', () => {
  expect(READY).toHaveLength(5); expect(ROLES).toHaveLength(5); expect(new Set(READY.map(className)).size).toBe(5)
  for (const c of READY) { expect(cost(c)).toBe(POINTS); expect(tidyLoad(c)).toEqual(bare(c)); expect(banned(c)).toEqual([]) }
})

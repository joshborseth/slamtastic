/** The class editor without its page: every press is granted, or waits until something makes room, and everything can be undone. */
import { expect, test } from 'bun:test'
import type { App } from '../client/app.ts'
import { Editor, paint } from '../client/ui/loadout/editor.ts'
import { board, price, rack, shelf, SHELVES } from '../client/ui/loadout/slots.ts'
import { cost, MOST_WILD, POINTS, READY, tidyLoad, type Classes, type Load } from '../shared/classes.ts'
import { fromCode, codeOf } from '../shared/code.ts'
import { many } from '../shared/gear.ts'
import * as L from '../shared/layout.ts'
import { offers, over } from '../shared/pieces.ts'

const bare = ({ name: _, ...l }: { name: string } & Load): Load => l
function fresh() {
  const settings = { classes: { at: 0, list: READY.map(c => ({ ...c })) } as Classes }, app = { settings, setClasses(c: Classes) { settings.classes = c }, takeClass(at: number) { settings.classes = { ...settings.classes, at } } }
  const ed = new Editor(app as unknown as App); let told = 0; ed.changed = () => { told++ }
  return { ed, told: () => told }
}
let seed = 5; const upTo = (n: number) => Math.floor(((seed = (seed * 48271) % 2147483647) / 2147483647) * n)

test('pressing anything on any shelf, over and over, always leaves a class one could play', () => {
  const { ed } = fresh(); let waited = 0
  for (let n = 0; n < 3000; n++) {
    const things = shelf(ed.now, upTo(SHELVES.length)).flatMap(r => [...r.things, ...(r.more ? [r.more] : [])]).filter(t => t.ask), t = things[upTo(things.length)], was = JSON.stringify(ed.all), p = price(ed.now, t)
    ed.ask(t.ask!)
    if (p.over) { expect([t.key, !!ed.want]).toEqual([t.key, true]); expect(JSON.stringify(ed.all)).toBe(was) }
    // Whatever one lets go, there is room in the end, and what one came for is in.
    for (let k = 0; ed.want; k++) { expect(k).toBeLessThan(8); waited++; const list = offers(ed.want, ed.now); expect(list.length).toBeGreaterThan(0); ed.spare(list[upTo(list.length)]) }
    const l = bare(ed.now); expect(tidyLoad(l)).toEqual(l); expect(cost(l)).toBeLessThanOrEqual(POINTS); expect(many(l.wild)).toBeLessThanOrEqual(MOST_WILD); expect(over(l)).toBe(0)
    // The board shows each point once.
    expect(board(l).flatMap(g => g.slots).filter(s => s.piece).length).toBe(cost(l))
  }
  expect(waited).toBeGreaterThan(300)
})
test('what a press costs is what it says beside it', () => {
  const { ed } = fresh()
  for (let n = 0; n < 1500; n++) { const things = shelf(ed.now, upTo(SHELVES.length)).flatMap(r => r.things).filter(t => t.ask && !t.on), t = things[upTo(things.length)], before = cost(ed.now), p = price(ed.now, t); ed.ask(t.ask!); if (ed.want) ed.drop(); else expect([t.key, cost(ed.now) - before]).toEqual([t.key, p.more]) }
})
test('undo goes back through everything, to the class that was changed, and a name is one change', () => {
  const { ed, told } = fresh(), first = JSON.stringify(ed.all)
  ed.clear({ kind: 'perk', i: board(ed.now).flatMap(g => g.slots).find(s => s.piece?.kind === 'perk')!.piece!.i }); const second = JSON.stringify(ed.all)
  for (const t of ['M', 'Mi', 'Mid']) ed.name(t); expect(ed.now.name).toBe('Mid')
  ed.take(3); ed.swap(fromCode(codeOf(READY[4]))!, 'Long'); expect(bare(ed.now)).toEqual(bare(READY[4])); expect(ed.now.name).toBe('Long')
  ed.take(1); ed.undo(); expect(ed.at).toBe(3); expect(ed.now).toEqual(READY[3])
  ed.undo(); expect(ed.at).toBe(0); expect(JSON.stringify(ed.all)).toBe(second); ed.undo(); expect(JSON.stringify(ed.all)).toBe(first); expect(ed.undoable).toBe(false); ed.undo(); expect(JSON.stringify(ed.all)).toBe(first); expect(told()).toBeGreaterThan(4)
})
test('a wish that is dropped leaves no trace', () => {
  const { ed } = fresh(), was = JSON.stringify(ed.all); ed.ask({ second: L.NO_GUN, kit2: 0 }); ed.undo(); expect(JSON.stringify(ed.all)).toBe(was)
  ed.ask({ wild: 1 }); expect(ed.want).not.toBe(null); ed.drop(); expect(ed.want).toBe(null); expect(JSON.stringify(ed.all)).toBe(was); expect(ed.undoable).toBe(false)
})

test('every place on the board opens a page that has what is in it, or what could be', () => {
  for (const c of READY) for (const s of board(bare(c)).flatMap(g => g.slots).filter(s => s.thing || s.free)) { const r = rack(bare(c), s.page); expect([s.key, r.cats.flatMap(c => c.things).filter(t => t.key === s.at).length]).toEqual([s.key, 1]); expect(r.title.length).toBeGreaterThan(0) }
})
test('a page of guns has each gun once, and those without a family are not left out', () => {
  for (const page of [0, 1]) { const l = bare(READY[0]), have = rack(l, page).cats.flatMap(c => c.things.map(t => t.key)); expect([...have].sort()).toEqual(shelf(l, page)[0].things.map(t => t.key).sort()) }
})
test('a camo goes on the gun it was chosen for and on no other', () => {
  const settings = { camos: [0, 0, 0, 0] }, app = { settings, changed() {} }; paint(app as unknown as App, 2, 6); expect(settings.camos).toEqual([0, 0, 6, 0])
})

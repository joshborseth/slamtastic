/** The table of both sides, as it stands on the pause page while the match goes on. */
import { afterAll, beforeAll, expect, test } from 'bun:test'

/** As much of a page as the table asks for, and it counts what is made. */
let made = 0
class Node_ {
  children: Node_[] = []; dataset = {}; className = ''; text = ''; style = ''; width = 0; height = 0; up: Node_ | null = null
  constructor(readonly tag: string) { made++ }
  get textContent(): string { return this.children.length ? this.children.map(c => c.textContent).join(' ') : this.text } set textContent(t: string) { this.children = []; this.text = t }
  get lastElementChild() { return this.children.at(-1) }
  append(...l: (Node_ | string)[]) { for (const c of l) if (typeof c === 'string') this.text += c; else { c.up?.children.splice(c.up.children.indexOf(c), 1); c.up = this; this.children.push(c) } }
  replaceChildren(...l: Node_[]) { for (const c of this.children) c.up = null; this.children = []; this.append(...l) }
  setAttribute(k: string, v: string) { if (k === 'style') this.style = v }
  getContext() { return new Proxy({}, { get: () => () => ({ width: 1, addColorStop() {} }), set: () => true }) }
}
const { document: real, Path2D: path } = globalThis
beforeAll(() => { Object.assign(globalThis, { document: { createElement: (tag: string) => new Node_(tag), querySelector: () => null }, Path2D: class {} }) }); afterAll(() => { Object.assign(globalThis, { document: real, Path2D: path }) })

const one = (name: string, team: number, score: number, more = {}) => ({ name, team, ours: !team, me: name === 'Ada', away: false, kills: score / 100, deaths: 2, assists: 1, score, objA: 0, objB: 0, look: { patch: team } as never, ...more })
test('it shows what a new one would show, and makes anew only the lines of those who are new', async () => {
  const { Scores } = await import('../client/ui/scores.ts'), table = new Scores(), said = (t: InstanceType<typeof Scores>) => (t.root as unknown as Node_).children.map(c => [c.tag, c.className, c.textContent])
  const fresh = (rows: ReturnType<typeof one>[], tally: [number, number], mine = 0) => said(new Scores().show(rows, mine, tally, 0))
  const rows = [one('Ada', 0, 300), one('Bo', 0, 200), one('Cy', 1, 500), one('Di', 1, 100)]; table.show(rows, 0, [3, 4], 0); expect(said(table)).toEqual(fresh(rows, [3, 4])); expect(said(table).length).toBe(7)
  // A kill: only words change.
  const lines = [...(table.root as unknown as Node_).children]; made = 0; rows[0] = one('Ada', 0, 400); table.show(rows, 0, [4, 4], 0); expect(made).toBe(0); expect((table.root as unknown as Node_).children).toEqual(lines); expect(said(table)).toEqual(fresh(rows, [4, 4]))
  // Somebody passes somebody: the same lines in another order.
  const next = [one('Bo', 0, 600), rows[0], rows[2], rows[3]]; made = 0; table.show(next, 0, [4, 4], 0); expect(made).toBe(0); expect(said(table)).toEqual(fresh(next, [4, 4]))
  // Somebody leaves, somebody else comes, and sides are changed.
  const late = [one('Eve', 0, 0), next[1], next[2], one('Di', 1, 100, { away: true })]; table.show(late, 0, [4, 5], 0); expect(said(table)).toEqual(fresh(late, [4, 5])); table.show(late, 1, [4, 5], 0); expect(said(table)).toEqual(fresh(late, [4, 5], 1))
  table.show(late.filter(r => r.team), 1, [4, 5], 0); expect(said(table).some(l => l[2] === 'Nobody yet')).toBe(true)
  // Two of the same name are two.
  const twins = [one('Bo', 0, 200), one('Bo', 0, 100)]; table.show(twins, 0, [0, 0], 0); expect(said(table)).toEqual(fresh(twins, [0, 0]))
})

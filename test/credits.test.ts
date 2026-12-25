/** Whoever let us use their work is named, with title, link and licence. */
import { expect, test } from 'bun:test'
import { Glob } from 'bun'
import { address, credits, readCredits } from '../client/ui/credits.ts'

const root = new URL('..', import.meta.url).pathname, groups = credits.flatMap(p => p.groups), works = groups.flatMap(g => g.works)
const read = async (pattern: string) => (await Promise.all([...new Glob(pattern).scanSync(root)].map(f => Bun.file(root + f).text()))).join('\n')

test('every work has a title, an author, a link and a licence', () => {
  expect(works.length).toBeGreaterThan(60)
  for (const g of groups) for (const w of g.works) { expect([w.title, w.by, w.url, g.licence].every(Boolean), `${g.name}: ${w.title}`).toBe(true); if (/CC BY/.test(g.licence)) expect([g.licenceUrl.startsWith('https://creativecommons.org/licenses/by/'), !!g.changed], g.name).toEqual([true, true]) }
  // A line that looks like a work but was not read as one would vanish from the page.
  expect(groups.flatMap(g => g.lines).filter(l => l.startsWith('-') || l.includes(']('))).toEqual([])
})
test('every model the tools take from Sketchfab or Poly Haven is named', async () => {
  const code = await read('tools/**/*.{py,json}'), ids = new Set([...code.matchAll(/['":]([0-9a-f]{8})['"]/g)].map(m => m[1])), flat = (s: string) => s.toLowerCase().replace(/[ _]+/g, ' ')
  expect(ids.size).toBeGreaterThan(50)
  expect([...ids].filter(id => !works.some(w => w.url.includes(id)))).toEqual([])
  const haven = flat(groups.find(g => g.name === 'Poly Haven')!.lines.join(' '))
  expect([...new Set([...code.matchAll(/"ph:(\w+)"/g)].map(m => flat(m[1])))].filter(n => !haven.includes(n))).toEqual([])
})
test('only secure addresses and our own files can be opened, and markup stays text', () => {
  expect(['javascript:alert(1)', 'http://a.b', 'data:text/html,x', 'public/../server/main.ts', 'https://a.b/"onclick="x'].map(address)).toEqual(['', '', '', '', ''])
  expect(address('public/font/OFL.txt')).toBe('/font/OFL.txt')
  const [w] = readCredits('## A\n### B\n- [<img src=x onerror=alert(1)>](javascript:alert) by <b>me</b>')[0].groups[0].works
  expect(w).toEqual({ title: '<img src=x onerror=alert(1)>', url: '', by: '<b>me</b>' })
})

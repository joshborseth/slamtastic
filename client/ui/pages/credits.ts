/** Who made what we did not make ourselves. It is read from CREDITS.md. */
import type { App } from '../../app.ts'
import { credits as parts, type Group } from '../credits.ts'
import { h, tabs } from '../kit.ts'
import { bar, top, type Page } from './page.ts'

/** Opens beside the game, and the new page learns nothing about ours. */
const link = (url: string, key: string, ...kids: HTMLElement[]) => (url ? h('a', { class: 'row work', key, href: url, target: '_blank', rel: 'noopener noreferrer' }, ...kids) : h('div', { class: 'row work', key, tabIndex: 0 }, ...kids))
export function credits(app: App): Page {
  const at = app.tab.credits ?? 0, title = h('h3'), by = h('p'), terms = h('p'), where = h('p', { class: 'where' })
  const tell = (name: string, who: string, g?: Group, url = '') => { title.textContent = name; by.textContent = who; terms.textContent = g ? [g.licence, g.changed].filter(Boolean).join('. ') : ''; where.textContent = url.replace('https://', '') }
  const on = <T extends HTMLElement>(row: T, f: () => void) => { row.addEventListener('focus', f); return row }
  const rows = (g: Group) => [
    h('p', { class: 'group' }, g.name),
    g.licence ? on(link(g.licenceUrl, `licence:${g.name}`, h('span', {}, 'License'), h('em', {}, g.licence)), () => tell(g.licence, g.name, { ...g, licence: '' }, g.licenceUrl)) : null,
    g.changed ? h('p', { class: 'fine' }, g.changed) : null,
    ...g.works.map(w => on(link(w.url, `${g.name}:${w.title}:${w.url}`, h('span', {}, w.title), h('em', {}, w.by)), () => tell(w.title, `By ${w.by}`, g, w.url))),
    ...g.lines.map((l, i) => on(h('p', { class: 'row words', key: `${g.name}:${i}`, tabIndex: 0 }, l), () => tell(g.name, g.licence))),
  ].filter(x => x !== null)
  tell('Thank you', 'These people let everyone use their work. Open a line to see the original.')
  const build = document.querySelector<HTMLMetaElement>('meta[name="slam-build"]')?.content
  return {
    shot: 'side',
    body: [top(app, 'Credits', `The maps, camouflages, effects, music and code were made for Slamtastic. What we have from others is here.${build ? ` This is build ${build}.` : ''}`),
      h('div', { class: 'settings-page credits-page' }, tabs(parts.map(p => p.name), at, i => { app.tab.credits = i; app.fresh(); document.querySelector('.credits-page .scroll')!.scrollTop = 0 }), h('div', { class: 'scroll' }, ...parts[at].groups.flatMap(rows)), h('aside', { class: 'about' }, title, by, terms, where)),
      bar(app, [['Tabs', 'rb'], ['Scroll', 'R']])],
  }
}

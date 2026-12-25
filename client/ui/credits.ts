/** CREDITS.md, put into the page by the build and read into tabs, groups and works. Everything stays plain text: nothing of it is ever read as HTML. */
import source from '../../CREDITS.md' with { type: 'text' }

export type Work = { title: string; url: string; by: string }
export type Group = { name: string; licence: string; licenceUrl: string; changed: string; lines: string[]; works: Work[] }
export type Part = { name: string; groups: Group[] }

/** Only secure addresses and our own files may be opened. */
export const address = (url: string) => (/^https:\/\/[^\s"'<>]+$/.test(url) ? url : /^public\/[\w./-]+$/.test(url) && !url.includes('..') ? url.slice(6) : '')
const LINK = /\[([^\]]*)\]\(([^\s)]*)\)/, plain = (s: string) => s.replaceAll('`', '').trim()

export function readCredits(text: string): Part[] {
  const parts: Part[] = []
  for (const line of text.split('\n').map(l => l.trim())) {
    const part = parts.at(-1), group = part?.groups.at(-1), link = LINK.exec(line)
    if (line.startsWith('## ')) parts.push({ name: plain(line.slice(3)), groups: [] })
    else if (line.startsWith('### ')) part?.groups.push({ name: plain(line.slice(4)), licence: '', licenceUrl: '', changed: '', lines: [], works: [] })
    else if (!group || !line) continue
    else if (line.startsWith('Licence: ')) { group.licence = plain(line.slice(9).replace(LINK, '$1')).replace(/\.$/, ''); group.licenceUrl = address(link?.[2] ?? '') }
    else if (line.startsWith('Changed by us: ')) group.changed = plain(line)
    else if (line.startsWith('- ') && link) group.works.push({ title: plain(link[1]), url: address(link[2]), by: plain(line.slice(line.indexOf(link[0]) + link[0].length)).replace(/^by /, '') })
    else group.lines.push(plain(line))
  }
  return parts
}
export const credits = readCredits(source)

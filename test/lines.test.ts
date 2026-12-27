/** What the announcer says against what the subtitles show: both come from one list, and the sounds in the packs were made from it. */
import { expect, test } from 'bun:test'
import lines from '../client/sound/lines.json'

test('every take of every line has its words', async () => {
  for (const pack of ['van', 'red', 'voice', 'crew', 'aac/van', 'aac/red', 'aac/voice', 'aac/crew']) {
    const b = await Bun.file(new URL(`../public/sound/${pack}.pack`, import.meta.url)).arrayBuffer(), n = new DataView(b).getUint32(0, true), index = JSON.parse(new TextDecoder().decode(b.slice(4, 4 + n))) as Record<string, unknown[]>
    const all: Record<string, string[]> = pack.endsWith('crew') ? lines.crew : pack.endsWith('voice') ? lines.menu : lines.match, wrong = Object.entries(index).filter(([name, takes]) => name && takes.length !== all[name.slice(name.indexOf('_') + 1)]?.length).map(([name]) => name)
    expect([pack, wrong]).toEqual([pack, []])
  }
})

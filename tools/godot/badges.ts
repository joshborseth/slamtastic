/** The badges on our own sleeves: the crests of the two sides out of client/ui/emblems.ts, as SVG pictures, which Godot reads by itself.
 *    bun tools/godot/badges.ts */
import { EMBLEMS, shapes, type EmblemId } from '../../client/ui/emblems.ts'
const LINE = 5
for (const id of ['vanguard', 'redline'] as EmblemId[]) {
  // White like the name of the side, with a stroke of the colour our own side has for us (UiKit.OURS).
  const { list, line } = shapes(id, ['#f7f8f8', '#4f8dff', '#0a0a0b', '#ffffff'])
  const at = (s: { turn: number; flip: boolean }) => `transform="translate(50 50)${s.turn ? ` rotate(${s.turn})` : ''}${s.flip ? ' scale(-1 1)' : ''} translate(-50 -50)"`
  const edge = list.map(s => `<path d="${s.path}" ${at(s)} fill="${line}" stroke="${line}" stroke-width="${LINE * 2}" stroke-linejoin="round" fill-rule="evenodd"/>`), fill = list.map(s => `<path d="${s.path}" ${at(s)} fill="${s.fill}" stroke="${s.fill}" stroke-width="0.5" fill-rule="evenodd"/>`)
  await Bun.write(`${import.meta.dir}/../../godot/actors/hands/badge_${id}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="${-LINE} ${-LINE} ${100 + LINE * 2} ${100 + LINE * 2}">\n${[...edge, ...fill].join('\n')}\n</svg>\n`)
}
console.log(Object.keys(EMBLEMS).length, 'emblems there, two written')

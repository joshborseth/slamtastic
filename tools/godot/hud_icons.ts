/** Writes the signs of the HUD as white .svg files into godot/ui/hud/icons: the same paths the browser game draws (client/hud/icons.ts, client/ui/icons.ts, the shapes of client/hud/sheet.ts).
 *  Run from the root of the repository:  bun tools/godot/hud_icons.ts
 *  Godot's SVG reader knows no CSS variables and no `currentColor`, so both are written out. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { ICONS, type Icon } from '../../client/hud/icons.ts'

const OUT = 'godot/ui/hud/icons'
const WANTED: Icon[] = ['zone', 'fight', 'defend', 'attack', 'bomb', 'skull', 'life', 'bearer', 'home', 'frag', 'stun', 'cross', 'two', 'three', 'four', 'ace', 'head', 'clutch', 'safe', 'pad', 'mouse']
/** From client/hud/sheet.ts, drawn there with a rim of 1.5 around 24. */
const SHAPES = { disc: 'M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24z', shield: 'M12 0l11 3.4v10.1L12 24 1 13.5V3.4z', diamond: 'M12-1.5L25.500 12 12 25.500-1.500 12z', down: 'M3 6h18l-9 12z', dart: 'M12 0L22 24 12 18.500 2 24z' }
const XML = 'xmlns="http://www.w3.org/2000/svg"', white = (s: string) => s.replaceAll('currentColor', '#fff')

mkdirSync(OUT, { recursive: true })
for (const n of WANTED) {
  let s: string = ICONS[n]
  // What is cut out of the head is a mask here: one colour has no hole to paint.
  if (n === 'head') s = `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="#fff"/><path d="M12 5.500v8M8 9.500h8" stroke="#000" stroke-width="1.8"/></mask><g fill="#fff" mask="url(#m)">${/<path[^>]*>/.exec(s)![0]}</g>`
  const svg = s.startsWith('<svg') ? s.replace('<svg ', `<svg ${XML} `).replace(/ aria-hidden="true"/, '') : `<svg ${XML} width="24" height="24" viewBox="0 0 24 24">${s}</svg>`
  writeFileSync(`${OUT}/${n}.svg`, `${white(svg)}\n`)
}
for (const [n, d] of Object.entries(SHAPES)) writeFileSync(`${OUT}/${n}.svg`, `<svg ${XML} width="27" height="27" viewBox="-1.5 -1.5 27 27"><path fill="#fff" d="${d}"/></svg>\n`)
console.log(`${WANTED.length + Object.keys(SHAPES).length} signs in ${OUT}`)

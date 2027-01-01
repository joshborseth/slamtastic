/** Brings into Godot what the menus need of the browser game: pictures, the name, the crests, the signs of the modes, the letters and the credits.
 *    bun tools/godot/menu_files.ts
 *  Nothing it writes is edited by hand. `godot/tests/menus/test_credits.gd` fails when CREDITS.md has changed since. */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { WORDMARK } from '../../client/ui/brand.ts'
import { shapes } from '../../client/ui/emblems.ts'

const top = join(import.meta.dir, '../..'), pics = join(top, 'godot/ui/menu/pics'), fonts = join(top, 'godot/ui/theme/fonts')
mkdirSync(pics, { recursive: true }); mkdirSync(fonts, { recursive: true })

for (const [from, to] of [['ui/map/foundry.webp', 'foundry'], ['ui/front.webp', 'front'], ...[0, 1, 4, 5].map(n => [`ui/mode/${n}.webp`, `mode-${n}`])]) copyFileSync(join(top, 'public', from), join(pics, `${to}.webp`))
copyFileSync(join(top, 'design/mockups/img/soldier.webp'), join(pics, 'soldier.webp'))
for (const f of ['bc-800', 'digits-600', 'digits-800', 'mono-500', 'slam-600', 'slam-800', 'text-500', 'text-600', 'text-700']) copyFileSync(join(top, `public/font/${f}.woff2`), join(fonts, `${f}.woff2`))
copyFileSync(join(top, 'public/font/OFL.txt'), join(fonts, 'OFL.txt'))

const svg = (box: string, w: number, h: number, inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${w}" height="${h}">${inner}</svg>\n`
writeFileSync(join(pics, 'wordmark.svg'), svg('-86 -1366 8800 1376', 880, 138, `<path fill="#fff" d="${WORDMARK}"/>`))

// White, so that the screen can paint them in the colour of a side. The darker shapes stay darker.
for (const team of ['vanguard', 'redline'] as const) {
  const { list } = shapes(team, ['#ffffff', '#c9ccd0', '#101012', '#ffffff'])
  writeFileSync(join(pics, `${team}.svg`), svg('-2 -2 104 104', 128, 128, list.map(s => `<path transform="translate(50 50) rotate(${s.turn}) scale(${s.flip ? -1 : 1} 1) translate(-50 -50)" d="${s.path}" fill="${s.fill}" stroke="${s.fill}" stroke-width=".5" fill-rule="evenodd"/>`).join('')))
}
const marks = readFileSync(join(top, 'client/ui/marks.ts'), 'utf8')
// `MARKS` is not exported. It is built from constants alone, so its text can be run as it stands.
const { at, disc, ring } = await import('../../client/ui/emblems.ts')
const list = new Function('at', 'disc', 'ring', `${marks.slice(marks.indexOf('const lines'), marks.indexOf('export function'))}; return MARKS`)(at, disc, ring) as string[]
for (const n of [0, 1, 4, 5]) writeFileSync(join(pics, `mark-${n}.svg`), svg('0 -4 100 108', 92, 100, `<path fill="#fff" fill-rule="evenodd" d="${list[n]}"/>`))

// As JSON, for Godot packs that into a build by itself, and a .md or .txt only when the export is told to.
writeFileSync(join(top, 'godot/app/credits.json'), `${JSON.stringify({ made_by: 'tools/godot/menu_files.ts', credits: readFileSync(join(top, 'CREDITS.md'), 'utf8'), font_licence: readFileSync(join(top, 'public/font/OFL.txt'), 'utf8') }, null, 1)}\n`)
console.log('written', pics)

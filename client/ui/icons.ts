/** One small picture for everything a class can hold besides guns, in the colour of the text around it: the same in the menus, on the HUD and in the list of those who went down. */

/** `solid` is filled, `cut` is taken out of it again, and `line` is drawn over it. Each on a sheet of 32 by 32. */
type Icon = { solid?: string; cut?: string; line?: string }
const p = (d: string) => `<path d="${d}"/>`, o = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}"/>`, box = (x: number, y: number, w: number, h: number, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`
const wide = (n: number, what: string) => `<g stroke-width="${n}">${what}</g>`, fill = (what: string) => `<g fill="currentColor" stroke="none">${what}</g>`
/** Wildcards are cards, with what they are about cut out and a plus in the corner. */
const card = (what: string): Icon => ({ solid: box(5, 2.5, 22, 27, 2.5), cut: wide(2.2, p('M20 6.2v5.6M17.2 9h5.6')) + what }), hole = (what: string) => `<g fill="#000" stroke="none">${what}</g>`
const RIFLE = 'M8 17.5h9.5v-1.6h3.4v1.6H25v2h-5.2v1.4h-3.4l-1 4h-2.6l.8-4h-1.8L10 24.6H7.4z', PISTOL = 'M9 15h13.5v4.2h-6.3L14.7 26H10l1.8-6.8H9z'
const number = (n: number) => card(hole(`<text x="13.6" y="25.4" font-size="17" text-anchor="middle" style="font-family:var(--head);font-weight:800">${n}</text>`))

const PERK: Icon[] = [
  { solid: p('M8 3h3.5c.3 5.5 8.7 5.5 9 0H24c.3 5 1.7 7.5 4.5 9v16.5h-25V12C6.3 10.5 7.7 8 8 3z'), cut: wide(1.7, p('M16 9.5v7M3 16.7h26M3 21.3h7M22 21.3h7') + box(11.2, 20.2, 9.6, 9.5, 1)) },
  { solid: p('M16 2.500c-7 0-10.5 4.6-10.5 10.7 0 5.6 2 9.3 5.3 11.700h10.400c3.3-2.4 5.3-6.1 5.3-11.700C26.5 7.1 23 2.5 16 2.500z') + o(16, 24, 5.8), cut: hole(p('M8 12.300c1.4-2.3 4.6-2.6 6.6-.7l-.5 4c-1.7 1.9-5.2 1.3-6-1zM24 12.300c-1.4-2.3-4.6-2.6-6.6-.7l.5 4c1.7 1.9 5.2 1.3 6-1z')) + wide(1.6, o(16, 24, 3.7)) },
  { solid: p('M11.5 3h9v8.500H29v9h-8.500V29h-9v-8.500H3v-9h8.500z'), cut: wide(2.2, p('M3 16.500h7.500l2.8-5.3 4.4 9.8 2.8-4.500H29')) },
  { solid: p('M16 2.5 27.5 6.600v8.900C27.5 22.3 22.7 27.4 16 29.8 9.3 27.4 4.5 22.3 4.5 15.500V6.600z'), cut: wide(2.6, p('M9.5 11.5 16 15.800l6.5-4.300M9.5 18 16 22.300l6.5-4.3')) },
  { solid: p('M14.5 4h9.700l.9 9.500c.3 5-.7 9.6-3 14.500l-9.3-2.900c1.9-4 2.5-7.3 2.3-11.300z'), cut: wide(1.7, p('M15 9.300h11M15.4 14.500h11M14.4 19.600l11 1.7')), line: wide(2.4, p('M3 9h7.500M5 15.500h6M3.5 22h5.5')) },
  { line: fill(o(20.3, 5.2, 3)) + wide(3.3, p('M17.3 10.7 14 18.300l5.2 3.3-1.4 7M14 18.300l-4 4.2-5.7-.6M17.5 11l-6.3.8L8.7 16')) + wide(2.6, p('M18 13.600h11.500M24 13.600v3.4')) },
  { solid: o(16, 17.8, 4.9) + box(13.7, 9.8, 4.6, 3.2, 0.6), line: wide(2.7, p('M27 11.700A12 12 0 1 0 28 17')) + fill(p('M29.5 4.700v9.200h-9.200z')) },
  { line: wide(2.5, o(16, 16, 8.8) + p('M16 2.500v8M16 21.500v8M2.5 16h8M21.5 16h8')) + fill(o(16, 16, 2)) },
  { solid: p('M9 3.500h9.500V14l6.7 3.700c2 1.1 2.8 3 2.8 5.300v5H9z'), cut: wide(1.7, p('M9 24.300h19')) + wide(6.5, p('M3 28.5 27.5 4')), line: wide(2.8, p('M3.5 28 27 4.5')) },
  { line: wide(4.6, p('M4.5 5.5 14 16l-9.5 10.500M16.5 5.5 26 16l-9.5 10.5')) },
  { solid: p('M28.5 3C15.5 3.5 7.5 10 7.3 21.200l3.7 3.600C22.5 24.3 28.8 16.5 28.5 3z'), cut: wide(1.9, p('M9 23 23.5 8.500M14.5 17.500V11M14.5 17.500H21M19 13V8')), line: wide(2.6, p('M3.5 28.5 9.3 22.7')) },
  { line: wide(2.9, p('M13 13.200a6.7 6.7 0 1 1 11.8 4.300c-2.2 2.6-3.4 3.2-3.6 6.2-.2 3.6-4.6 5.3-7.2 2.800M17 14a2.9 2.9 0 1 1 4.6 2.400c-1.6 1-2.6 1.7-2.7 3.3')) + wide(2.5, p('M8.8 9.500a11 11 0 0 0 0 9.500M4.3 6.800a17 17 0 0 0 0 15')) },
]
const LETHAL: Icon[] = [
  {}, { solid: p('M16 11.500c5.4 0 8.3 3.7 8.3 8.7 0 5.2-3.4 9.3-8.3 9.300s-8.3-4.1-8.3-9.300c0-5 2.9-8.7 8.3-8.700z') + box(12.7, 6, 6.6, 4.5, 0.8), cut: wide(1.6, p('M7 17.500h18M7 23h18M13 12v18M19 12v18')), line: wide(2.3, p('M17 5h5.500l3.8 7.5')) + wide(2, o(8.5, 6.5, 3)) },
  { solid: p('M9.4 9.500h11.800l5.8 9.900-5.8 9.900H9.4l-5.8-9.900z'), cut: wide(1.9, o(15.3, 19.4, 5.4) + p('M4 19.400h5M21.600 19.400h5')), line: fill(o(15.3, 19.4, 2.1)) + wide(2.3, p('M19.5 9 22 4.300')) + fill(o(22.6, 3.4, 2.1)) + wide(1.9, p('M26 6.500a6 6 0 0 0 .6-5.500M29.300 8.300a9.500 9.500 0 0 0 1-8')) },
]
const TAC: Icon[] = [
  {}, { solid: box(11, 9.5, 10, 20, 1.8) + box(13, 4.5, 6, 4, 0.7), cut: hole(o(14, 15, 1.5) + o(18, 15, 1.5) + o(14, 20, 1.5) + o(18, 20, 1.5)) + wide(1.7, p('M11 25.500h10')), line: wide(2.4, p('M7.5 12.5 3.5 10M7 19H2.500M7.5 25.500l-4 2.500M24.5 12.500l4-2.500M25 19h4.500M24.5 25.500l4 2.5')) },
  { solid: `<g transform="rotate(-52 9 25)">${box(5.5, 20.5, 9.5, 8, 1.3)}${box(16, 22.3, 2.5, 4.4, 0.6)}</g>` + o(17.5, 15.5, 3.6) + o(12.5, 9.5, 4.6) + o(20.5, 8, 5.5) + o(25.3, 13.8, 4.2) + box(13, 8, 11, 8), cut: wide(1.7, p('M14.5 11.5c1.7 1.8 4.3 1.3 5-.8M20 14.5c1.6 1 3.7.6 4.5-1')) + `<g transform="rotate(-52 9 25)">${wide(1.6, p('M8.5 20v9'))}</g>` },
  { solid: `<g transform="rotate(45 16 16)">${box(12, 8, 8, 14.5, 1)}</g>`, cut: `<g transform="rotate(45 16 16)">${wide(1.5, p('M12 12h4M12 15h4M12 18h4'))}</g>`, line: `<g transform="rotate(45 16 16)">${wide(2.4, p('M16 8V1.500M11.5 1.500h9'))}${wide(1.9, p('M16 22.500v8.5'))}</g>` },
]
const WILD: Icon[] = [
  card(hole(p(RIFLE))), card(hole(p(PISTOL))), card(hole(`<g transform="translate(3.6 1.2) scale(.77)">${p(RIFLE)}</g><g transform="translate(3.6 8.6) scale(.77)">${p(RIFLE)}</g>`)),
  card(hole(p('M15.5 11.500l1.7 4 4-1.7-1.7 4 4 1.7-4 1.7 1.7 4-4-1.7-1.7 4-1.7-4-4 1.7 1.7-4-4-1.7 4-1.7-1.7-4 4 1.700z'))), number(1), number(2), number(3),
]
/** The places on a gun: sight, muzzle, grip, magazine. */
const PART: Icon[] = [
  { line: wide(2.6, o(16, 13.5, 9)) + fill(o(16, 13.5, 2.4) + p('M9 23.5h14l2.5 5.5h-19z')) },
  { solid: p('M3 11.5h15v9H3z') + p('M19.5 9.5H25v13h-5.5z'), cut: wide(1.8, p('M6.5 14.500h8M6.5 17.500h8')), line: wide(2.3, p('M27.5 16h3M27 11.500l2.2-1.600M27 20.500l2.2 1.6')) },
  { solid: p('M3 6h26v5.500H3z') + p('M12 13h8l-1.2 16h-5.600z'), cut: wide(1.7, p('M8 6v3M13.3 6v3M18.7 6v3M24 6v3M11 17.500h10M11 21.500h10M11 25.500h10')) },
  { solid: p('M10 3.500h11l1 9.500c.4 5.5-.8 10.5-3.2 16L8.5 25.500c2-4.5 2.6-8 2.3-12.500z'), cut: wide(1.7, p('M10 9h13M11 14.500h12M10 20l12 2')) },
]
const GUN: Icon[] = [{ solid: p('M1.5 12.500h18.500V10h2v2.500H30.500v3.500H23l-.8 2.500h-3.500L17 26h-4l1.5-7.500h-3.700L7.5 22.500H1.500z') }, { solid: p('M4 8.500h24v7.500H17.500L15.3 27H7.800l2.2-11H4z'), cut: wide(1.7, p('M17 12.300h11')) }]
const ALL = { perk: PERK, lethal: LETHAL, tac: TAC, wild: WILD, part: PART, gun: GUN }
let made = 0
/** As text, for whoever puts pages together that way. */
export function iconArt(kind: keyof typeof ALL, i: number) {
  const { solid = '', cut = '', line = '' } = ALL[kind][i] ?? {}, id = `cut${made++}`
  return `<svg viewBox="0 0 32 32" aria-hidden="true"><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="32"><rect width="32" height="32" fill="#fff"/><g fill="none" stroke="#000">${cut}</g></mask><g fill="currentColor" mask="url(#${id})">${solid}</g><g fill="none" stroke="currentColor">${line}</g></svg>`
}
const drawn = new Map<string, HTMLElement>()
/** Its drawing is read once and copied from then on: a page of classes has nearly two hundred of them. What is cut out of it goes by a name of its own in every copy, for a browser takes the first of that name, and where that one is hidden it cuts nothing. */
export function icon(kind: keyof typeof ALL, i: number, cls = '') {
  const key = `${kind}${i}`; let e = drawn.get(key); if (!e) { drawn.set(key, (e = document.createElement('i'))); e.innerHTML = iconArt(kind, i) }
  e = e.cloneNode(true) as HTMLElement; e.className = `icon ${cls}`; const cut = e.querySelector('mask')
  if (cut) { cut.id = `cut${made++}`; cut.nextElementSibling!.setAttribute('mask', `url(#${cut.id})`) }
  return e
}

/** Pictures of keys, mouse buttons and controller buttons, always for the device in hand. */
import { keyName, padBinds, type PadButton } from '../input.ts'
import { settings, type Action } from '../settings.ts'

export type PadKind = 'xbox' | 'play' | 'switch'
export const padKind = (id: string): PadKind => /054c|dualsense|dualshock|playstation|sony|^wireless controller/i.test(id) ? 'play' : /057e|nintendo|pro controller|joy-con/i.test(id) ? 'switch' : 'xbox'
let kind: PadKind = 'xbox'
/** Tells every glyph drawn from now on which controller is in hand. True when that changed. */
export function setPad(id: string) { const k = padKind(id), new_ = k !== kind; kind = k; return new_ }

export const padNow = () => kind
const WORDS: Record<PadKind, Partial<Record<PadButton, string>>> = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', l3: 'L', r3: 'R' },
  play: { lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', l3: 'L3', r3: 'R3' },
  switch: { a: 'B', b: 'A', x: 'Y', y: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', l3: 'L', r3: 'R' },
}
const HUE: Record<PadKind, Partial<Record<PadButton, string>>> = {
  xbox: { a: '#8fe066', b: '#ff6a5c', x: '#5bbcff', y: '#ffd43a' }, play: { a: '#8fb8ff', b: '#ff7d86', x: '#ff9fdc', y: '#7fe3c0' }, switch: {},
}
const text = (t: string, x: number, y: number, size: number, fill: string) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" style="font-family:var(--head);font-weight:800">${t}</text>`
const svg = (w: number, body: string) => `<svg viewBox="0 0 ${w} 32" style="width:${w / 32}em" aria-hidden="true">${body}</svg>`
const INK = 'var(--ink)', GROUND = '#1b222a'

/** One controller button as SVG, one em high. */
export function padArt(b: PadButton, k = kind): string {
  const hue = HUE[k][b] ?? INK, word = WORDS[k][b] ?? '', round = `<circle cx="16" cy="16" r="15" fill="${GROUND}"/><circle cx="16" cy="16" r="14" fill="none" stroke="${hue}" stroke-width="2"/>`
  if (k === 'play' && 'abxy'.includes(b)) {
    const line = `fill="none" stroke="${hue}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"`
    return svg(32, round + { a: `<path d="M10.6 10.6 21.4 21.4M21.4 10.6 10.6 21.4" ${line}/>`, b: `<circle cx="16" cy="16" r="6.4" ${line}/>`, x: `<path d="M10.4 10.4h11.2v11.2H10.4z" ${line}/>`, y: `<path d="M16 8.8 23 20.8H9z" ${line}/>` }[b as 'a' | 'b' | 'x' | 'y'])
  }
  if ('abxy'.includes(b)) return svg(32, round + text(word, 16, 23.2, 20, hue))
  if (b === 'lb' || b === 'rb') return svg(44, `<path d="${b === 'lb' ? 'M12 5h30v22H3V14z' : 'M32 5H2v22h39V14z'}" fill="${GROUND}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>` + text(word, 23, 22.6, 17, INK))
  if (b === 'lt' || b === 'rt') return svg(40, `<path d="M7 29V13C7 6 12 3 20 3s13 3 13 10v16z" fill="${GROUND}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>` + text(word, 20, 23.6, 17, INK))
  if (b === 'l3' || b === 'r3') return svg(32, `<circle cx="16" cy="16" r="15" fill="${GROUND}"/><circle cx="16" cy="16" r="14" fill="none" stroke="${INK}" stroke-width="2"/><circle cx="16" cy="16" r="9.6" fill="${INK}"/>` + text(word, 16, 21.4, word.length > 1 ? 12 : 15, GROUND))
  if (b === 'back' || b === 'start') return svg(32, `<rect x="2" y="7" width="28" height="18" rx="9" fill="${GROUND}" stroke="${INK}" stroke-width="2"/>${b === 'start' ? `<path d="M10 12h12M10 16h12M10 20h12" stroke="${INK}" stroke-width="2"/>` : `<path d="M10 12h8v6h-8zM14 21h8v-6" fill="none" stroke="${INK}" stroke-width="2"/>`}`)
  const arm = { up: 'M12 2h8v10l-4 4-4-4z', down: 'M12 30h8V20l-4-4-4 4z', left: 'M2 12v8h10l4-4-4-4z', right: 'M30 12v8H20l-4-4 4-4z' }
  return svg(32, (Object.keys(arm) as (keyof typeof arm)[]).map(d => `<path d="${arm[d]}" fill="${d === b ? INK : GROUND}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`).join(''))
}
/** Both sticks or the whole pad, for hints such as "turn" and "choose". */
export const stickArt = (which: 'L' | 'R') => svg(32, `<circle cx="16" cy="16" r="15" fill="${GROUND}"/><circle cx="16" cy="16" r="14" fill="none" stroke="${INK}" stroke-width="1.6" stroke-dasharray="6 5"/><circle cx="16" cy="16" r="9" fill="${INK}"/>` + text(which, 16, 21.4, 15, GROUND))
const mouseArt = (part: 0 | 1 | 2 | 3) => svg(24, `<rect x="2" y="2" width="20" height="28" rx="10" fill="${GROUND}" stroke="${INK}" stroke-width="2"/>${part === 1 ? `<rect x="10" y="6" width="4" height="8" rx="2" fill="${INK}"/>` : part === 3 ? `<path d="M9 9 12 5 15 9M9 13 12 17 15 13" fill="none" stroke="${INK}" stroke-width="2"/>` : `<path d="${part === 0 ? 'M12 2v12H2v-2C2 6 6 2 12 2z' : 'M12 2v12h10v-2c0-6-4-10-10-10z'}" fill="${INK}"/><path d="M2 14h20M12 2v12" stroke="${INK}" stroke-width="1.6"/>`}`)

const span = (cls: string, html: string, said: string) => { const e = document.createElement('span'); e.className = `glyph ${cls}`; e.innerHTML = html; e.role = 'img'; e.ariaLabel = said; return e }
/** The mouse with the button or wheel that `code` means, or null for a key. */
export function mouseSvg(code: string) { const m = /^Mouse(\d)$/.exec(code); return m && +m[1] < 3 ? mouseArt(+m[1] as 0 | 1 | 2) : code.startsWith('Wheel') ? mouseArt(3) : null }
/** What stands on a key. */
export function keyWord(code: string) {
  const name = keyName(code)
  return ({ Escape: 'Esc', 'Left Shift': 'Shift', 'Left Ctrl': 'Ctrl', 'Left Alt': 'Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' } as Record<string, string>)[name] ?? ({ ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' } as Record<string, string>)[code] ?? name
}
export function keyGlyph(code: string) {
  const name = keyName(code), art = mouseSvg(code); if (art) return span('mouse', art, name)
  const e = span('key', '', name), k = document.createElement('kbd'); k.textContent = keyWord(code); e.append(k); return e
}
export const padGlyph = (b: PadButton) => span(`pad ${b}`, padArt(b), WORDS[kind][b] ?? b)
export const stickGlyph = (which: 'L' | 'R') => span('pad stick', stickArt(which), `${which === 'L' ? 'Left' : 'Right'} stick`)
/** The button or key that does `a` right now. */
export function glyph(a: Action, pad: boolean) {
  if (!pad) return keyGlyph(settings.keys[a])
  const b = padBinds(), found = (Object.keys(b) as PadButton[]).find(k => b[k] === a)
  // Plant and defuse also sit on the reload button, which is the one people know.
  return padGlyph(a === 'use' && settings.layout < 2 ? 'x' : found ?? 'a')
}

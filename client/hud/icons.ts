/** Every small sign of the match: what stands over a place, what stands in the feed, and the medals. Drawn on 24 by 24, in one colour. */
import { iconArt } from '../ui/icons.ts'

const bullet = (x: number, y = 4.5, h = 15, w = 4) => `M${x - w / 2} ${y + h}V${y + 4.2}C${x - w / 2} ${y + 2} ${x - w / 4} ${y + 0.6} ${x} ${y}c${w / 4} .6 ${w / 2} 2 ${w / 2} 4.2v${h - 4.2}z`
const line = (d: string, w = 2) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="square" stroke-linejoin="miter"/>`
const fill = (d: string) => `<path d="${d}" fill="currentColor" fill-rule="evenodd"/>`
const SKULL = 'M12 2.5c5 0 8.4 3.3 8.4 7.8 0 2.6-1 4.5-2.7 5.8l-.4 3.1h-2.1v2.3h-2v-2.3h-2.4v2.3h-2v-2.3H6.7l-.4-3.1C4.6 14.8 3.6 12.9 3.6 10.3 3.6 5.8 7 2.5 12 2.5zM8.6 8.7a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zm6.8 0a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM12 13l-1.3 2.5h2.6z'
const FLAME = 'M12.5 2c.6 3.4 5.9 5.7 5.9 11.3A6.4 6.4 0 0 1 12 20.5a6.4 6.4 0 0 1-6.4-6.7c0-2.9 1.7-4.6 2.6-6.7.9 1 1.3 1.9 1.4 3 1.9-1.9 3.1-4.6 2.9-8.1zM12.2 12c-.2 1.9-2.5 2.7-2.5 4.9a2.4 2.4 0 0 0 4.8.1c0-2-1.7-2.9-2.3-5z'
const SHIELD = 'M12 2.5l8 2.6v6.2c0 4.9-3.3 8.6-8 10.2-4.7-1.6-8-5.3-8-10.2V5.1z'

const held = (kind: 'lethal' | 'tac', i: number) => iconArt(kind, i).replace('<svg ', '<svg width="24" height="24" ')

export const ICONS = {
  // Places and things.
  zone: fill('M12 1.8L22.2 12 12 22.2 1.8 12zM12 5.6L5.6 12l6.4 6.4 6.4-6.4zM12 8.8l3.2 3.2-3.2 3.2L8.8 12z'),
  ping: fill('M12 2a7.2 7.2 0 1 0 0 14.4 7.2 7.2 0 0 0 0-14.4zm0 2.8a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8zm0 2.3a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2zM8.2 17.6h7.6L12 22.8z'),
  fight: fill('M10.3 3h3.4l-.6 11.2h-2.2zM10.3 16.6h3.4V20h-3.4z'),
  defend: fill(`${SHIELD}M12 5.7L7 7.3v4.1c0 3.2 1.9 5.6 5 6.9z`),
  attack: `<circle cx="12" cy="12" r="6.3" fill="none" stroke="currentColor" stroke-width="2.2"/>${line('M12 1.5v6M12 16.5v6M1.5 12h6M16.5 12h6', 2.2)}<circle cx="12" cy="12" r="1.5" fill="currentColor"/>`,
  core: fill('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 2.3c1.3 0 2.5.4 3.5 1L12 9.6 8.5 6.3c1-.6 2.2-1 3.5-1zM5.3 12c0-1.3.4-2.5 1-3.5L9.6 12l-3.3 3.5c-.6-1-1-2.2-1-3.5zm6.7 6.7c-1.3 0-2.5-.4-3.5-1l3.5-3.3 3.5 3.3c-1 .6-2.2 1-3.5 1zm5.7-3.2L14.4 12l3.3-3.5c.6 1 1 2.2 1 3.5s-.4 2.5-1 3.5z'),
  goal: `${line('M4 20.500V4.500h16v16', 2.4)}${fill('M12 7.5l5 5.5h-3.300v5.500h-3.400V13H7z')}`,
  bomb: fill('M4 8h3V5.5h2V8h1V4h2v4h1V5.5h2V8h5v12H4zm2.5 2.6v4.4h7v-4.4zm9.4 0v2h1.9v-2zm0 3.7v2h1.9v-2zM6.5 16.7v1.3h7v-1.3z'),
  skull: fill(SKULL),
  life: fill('M12 2.500a4.700 4.700 0 1 1 0 9.400 4.700 4.700 0 0 1 0-9.400zM2.800 21.500c0-5 3.900-8 9.200-8s9.200 3 9.200 8z'),
  bearer: fill('M12 2.500a4.700 4.700 0 1 1 0 9.400 4.700 4.700 0 0 1 0-9.400zM2.800 21.500c0-5 3.900-8 9.200-8s9.200 3 9.200 8zM12 14.700l-3 3 3 3 3-3z'),
  home: fill('M12 2.5L22.500 12.500h-3.200V21.500H4.700v-9H1.500zM12 9.500l-4 4h2.500v4h3v-4H16z'),
  pad: fill('M7 5.500h10c3 0 4.500 3.500 5.300 8.300.7 4-.2 5.700-2 5.700-2 0-3-3.300-5-3.300H8.700c-2 0-3 3.300-5 3.300-1.800 0-2.700-1.700-2-5.700C2.500 9 4 5.500 7 5.500zM7 8.500v1.700H5.300v1.600H7v1.700h1.600v-1.700h1.700v-1.600H8.600V8.500zM16.300 8.600a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400zm2.200 2.500a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400z'),
  mouse: fill('M12 2.500c4 0 6.500 2.700 6.500 6.500v6c0 4-2.500 6.500-6.500 6.500S5.500 19 5.500 15V9c0-3.800 2.500-6.500 6.500-6.500zM11 5.500v5h2v-5z'),
  // What is thrown looks the same as where a class is made.
  frag: held('lethal', 1), semtex: held('lethal', 2), stun: held('tac', 1), smoke: held('tac', 2), stim: held('tac', 3),
  // What one hears: feet and shots.
  steps: fill('M8 1.500c2.300 0 3.700 2.200 3.500 5.200-.2 2.600-1.200 4.800-1.700 6.300H6C5.300 11.500 4.400 9.300 4.400 6.700c0-3 1.400-5.200 3.600-5.200zM6.200 14.500h3.500l-.3 2c-.2 1.200-.9 1.900-1.800 1.900-.8 0-1.300-.7-1.400-1.900zM16.500 5.500c2.200 0 3.400 2.200 3.200 5-.2 2.400-1 4.500-1.500 6h-3.700c-.6-1.500-1.500-3.600-1.500-6 0-2.800 1.300-5 3.500-5zM14.700 18h3.400l-.2 1.900c-.1 1.200-.8 2.100-1.600 2.100-.9 0-1.500-.8-1.600-2z'),
  shot: fill('M12 1l2.200 6.200 5.900-3-3 5.900L23 12l-5.900 1.900 3 5.900-5.900-3L12 23l-2.200-6.200-5.900 3 3-5.900L1 12l5.900-1.900-3-5.900 5.900 3z'),
  // Feed.
  far: `<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.7"/>${line('M12 2v7M12 15v7M2 12h7M15 12h7', 1.7)}`, flame: fill(FLAME), cross: fill('M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'),
  // Medals.
  two: fill(bullet(8.3) + bullet(15.7)), three: fill(bullet(5.6) + bullet(12, 3) + bullet(18.4)), four: fill(bullet(4.2) + bullet(9.4, 3) + bullet(14.6, 3) + bullet(19.8)),
  ace: fill('M12 1.5l10 20.500h-5.200l-1.700-3.900H8.900L7.200 22H2zM12 10l-1.700 4.300h3.400z'),
  head: `<g fill="currentColor"><path d="M12 2.500a7 7 0 0 1 7 7c0 2-.6 3.500-1.800 4.900V18H15v3.500H9V18H6.800v-3.600A7.300 7.300 0 0 1 5 9.500a7 7 0 0 1 7-7z"/></g><path d="M12 5.500v8M8 9.500h8" stroke="var(--hole)" stroke-width="1.800"/>`,
  through: fill('M10 2h4v7h-4zM10 15h4v7h-4zM1.500 10.700h12.300V7.800L22.500 12l-8.700 4.200v-2.900H1.500z'),
  trade: fill('M7 3.5v3h9.500a4 4 0 0 1 4 4v2h-2.800v-1.200a2 2 0 0 0-2-2H7v3L2.500 8zM17 20.500v-3H7.500a4 4 0 0 1-4-4v-2h2.800v1.200a2 2 0 0 0 2 2H17v-3l4.500 4.300z'),
  break: fill('M12 1.800L22.200 12l-4.300 4.300-3-3.400 1.700-1L12 5.600 5.600 12l3.300 3.300 2.900-.9-1.300 6.200L1.800 12zM13.200 14.500l3.200 3.600-4.400 4.100.3-4.100z'),
  hold: fill('M12 1.8L22.2 12 12 22.2 1.8 12zM12 6.5l-4.500 1.700v3.500c0 2.700 1.800 4.700 4.500 5.700 2.700-1 4.500-3 4.500-5.700V8.200z'),
  safe: fill(`${SHIELD}M7.2 11.7l1.7-1.6 2.3 2.3 4.2-4.5 1.7 1.6-5.9 6.2z`), plant: fill('M4 8h3V5.5h2V8h1V4h2v4h1V5.5h2V8h5v12H4zm2.5 2.6v4.4h7v-4.4zm9.4 0v2h1.9v-2zm0 3.7v2h1.9v-2zM6.5 16.7v1.3h7v-1.3z'),
  clutch: fill('M12 1.800l2.900 6.700 7.300.7-5.500 4.800 1.700 7.100L12 17.300l-6.400 3.800 1.700-7.100L1.800 9.200l7.300-.7zM11 8.600L9 9.800v1.900l1.500-.7v5h2.200V8.600z'),
  first: fill('M12 2c3.500 4.700 6.300 8.300 6.300 12A6.300 6.300 0 0 1 12 20.500 6.300 6.300 0 0 1 5.700 14C5.700 10.300 8.500 6.700 12 2zM8.300 13.500a4 4 0 0 0 3.900 4.500v-1.700a2.300 2.300 0 0 1-2.200-2.800z'),
  stop: fill('M7.500 1.800h9l5.700 5.700v9l-5.700 5.700h-9l-5.700-5.700v-9zM6 10.300v3.400h12v-3.400z'), flag: fill('M4.500 2h2.300v20H4.500zM8.200 3.400c3.600-1.7 6.600 1.900 11.300-.1l-2.400 5 2.400 4.900c-4.7 2-7.700-1.600-11.300.1z'),
} as const
export type Icon = keyof typeof ICONS
export const icon = (n: Icon, cls = '') => `<svg viewBox="0 0 24 24" class="icon ${cls}" aria-hidden="true">${ICONS[n]}</svg>`
/** As something to put in the page. */
export function sign(n: Icon, cls = '') { const t = document.createElement('template'); t.innerHTML = icon(n, cls); return t.content.firstElementChild as SVGElement }

/** Medals: what they are called, their sign, how rare they are (1 to 3) and what they are worth saying. */
export const MEDALS = {
  double: ['Double kill', 'two', 1], triple: ['Triple kill', 'three', 2], quad: ['Quad kill', 'four', 3], ace: ['Ace', 'ace', 3], first: ['First blood', 'first', 2], trade: ['Trade', 'trade', 1], clutch: ['Clutch', 'clutch', 3],
  break: ['Hill break', 'break', 2], hold: ['Hill held', 'hold', 1], cap: ['Zone captured', 'zone', 2], plant: ['Planted', 'plant', 1], safe: ['Defused', 'safe', 2], goal: ['Goal', 'goal', 2], stop: ['Carrier stopped', 'stop', 1], stuck: ['Stuck', 'semtex', 2], winner: ['Final kill', 'flag', 3],
} as const satisfies Record<string, readonly [string, Icon, 1 | 2 | 3]>
export type Medal = keyof typeof MEDALS
const PAINT = { 1: ['#e9edf0', '#0f141a'], 2: ['#ffe11a', '#141205'], 3: ['#ffe11a', '#ffe11a'] } as const
/** A medal to look at: a flat field, its rim and its sign. The rarest are gold all over. */
export const medalArt = (m: Medal) => badge(MEDALS[m][1], MEDALS[m][2])
export function badge(i: Icon, tier: 1 | 2 | 3) {
  const [rim, field] = PAINT[tier], ink = tier === 3 ? '#141205' : rim, edge = 'M32 2l26 15v30L32 62 6 47V17z'
  return `<svg viewBox="0 0 64 64" class="medal t${tier}" aria-hidden="true"><path d="${edge}" fill="${rim}"/><path d="${edge}" fill="${field}" transform="translate(32 32) scale(.87) translate(-32 -32)"/><g transform="translate(15.5 15.5) scale(1.375)" style="color:${ink};--hole:${field}">${ICONS[i]}</g></svg>`
}

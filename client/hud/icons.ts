/** Every small sign of the match: what stands over a place, what stands in the feed, and the medals. Drawn on 24 by 24, in one colour. */
const bullet = (x: number, y = 4.5, h = 15, w = 4) => `M${x - w / 2} ${y + h}V${y + 4.2}C${x - w / 2} ${y + 2} ${x - w / 4} ${y + 0.6} ${x} ${y}c${w / 4} .6 ${w / 2} 2 ${w / 2} 4.2v${h - 4.2}z`
const line = (d: string, w = 2) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="square" stroke-linejoin="miter"/>`
const fill = (d: string) => `<path d="${d}" fill="currentColor" fill-rule="evenodd"/>`
const SKULL = 'M12 2.5c5 0 8.4 3.3 8.4 7.8 0 2.6-1 4.5-2.7 5.8l-.4 3.1h-2.1v2.3h-2v-2.3h-2.4v2.3h-2v-2.3H6.7l-.4-3.1C4.6 14.8 3.6 12.9 3.6 10.3 3.6 5.8 7 2.5 12 2.5zM8.6 8.7a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zm6.8 0a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM12 13l-1.3 2.5h2.6z'
const FLAME = 'M12.5 2c.6 3.4 5.9 5.7 5.9 11.3A6.4 6.4 0 0 1 12 20.5a6.4 6.4 0 0 1-6.4-6.7c0-2.9 1.7-4.6 2.6-6.7.9 1 1.3 1.9 1.4 3 1.9-1.9 3.1-4.6 2.9-8.1zM12.2 12c-.2 1.9-2.5 2.7-2.5 4.9a2.4 2.4 0 0 0 4.8.1c0-2-1.7-2.9-2.3-5z'
const SHIELD = 'M12 2.5l8 2.6v6.2c0 4.9-3.3 8.6-8 10.2-4.7-1.6-8-5.3-8-10.2V5.1z'
const HEART = 'M12 20.5C5 15.3 2.8 12 2.8 8.6A4.9 4.9 0 0 1 12 6.2a4.9 4.9 0 0 1 9.2 2.4c0 3.4-2.2 6.7-9.2 11.9z'

export const ICONS = {
  // Places and things.
  zone: fill('M12 1.8L22.2 12 12 22.2 1.8 12zM12 5.6L5.6 12l6.4 6.4 6.4-6.4zM12 8.8l3.2 3.2-3.2 3.2L8.8 12z'),
  ping: fill('M12 2a7.2 7.2 0 1 0 0 14.4 7.2 7.2 0 0 0 0-14.4zm0 2.8a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8zm0 2.3a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2zM8.2 17.6h7.6L12 22.8z'),
  fight: fill('M10.3 3h3.4l-.6 11.2h-2.2zM10.3 16.6h3.4V20h-3.4z'),
  defend: fill(`${SHIELD}M12 5.7L7 7.3v4.1c0 3.2 1.9 5.6 5 6.9z`),
  attack: `<circle cx="12" cy="12" r="6.3" fill="none" stroke="currentColor" stroke-width="2.2"/>${line('M12 1.5v6M12 16.5v6M1.5 12h6M16.5 12h6', 2.2)}<circle cx="12" cy="12" r="1.5" fill="currentColor"/>`,
  core: fill('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 2.3c1.3 0 2.5.4 3.5 1L12 9.6 8.5 6.3c1-.6 2.2-1 3.5-1zM5.3 12c0-1.3.4-2.5 1-3.5L9.6 12l-3.3 3.5c-.6-1-1-2.2-1-3.5zm6.7 6.7c-1.3 0-2.5-.4-3.5-1l3.5-3.3 3.5 3.3c-1 .6-2.2 1-3.5 1zm5.7-3.2L14.4 12l3.3-3.5c.6 1 1 2.2 1 3.5s-.4 2.5-1 3.5z'),
  ring: `<ellipse cx="12" cy="15.5" rx="9" ry="4.6" fill="none" stroke="currentColor" stroke-width="2.3"/>${fill('M10.6 2h2.8v6.2h2.9L12 13.4 7.7 8.2h2.9z')}`,
  bomb: fill('M4 8h3V5.5h2V8h1V4h2v4h1V5.5h2V8h5v12H4zm2.5 2.6v4.4h7v-4.4zm9.4 0v2h1.9v-2zm0 3.7v2h1.9v-2zM6.5 16.7v1.3h7v-1.3z'),
  skull: fill(SKULL), jet: fill('M12 2c2 2.3 3 4.9 3 7.8V13h-6V9.8C9 6.9 10 4.3 12 2zM7.7 8.5V15L4 17.5v-4.8zM16.3 8.5V15l3.7 2.5v-4.8zM10 14.6h4L12 22.5z'),
  rope: `${line('M2 4.5L22 11', 2)}${fill('M8.3 6.2l6.4 2.1-.6 2-2-.6-.6 3.5h-.4a4.3 4.3 0 1 0 4.1 5.6h-2.3a2.1 2.1 0 1 1-1.8-3.4h1.5l1.2-5.6z')}`,
  // Feed.
  far: `<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.7"/>${line('M12 2v7M12 15v7M2 12h7M15 12h7', 1.7)}`, flame: fill(FLAME), cross: fill('M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'),
  // Medals.
  two: fill(bullet(8.3) + bullet(15.7)), three: fill(bullet(5.6) + bullet(12, 3) + bullet(18.4)), four: fill(bullet(4.2) + bullet(9.4, 3) + bullet(14.6, 3) + bullet(19.8)),
  run: fill(FLAME), run10: `<g transform="translate(-2.6 2.8) scale(.82)">${fill(FLAME)}</g><g transform="translate(7.4 2.8) scale(.82)">${fill(FLAME)}</g>`, run15: fill('M2.5 6.5l5 4L12 4l4.5 6.5 5-4-2 11h-15zM4.7 19h14.6v2H4.7z'),
  head: fill(`${SKULL}`) + '<circle cx="12" cy="6.3" r="1.5" fill="var(--hole)"/>', one: fill(`${bullet(12, 2.5, 19, 6)}M4 9.5h3v2H4zM4 13h3v2H4zM17 9.5h3v2h-3zM17 13h3v2h-3z`),
  slide: fill('M3 19.5h18v2H3zM6.5 5.2a2 2 0 1 1 4 0 2 2 0 0 1-4 0zM5.5 8.5h4.3l3 4.2h4.4l3.3 3.5-1.5 1.5-2.7-2.7h-5l-2.1-2.1-.9 4.6H4z'),
  wall: fill('M16.5 2h3v20h-3zM10 3.5a2 2 0 1 1 4 0 2 2 0 0 1-4 0zM7.5 7.5L12 6.7l2.5 3.5-1.7 1.2-1.5-2-1 3.2 3.2 2.5-1.2 5.2-2.1-.5.9-3.6-3.5-2.4-2 3.7-3.7.8-.5-2.1 2.6-.6 2-3.7z'),
  blade: fill('M20.5 3c-6 1-10.3 4.3-13 9.3l3.2 3.2c5-2.7 8.3-7 9.8-12.5zM6.4 13.3l4.3 4.3-1.5 1.5-1.5-1.5-3 3-1.7-1.7 3-3-1.1-1.1z'),
  boom: fill('M9.5 3h6v2h-1.8v1.5a7.2 7.2 0 1 1-3.4 0V5H9.5zM16 5.5l2.5-1.3 2 3.5-1.7 1zM12 9.6l-1 2.8-2.9.3 2.2 1.9-.7 2.9 2.4-1.6 2.4 1.6-.7-2.9 2.2-1.9-2.9-.3z'),
  dunk: `<ellipse cx="12" cy="17" rx="9" ry="3.8" fill="none" stroke="currentColor" stroke-width="2.2"/>${fill('M12 2.5a5.2 5.2 0 1 0 0 10.4 5.2 5.2 0 0 0 0-10.4zm0 2l1.9 3.2L12 10.9 10.1 7.7z')}`,
  toss: `<ellipse cx="16.5" cy="18.5" rx="6" ry="2.6" fill="none" stroke="currentColor" stroke-width="2"/>${line('M7 9.5c5-6 10-3 9.5 6', 1.6)}<circle cx="5.5" cy="11" r="3.6" fill="currentColor"/>`,
  safe: fill(`${SHIELD}M7.2 11.7l1.7-1.6 2.3 2.3 4.2-4.5 1.7 1.6-5.9 6.2z`), plant: fill('M4 8h3V5.5h2V8h1V4h2v4h1V5.5h2V8h5v12H4zm2.5 2.6v4.4h7v-4.4zm9.4 0v2h1.9v-2zm0 3.7v2h1.9v-2zM6.5 16.7v1.3h7v-1.3z'),
  clutch: fill('M12 1.8l2.9 6.7 7.3.7-5.5 4.8 1.7 7.1L12 17.3l-6.4 3.8 1.7-7.1L1.8 9.2l7.3-.7zM11 8.6L9 9.8v1.9l1.5-.7v5h2.2V8.6z'), payback: fill('M7 3.5v3h9.5a4 4 0 0 1 4 4v2h-2.8v-1.2a2 2 0 0 0-2-2H7v3L2.5 8zM17 20.5v-3H7.5a4 4 0 0 1-4-4v-2h2.8v1.2a2 2 0 0 0 2 2H17v-3l4.5 4.3z'),
  first: fill('M12 2c3.5 4.7 6.3 8.3 6.3 12A6.3 6.3 0 0 1 12 20.5 6.3 6.3 0 0 1 5.7 14C5.7 10.3 8.5 6.7 12 2zM8.3 13.5a4 4 0 0 0 3.9 4.5v-1.7a2.3 2.3 0 0 1-2.2-2.8z'),
  stop: `${fill('M4 9l3.8 2.7L12 6l4.2 5.7L20 9l-1.5 9h-13z')}${line('M3 21L21 3', 2.6)}`, save: fill(`${SHIELD}M10.7 7v3.5H7.2v2.6h3.5v3.5h2.6v-3.5h3.5v-2.6h-3.5V7z`),
  air: `${line('M2.5 21.5L9.5 14.5', 1.8)}${fill('M15 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 2.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z')}${line('M15 1v2M15 15v2M8 9h2M20 9h2', 1.6)}`,
  naked: `<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="8.6 4" transform="rotate(26 12 12)"/>${line('M12 8v8M8 12h8', 2)}`,
  last: `${fill(bullet(18.4, 4))}${line('M4 19.5V9.5l1.6-3.3L7.2 9.5v10zM10.3 19.5V9.5l1.6-3.3 1.6 3.3v10z', 1.3)}`, close: fill(`${HEART}M12.7 7.5L9.5 12.3h2.7l-1.3 4 4.2-5.5h-2.7z`),
  zoneguard: fill('M12 1.8L22.2 12 12 22.2 1.8 12zM12 6.5l-4.5 1.7v3.5c0 2.7 1.8 4.7 4.5 5.7 2.7-1 4.5-3 4.5-5.7V8.2z'), flag: fill('M4.5 2h2.3v20H4.5zM8.2 3.4c3.6-1.7 6.6 1.9 11.3-.1l-2.4 5 2.4 4.9c-4.7 2-7.7-1.6-11.3.1z'), assist: fill('M8 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM16 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM2.5 19c0-4 2.3-7 5.5-7 1.6 0 3 .8 4 2 1-1.2 2.4-2 4-2 3.2 0 5.5 3 5.5 7z'),
} as const
export type Icon = keyof typeof ICONS
export const icon = (n: Icon, cls = '') => `<svg viewBox="0 0 24 24" class="icon ${cls}" aria-hidden="true">${ICONS[n]}</svg>`
/** As something to put in the page. */
export function sign(n: Icon, cls = '') { const t = document.createElement('template'); t.innerHTML = icon(n, cls); return t.content.firstElementChild as SVGElement }

/** Medals: what they are called, their sign, how rare they are (1 to 3) and what they are worth saying. */
export const MEDALS = {
  double: ['Double kill', 'two', 1], triple: ['Triple kill', 'three', 2], quad: ['Quad kill', 'four', 3], streak5: ['Five in a row', 'run', 1], streak10: ['Ten in a row', 'run10', 2], streak15: ['Fifteen in a row', 'run15', 3],
  head: ['Headshot', 'head', 1], far: ['Long shot', 'far', 1], one: ['One shot', 'one', 1], first: ['First blood', 'first', 2], payback: ['Payback', 'payback', 1], stop: ['Streak ended', 'stop', 1], blade: ['Blade', 'blade', 1], boom: ['Grenade', 'boom', 1],
  jet: ['Jet kill', 'jet', 1], rope: ['Rope kill', 'rope', 2], slide: ['Slide kill', 'slide', 1], wall: ['Wall kill', 'wall', 2], skeet: ['Out of the air', 'air', 1], naked: ['No scope', 'naked', 2], last: ['Last round', 'last', 1], close: ['Close call', 'close', 1],
  save: ['Lifesaver', 'save', 1], guard: ['Zone guard', 'zoneguard', 1], dunk: ['Dunk', 'dunk', 2], toss: ['Long throw', 'toss', 2], plant: ['Planted', 'plant', 1], safe: ['Defused', 'safe', 2], clutch: ['Clutch', 'clutch', 3], assist: ['Assist', 'assist', 1], winner: ['Winning kill', 'flag', 3],
} as const satisfies Record<string, readonly [string, Icon, 1 | 2 | 3]>
export type Medal = keyof typeof MEDALS
const METAL = { 1: ['#f2f5f7', '#93a1ab', '#2c353c', '#dfe7ec'], 2: ['#ffe88a', '#d3921b', '#3a2807', '#ffe9a0'], 3: ['#ffb09a', '#d92e17', '#3a0a05', '#ffe3da'] } as const
let made = 0
/** A medal to look at: metal rim, dark field, bright sign. */
export const medalArt = (m: Medal) => badge(MEDALS[m][1], MEDALS[m][2])
export function badge(i: Icon, tier: 1 | 2 | 3) {
  const [hi, lo, field, ink] = METAL[tier], id = `m${made++}`
  const rim = tier === 1 ? 'M32 3l25 10v19c0 15-10 24-25 29C17 56 7 47 7 32V13z' : tier === 2 ? 'M32 2l26 15v30L32 62 6 47V17z' : 'M32 1l7.5 7.6L50 6.5l3.3 10.2L63 21l-4 11 4 11-9.7 4.3L50 57.5l-10.5-2.1L32 63l-7.5-7.6L14 57.5l-3.3-10.2L1 43l4-11-4-11 9.7-4.3L14 6.5l10.5 2.1z'
  return `<svg viewBox="0 0 64 64" class="medal t${tier}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".5" stop-color="${lo}"/><stop offset=".62" stop-color="${hi}"/><stop offset="1" stop-color="${lo}"/></linearGradient><radialGradient id="${id}f" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="${lo}" stop-opacity=".75"/><stop offset="1" stop-color="${field}"/></radialGradient></defs>
    <path d="${rim}" fill="#0a0d10"/><path d="${rim}" fill="url(#${id})" transform="translate(32 32) scale(.955) translate(-32 -32)"/><path d="${rim}" fill="${field}" transform="translate(32 32) scale(.81) translate(-32 -32)"/><path d="${rim}" fill="url(#${id}f)" transform="translate(32 32) scale(.78) translate(-32 -32)"/>
    <g transform="translate(15.5 ${tier === 1 ? 13.5 : 15.5}) scale(1.375)" style="color:${ink};--hole:${field}">${ICONS[i]}</g></svg>`
}

/** A controller drawn as lines, with what every button does, alive while you press them. */
import { bend, hands, padBinds, type PadButton } from '../input.ts'
import { ACTIONS, settings } from '../settings.ts'
import { padKind } from './glyphs.ts'

const ORDER: PadButton[] = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right']
const HALF = 'M320 108H246C232 108 226 94 200 94C158 94 134 118 120 168C104 226 88 292 90 332C92 366 126 380 150 354C174 328 190 304 222 298H320Z'
const NAME: Partial<Record<PadButton, string>> = { a: 'A', b: 'B', x: 'X', y: 'Y' }
const SHAPE: Partial<Record<PadButton, string>> = { a: 'M-6-6 6 6M6-6-6 6', b: 'M-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0', x: 'M-6-6H6V6H-6Z', y: 'M0-7 7 5H-7Z' }

/** `update` takes the controller as the browser gives it. */
export function padView() {
  const box = document.createElement('div'); box.className = 'padview'
  let was = ''
  const draw = (id: string) => {
    const play = padKind(id) === 'play', flip = padKind(id) === 'switch', b = padBinds(), stick: [number, number] = play ? [256, 238] : [198, 170], cross: [number, number] = play ? [198, 170] : [256, 238]
    const pos: Record<string, [number, number]> = { y: [442, 142], b: [470, 170], a: [442, 198], x: [414, 170], l3: stick, r3: [384, 238], lb: [196, 82], rb: [444, 82], lt: [196, 50], rt: [444, 50], back: [286, 150], start: [354, 150], up: [cross[0], cross[1] - 17], down: [cross[0], cross[1] + 17], left: [cross[0] - 17, cross[1]], right: [cross[0] + 17, cross[1]] }
    const crossBinds = (['up', 'left', 'right', 'down'] as const).filter(k => b[k]), crossY = play ? [146, 194] : [228, 276]
    const does = (k: PadButton) => (b[k] ? ACTIONS[b[k]!].split(',')[0] : '')
    const face = (k: PadButton) => `<g data-b="${k}" transform="translate(${pos[k]})"><circle r="13.4"/>${play ? `<path class="ink" d="${SHAPE[k]}"/>` : `<text y="5.6">${flip ? { a: 'B', b: 'A', x: 'Y', y: 'X' }[k as 'a'] : NAME[k]}</text>`}</g>`
    const label = (side: -1 | 1, y: number, k: PadButton, text = does(k), more = '') => text ? `<path class="lead" d="M${side < 0 ? 78 : 562} ${y}H${side < 0 ? 96 : 544}L${pos[k][0] + (side < 0 ? -1 : 1) * (k[0] === 'l' && k[1] !== '3' || k[0] === 'r' && k[1] !== '3' ? 40 : k[1] === '3' ? 30 : 15)} ${pos[k][1]}"/><text class="say" text-anchor="${side < 0 ? 'end' : 'start'}" x="${side < 0 ? 72 : 568}" y="${y + 4}">${text}</text>${more ? `<text class="say dim" text-anchor="${side < 0 ? 'end' : 'start'}" x="${side < 0 ? 72 : 568}" y="${y + 19}">${more}</text>` : ''}` : ''
    box.innerHTML = `<svg viewBox="-60 26 760 362" aria-hidden="true"><path class="shell" d="${HALF}"/><path class="shell" d="${HALF}" transform="translate(640) scale(-1 1)"/><path class="shell seam" d="M314 109h12v188h-12z"/>
      <path data-b="lb" d="M150 90C156 78 178 72 206 74L238 80V94H150Z"/><path data-b="rb" d="M490 90C484 78 462 72 434 74L402 80V94H490Z"/><path data-b="lt" d="M160 66C160 44 176 34 196 34S228 46 228 66L206 64Z"/><path data-b="rt" d="M480 66C480 44 464 34 444 34S412 46 412 66L434 64Z"/>
      <g transform="translate(${cross})"><circle class="well" r="33"/><path data-b="up" d="M-9-26H9V-9H-9Z"/><path data-b="down" d="M-9 26H9V9H-9Z"/><path data-b="left" d="M-26-9V9H-9V-9Z"/><path data-b="right" d="M26-9V9H9V-9Z"/></g>
      <g transform="translate(${stick})"><circle class="well" r="33"/><circle class="zone" r="${26 * (settings.southpaw ? settings.dead : settings.deadMove) + 4}"/><g data-s="l"><circle data-b="l3" r="19"/></g></g><g transform="translate(384 238)"><circle class="well" r="33"/><circle class="zone" r="${26 * (settings.southpaw ? settings.deadMove : settings.dead) + 4}"/><g data-s="r"><circle data-b="r3" r="19"/></g></g>
      ${(['y', 'b', 'a', 'x'] as const).map(face).join('')}<rect data-b="back" x="273" y="143" width="26" height="14" rx="7"/><rect data-b="start" x="341" y="143" width="26" height="14" rx="7"/>
      ${label(-1, 50, 'lt')}${label(-1, 92, 'lb')}${label(-1, play ? 262 : 158, 'l3', settings.southpaw ? 'Look' : 'Move', does('l3'))}${crossBinds.map((k, i) => label(-1, crossY[i] ?? crossY[1], k)).join('')}
      ${label(1, 50, 'rt')}${label(1, 92, 'rb')}${label(1, 134, 'y')}${label(1, 166, 'b')}${label(1, 198, 'a')}${label(1, 262, 'r3', settings.southpaw ? 'Move' : 'Look', does('r3'))}
      <path class="lead" d="M414 186V318H544"/><text class="say" x="568" y="322">${does('x')}</text><path class="lead" d="M286 158V318H96H78"/><text class="say" text-anchor="end" x="72" y="322">${does('back')}</text></svg>`
  }
  const update = (g: Gamepad | null) => {
    const key = `${g?.id ?? ''}${settings.layout}${settings.padPing}${settings.flip}${settings.southpaw}${settings.dead}/${settings.deadMove}`
    if (key !== was) { was = key; draw(g?.id ?? '') }
    ORDER.forEach((b, i) => { const v = g?.buttons[i]?.value ?? 0; for (const e of box.querySelectorAll<SVGElement>(`[data-b="${b}"]`)) e.style.setProperty('--on', `${v}`) })
    for (const [s, i] of [['l', 0], ['r', 2]] as const) box.querySelector(`[data-s="${s}"]`)?.setAttribute('transform', `translate(${(g?.axes[i] ?? 0) * 14} ${(g?.axes[i + 1] ?? 0) * 14})`)
  }
  update(null)
  return { root: box, update }
}
/** How far the view turns for how far the stick goes, with a dot where the stick is. */
export function curveView() {
  const c = document.createElement('canvas'); c.width = 640; c.height = 300; c.className = 'curve'
  const turn = (l: number) => (l < settings.dead ? 0 : bend(Math.min(1, (l - settings.dead) / (settings.edge - settings.dead))))
  return { root: c, update(g: Gamepad | null) {
    const q = c.getContext('2d')!, x = (k: number) => 14 + k * 612, y = (k: number) => 286 - k * 262, [, , sx, sy] = hands(g?.axes ?? []), l = Math.min(1, Math.hypot(sx, sy))
    q.clearRect(0, 0, 640, 300); q.fillStyle = 'rgba(12,17,23,.84)'; q.fillRect(0, 0, 640, 300); q.fillStyle = 'rgba(255,74,51,.22)'; q.fillRect(x(0), 0, 612 * settings.dead, 300)
    q.strokeStyle = 'rgba(244,241,234,.12)'; q.lineWidth = 2; for (let i = 1; i < 4; i++) { q.beginPath(); q.moveTo(x(i / 4), 0); q.lineTo(x(i / 4), 300); q.moveTo(0, y(i / 4)); q.lineTo(640, y(i / 4)); q.stroke() }
    q.strokeStyle = '#ffe11a'; q.lineWidth = 5; q.lineJoin = 'round'; q.beginPath(); for (let i = 0; i <= 120; i++) q.lineTo(x(i / 120), y(turn(i / 120))); q.stroke()
    q.fillStyle = '#f4f1ea'; q.beginPath(); q.arc(x(l), y(turn(l)), 11, 0, 7); q.fill()
  } }
}

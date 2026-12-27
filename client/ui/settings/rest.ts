/** Settings of the picture, the sound, what stands over the picture, and of whatever makes the game easier to see and bear. */
import type { App } from '../../app.ts'
import type { Quality } from '../../gfx/view.ts'
import { CAPS, defaults, ENEMIES, FRIENDS, save, settings as s, type Plain } from '../../settings.ts'
import { h, later } from '../kit.ts'
import { flag, keyLayout, num, handOnly, pct, pick, some, type Group } from './rows.ts'
import { sight } from './sight.ts'
import { THEME_NAMES } from '../../sound/score.ts'

const off = (v: number) => (v ? pct(v) : 'Off'), QUALITIES: Quality[] = ['competitive', 'balanced', 'cinematic']
export const video = (app: App): Group[] => {
  const safari = /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent), again = () => { if (app.at === 'settings') app.fresh() }
  return [
    { group: 'Graphics', rows: [
      { name: 'Chosen automatically', help: 'Quality, picture size and frame pacing are picked for your graphics card and screen on the first start, checked in the menu, and adjusted once after your first match. What you choose yourself is never changed.', also: 'automatic', now: () => app.tune.note, build: () => h('p', { class: 'row words' }, app.tune.note) },
      some('Quality', ['Competitive', 'Balanced', 'Cinematic'], () => QUALITIES.indexOf(s.quality), i => { s.quality = QUALITIES[i]; s.pickedQuality = true; save(); later('quality', () => { app.tune.apply(); again() }) }, `Competitive has the highest frame rate, Cinematic the best picture.${safari ? ' Safari shows 60 a second unless 120 Hz rendering is enabled.' : ''}`, { also: 'graphics performance' }),
      some('Frame rate limit', CAPS.map(n => (n ? `${n}` : 'Off')), () => Math.max(0, CAPS.indexOf(s.cap as 0)), i => { s.cap = CAPS[i]; s.pickedCap = true; save(); again() }, 'Off runs as fast as your screen and has the least input delay. If the frame rate is uneven, try half the rate of your screen.', { also: 'fps cap', changed: () => s.cap !== defaults.cap, reset: () => { s.cap = defaults.cap; s.pickedCap = true; save() } }),
      flag('smooth', 'Dynamic resolution', 'Lowers the resolution of the world for a moment instead of dropping frames. Text stays sharp.', { also: 'pixels slow' }),
    ] },
    { group: 'Camera', rows: [
      num('fov', 'Field of view', 65, 120, 1, 'More shows you more to the sides and makes far things smaller. ADS field of view is affected by it.', v => `${v}°`, { also: 'fov' }),
      num('bright', 'Brightness', 0.7, 1.5, 0.05, 'Raise it until you can just make out the corner of the room behind this page.', pct, { also: 'gamma' }),
      num('smear', 'Motion blur', 0, 1, 0.1, 'Blurs the world on fast turns, never your gun. Always off in Competitive.', off),
      flag('killcam', 'Killcam', 'Shows how you died, through the eyes of the enemy. Any key skips it.'),
    ] },
    { group: 'Screen', rows: [
      flag('full', 'Full screen when playing', (navigator as Navigator & { keyboard?: { lock?: unknown } }).keyboard?.lock ? 'Only in full screen can the game use keys such as Escape and Ctrl. Outside of it the browser keeps them.' : 'Fills the whole screen. Escape leaves full screen in this browser.'),
    ] },
  ]
}
export const audio = (app: App): Group[] => {
  /** Lets one hear what has just been set. */
  const hear = (name: string, f: () => void) => () => later(`hear ${name}`, f, 160)
  const around = () => [[-3, 0], [0, -3], [3, 0], [0, 3], [-3, 0]].forEach(([x, z], i) => setTimeout(() => { const c = app.view.camera; app.sound.step('stone', { foe: true, at: c.localToWorld(c.position.clone().set(x, -1.2, z)) }) }, i * 330))
  return [
    { group: 'Volume', rows: [
      num('volume', 'Master volume', 0, 1, 0.05, 'All sound of the game.', off, { also: 'everything', after: hear('all', () => app.sound.shot(s.gun)) }),
      num('effects', 'Effects', 0, 1, 0.05, 'Guns, footsteps, grenades: everything that happens in the world.', off, { also: 'guns steps sfx volume', after: hear('effects', () => app.sound.shot(s.gun)) }),
      num('marks', 'Hitmarkers and alerts', 0, 1, 0.05, 'The sounds only you hear: your hits, points, the clock.', off, { also: 'signals volume', after: hear('marks', () => app.sound.play('hit')) }),
      num('ambient', 'Ambience', 0, 1, 0.05, 'Wind, water, machines.', off, { also: 'surroundings volume' }),
      num('voice', 'Announcer', 0, 1, 0.05, 'Calls the hill, the bomb, the score.', off, { also: 'voice volume', after: hear('voice', () => app.sound.say('found', 4)) }),
      num('music', 'Music', 0, 1, 0.05, 'Menus, the last thirty seconds and the end of a round.', off),
      pick('menuMusic', 'Menu music', THEME_NAMES, 'Late Watch: slow and hazy, for late nights.\nAnthem: strings, horns and drums.', { also: 'theme song soundtrack', after: () => { if (!app.game) app.sound.music('theme') } }),
    ] },
    { group: 'Mix', rows: [flag('competitive', 'Competitive mix', 'Enemy footsteps are louder. Wind, machines and your own team are quieter.', { also: 'footsteps enhancer ranked ambience', after: around })] },
    { group: 'Output', rows: [flag('headphones', '3D sound for headphones', 'With headphones you hear whether footsteps are in front, behind, above or below you. Turn it off for speakers.', { also: 'spatial', after: around })] },
  ]
}
const COLOURS = { test: 'colours' as const }, SIZE = 'How large the minimap, the score and your ammunition are.'
export const screen = (app: App): Group[] => [
  { group: 'HUD', rows: [
    num('hudSize', 'HUD size', 0.8, 1.3, 0.05, SIZE, pct, { also: 'display scale text', ...COLOURS }),
    num('hudFade', 'HUD opacity', 0.3, 1, 0.05, 'How clearly the HUD stands out from the world.', pct, { also: 'transparency strength', ...COLOURS }),
    num('hudEdge', 'HUD bounds', 0, 0.06, 0.01, 'Moves the HUD from the edges towards the middle, so your eyes have less far to go.', v => (v ? pct(v) : 'Default'), { also: 'safe area margin ultrawide edges' }),
    flag('mapTurns', 'Minimap rotation', 'On: the minimap turns with you, and up is always ahead.\nOff: north stays up, and your arrow turns.', { also: 'rotate radar' }),
  ] },
  { group: 'Colors', rows: [
    pick('friend', 'Your team', FRIENDS.map(([n]) => n), 'The names, marks and points of your team.', { also: 'colour color friendly', ...COLOURS }),
    pick('enemy', 'Enemies', ENEMIES.map(([n]) => n), 'The names, marks and outlines of the enemy team.', { also: 'colour color', ...COLOURS }),
  ] },
  sight(app),
  { group: 'On-screen stats', rows: [
    flag('fps', 'Frame rate (FPS)', 'Frames per second.', { also: 'counter' }), flag('ping', 'Ping', 'How long a message takes to the server and back. Lower is better.', { also: 'latency' }),
    flag('delay', 'Input delay', 'The time from your click to the picture that shows the shot.', { also: 'latency lag' }),
  ] },
]
/** Colours that eyes with a weakness tell apart. */
const EYES = [['Off', 0, 0], ['Red-green', 0, 2], ['Blue-yellow', 1, 0]] as const
const CALM: readonly Plain[] = ['bob', 'shake', 'smear']
export const access = (): Group[] => [
  { group: 'Vision', rows: [
    some('Color blind mode', [...EYES.map(([n]) => n), 'Custom'], () => { const i = EYES.findIndex(([, f, e]) => f === s.friend && e === s.enemy); return i < 0 ? EYES.length : i }, i => { const x = EYES[i]; if (x) { s.friend = x[1]; s.enemy = x[2]; save() } }, 'Picks colors for your team and the enemies that you can tell apart.\nOff: blue and red, which most color blind players tell apart as well.\nRed-green: for protan and deutan vision.\nBlue-yellow: for tritan vision.\nCustom: the colors you chose under Interface.', { also: 'color colour vision deutan protan tritan', ...COLOURS, changed: () => s.friend !== 0 || s.enemy !== 0, reset: () => { s.friend = s.enemy = 0; save() } }),
    num('textSize', 'Menu text size', 1, 1.3, 0.05, 'How large the words of the menus are. Long pages scroll.', pct, { also: 'font larger scale' }),
    num('hudSize', 'HUD size', 0.8, 1.3, 0.05, SIZE, pct, { also: 'display scale text', ...COLOURS }),
    flag('dimFlashes', 'Reduce flashing light', 'Dims muzzle flashes, lightning and the white of a stun. For eyes that bright or flickering light bothers.', { also: 'photosensitive epilepsy flicker strobe' }),
  ] },
  { group: 'Hearing', rows: [
    flag('subtitles', 'Subtitles', 'Shows what the announcer says, low in the middle of the screen. What your team calls always stands under the minimap.', { also: 'captions deaf text' }),
    flag('cues', 'Show sounds', 'Marks around the crosshair show where enemy footsteps, shots and reloads come from. They show only what you could hear, never more.', { also: 'visual sound cues footsteps deaf visualize' }),
    flag('mono', 'Mono sound', 'Both ears hear everything. For hearing with one ear, or playing with one earphone.', { also: 'one ear deaf' }),
  ] },
  { group: 'Camera movement', rows: [
    some('Reduce camera movement', ['Off', 'On'], () => +CALM.every(k => s[k] === 0), i => { for (const k of CALM) (s as Record<string, unknown>)[k] = i ? 0 : defaults[k]; save() }, 'Turns off everything below at once. For when a moving view makes you feel sick.', { also: 'motion sickness calm' }),
    num('bob', 'Camera bob', 0, 1, 0.1, 'How much steps, landings and shots move the view.', off, { also: 'head' }), num('shake', 'Camera shake', 0, 1, 0.1, 'How much explosions shake the view.', off), num('smear', 'Motion blur', 0, 1, 0.1, 'Blurs the world on fast turns, never your gun.', off),
  ] },
  { group: 'One hand, or no mouse', rows: [keyLayout, handOnly] },
  { group: 'Hold or toggle', rows: [
    pick('sprint', 'Sprint, keyboard', ['Hold', 'Toggle', 'Automatic'], 'Automatic: you sprint whenever you go forward.'), pick('aimToggle', 'Aim, mouse', ['Hold', 'Toggle'], 'Toggle: press once to aim, again to lower the gun.'), pick('padAimToggle', 'Aim, controller', ['Hold', 'Toggle'], 'Toggle: pull once to aim, again to lower the gun.'), pick('padSprint', 'Sprint, controller', ['Hold', 'Toggle', 'Automatic'], 'Automatic: push the stick all the way forward and you sprint.'),
    pick('crouchHold', 'Crouch, keyboard', ['Toggle', 'Hold'], 'Toggle: press once to crouch, again to stand up.'), pick('padCrouchHold', 'Crouch, controller', ['Toggle', 'Hold'], 'Toggle: press once to crouch, again to stand up.'),
    pick('useToggle', 'Plant and defuse', ['Hold', 'Press once'], 'Press once: you go on until it is done, until you move, or until you press again. For keys and controller.', { also: 'interact use bomb' }),
  ] },
]

/** Settings: what each thing does stands beside it, and the controller shows itself while you press it. */
import type { App } from '../../app.ts'
import type { Quality } from '../../gfx/view.ts'
import { pads as gamepads } from '../../input.ts'
import { ACTIONS, CAPS, CURVES, ENEMIES, FRIENDS, LAYOUTS, resetKeys, save, settings as s, type Action } from '../../settings.ts'
import { keyGlyph } from '../glyphs.ts'
import { button, choice, h, later, slider, tabs, toggle } from '../kit.ts'
import { curveView, padView } from '../padview.ts'
import { trial } from '../trial.ts'
import { bar, top, type Page } from './page.ts'

const set = <T,>(f: (v: T) => void) => (v: T) => { f(v); save() }, pct = (v: number) => `${Math.round(v * 100)}%`, group = (t: string) => h('p', { class: 'group' }, t), part = { min: 0, max: 1, step: 0.05, show: pct }, sight = { min: 0.3, max: 2, step: 0.05, show: pct }, HOLD = ['Hold', 'Toggle'] as const
/** How close each kind of sight brings things, so the gallery turns as that one does. */
const ZOOMS: Record<string, number> = { 'Iron sights': 1.35, 'Short scopes': 1.9, 'Long scopes': 4.2 }
export function settingsPage(app: App): Page {
  const at = app.tab.settings ?? (app.input.using === 'pad' ? 0 : 1), about = h('aside', { class: 'about' }), title = h('h3'), text = h('p'), view = padView(), curve = curveView(), pads = h('p', { class: 'fine' }), gallery = trial(() => app.input.shake(0.35, 0.5, 60), name => app.sound.play(name))
  const bind = (a: Action) => {
    const twice = (Object.keys(s.keys) as Action[]).some(o => o !== a && s.keys[o] === s.keys[a])
    const b = h('button', { type: 'button', class: `row bind ${twice ? 'clash' : ''}`, key: `key:${a}`, onclick: () => setTimeout(() => { app.input.catch(a, c => { if (c) { for (const [o, k] of Object.entries(s.keys)) if (k === c && o !== a) s.keys[o as Action] = s.keys[a]; s.keys[a] = c; save() } app.fresh() }); app.fresh() }) }, h('span', {}, ACTIONS[a]), app.input.wanted === a ? h('em', {}, 'Press a key') : keyGlyph(s.keys[a]))
    b.dataset.tip = 'Press it, then the key or mouse button you want. A key that is taken swaps places. Escape, or any button of a controller, leaves it as it was.'
    return b
  }
  const there = button('Try it in the Range', () => app.tryOut()); there.style.margin = '1em .4em'
  /** Lets one hear what has just been set. */
  const hear = (name: string, f: () => void) => later(`hear ${name}`, f, 160)
  const sides = (name: string, list: typeof FRIENDS | typeof ENEMIES, at: number, put: (i: number) => void, help: string) => { const row = choice(name, list.map(([n]) => n), at, i => { put(i); save() }, help); row.classList.add('side'); row.style.setProperty('--c', name === 'Enemies' ? 'var(--theirs)' : 'var(--ours)'); return row }
  const around = () => [[-3, 0], [0, -3], [3, 0], [0, 3], [-3, 0]].forEach(([x, z], i) => setTimeout(() => { const c = app.view.camera; app.sound.step('stone', { at: c.localToWorld(c.position.clone().set(x, -1.2, z)) }) }, i * 330))
  const pages = [
    () => [
      group('Looking'), slider('Side to side', s.padX, { min: 1, max: 20, step: 0.5 }, set(v => { s.padX = v }), 'How fast the view turns with the stick pushed all the way.'), slider('Up and down', s.padY, { min: 1, max: 20, step: 0.5 }, set(v => { s.padY = v }), 'Most people like this a little slower than side to side.'),
      choice('Stick response', CURVES, s.curve, set(i => { s.curve = i }), 'Linear answers evenly. Standard is gentle near the middle. Dynamic is gentle in the middle and fast at the edge. The curve below follows your look stick.'), toggle('Look upside down', s.padInvert, set(v => { s.padInvert = v }), 'Push up to look down.'), there,
      group('Speed while aiming'), slider('Iron sights', s.padAds, sight, set(v => { s.padAds = v }), 'Also for red dots. At 100% the picture moves as fast under the sights as from the hip. Hold aim to feel it here.'), slider('Short scopes', s.padMid, sight, set(v => { s.padMid = v }), 'For scopes that bring things about twice as close. Hold aim to feel it here.'), slider('Long scopes', s.padFar, sight, set(v => { s.padFar = v }), 'For the sniper rifle. Hold aim to feel it here.'),
      group('Sticks and triggers'), slider('Dead zone, looking', s.dead, { min: 0, max: 0.3, step: 0.01, show: pct }, set(v => { s.dead = v }), 'How far the stick has to move before it counts. Raise it if the view drifts by itself.'), slider('Dead zone, moving', s.deadMove, { min: 0, max: 0.3, step: 0.01, show: pct }, set(v => { s.deadMove = v }), 'Raise it if you walk without touching the stick.'), slider('Full speed at', s.edge, { min: 0.7, max: 1, step: 0.01, show: pct }, set(v => { s.edge = v }), 'How far out the stick counts as pushed all the way. Lower it if a worn stick no longer gets there.'), slider('Trigger dead zone', s.trigger, { min: 0.02, max: 0.9, step: 0.02, show: pct }, set(v => { s.trigger = v }), 'How far a trigger has to be pulled. Low fires sooner.'),
      group('Buttons'), choice('Layout', LAYOUTS, s.layout, set(i => { s.layout = i }), 'Bumper jumper puts jump on the left bumper, so your thumb never leaves the stick. Tactical swaps melee and crouch.'), choice('Ping', ['D-pad left', 'D-pad right', 'D-pad down', 'D-pad up'], s.padPing, set(i => { s.padPing = i }), 'Tap once to mark a spot, twice or on an enemy to mark danger. Only your team sees it. Choosing D-pad up moves gun inspect to the left.'), toggle('Swap triggers and bumpers', s.flip, set(v => { s.flip = v }), 'Fire and aim with the bumpers.'), toggle('Swap sticks', s.southpaw, set(v => { s.southpaw = v }), 'Look with the left stick and move with the right one.'),
      choice('Aim', HOLD, +s.padAimToggle, set(i => { s.padAimToggle = !!i }), 'Toggle: press once to aim, again to lower the gun. Sprinting lowers it too.'), choice('Crouch', HOLD, +!s.padCrouchHold, set(i => { s.padCrouchHold = !i }), 'Hold: you stand up when you let go. On the run it is a slide either way.'), choice('Sprint', ['Press', 'Always'], +s.padAutoSprint, set(i => { s.padAutoSprint = !!i }), 'Press: click the stick while you walk forward. Always: push forward and you run.'),
      group('Help'), toggle('Aim assist', s.assist, set(v => { s.assist = v }), 'Slows the view a little over an enemy and follows them a little. Everyone with a controller can use it.'), toggle('Vibration', s.rumble, set(v => { s.rumble = v; app.input.shake(0.6, 0.8, 220) }), 'Shots, landings and hits in your hands.'),
    ],
    () => [
      group('Mouse'), slider('Speed', s.sens, { min: 0.2, max: 20, step: 0.1 }, set(v => { s.sens = v }), 'The same scale many shooters use: 0.022 degrees for each count of the mouse.'), toggle('Look upside down', s.invert, set(v => { s.invert = v }), 'Push forward to look down.'), there,
      group('Speed while aiming'), slider('Iron sights', s.sensAds, sight, set(v => { s.sensAds = v }), 'Also for red dots. At 100% the picture moves as fast under the sights as from the hip.'), slider('Short scopes', s.sensMid, sight, set(v => { s.sensMid = v }), 'For scopes that bring things about twice as close.'), slider('Long scopes', s.sensFar, sight, set(v => { s.sensFar = v }), 'For the sniper rifle.'),
      group('Hold or toggle'), choice('Aim', HOLD, +s.aimToggle, set(i => { s.aimToggle = !!i }), 'Toggle: press once to aim, again to lower the gun. Sprinting lowers it too.'), choice('Crouch', HOLD, +!s.crouchHold, set(i => { s.crouchHold = !i }), 'Hold: you stand up when you let go. On the run it is a slide either way.'), choice('Sprint', ['Hold', 'Toggle', 'Always'], s.autoSprint ? 2 : +s.sprintToggle, set(i => { s.autoSprint = i === 2; s.sprintToggle = i === 1 }), 'Always: forward is a run. Aim or crouch to go slower.'),
      group('Keys'), ...(Object.keys(ACTIONS) as Action[]).map(bind), button('Reset keys', () => { resetKeys(); app.fresh() }),
    ],
    () => {
      const safari = /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent), locksKeys = !!(navigator as Navigator & { keyboard?: { lock?: unknown } }).keyboard?.lock
      const note = h('p', { class: 'row words' }, app.pictureNote())
      note.dataset.tip = 'Slamtastic picks quality, picture size and frame pacing for your graphics card and screen on first start, checks it in the menu, and adjusts once after your first match. Your own choices are never changed.'
      return [
        group('Speed or beauty'), note,
        choice('Quality', ['Competitive', 'Balanced', 'Cinematic'], ['competitive', 'balanced', 'cinematic'].indexOf(s.quality), set(i => { s.quality = (['competitive', 'balanced', 'cinematic'] as Quality[])[i]; s.pickedQuality = true; later('quality', () => { app.applyQuality(); if (app.at === 'settings') app.fresh() }) }), safari ? 'Competitive is for the most frames a second. Safari normally updates at 60 frames a second unless 120 Hz rendering is enabled.' : 'Competitive is for the most frames a second, Cinematic for the best picture.'),
        choice('Frame rate limit', CAPS.map(n => (n ? `${n}` : 'Off')), Math.max(0, CAPS.indexOf(s.cap as 0)), set(i => { s.cap = CAPS[i]; s.pickedCap = true; if (app.at === 'settings') app.fresh() }), 'Off runs as fast as your screen. On a 120 Hz or 144 Hz screen, locking to half refresh (60 or 72) gives even frames and quiet fans when native refresh cannot be held.'),
        toggle('Fewer pixels when it gets slow', s.smooth, set(v => { s.smooth = v }), 'Lowers the 3D resolution for a moment instead of dropping frames. HUD and text stay sharp.'),
        group('Camera'), slider('Field of view', s.fov, { min: 65, max: 120, step: 1, show: v => `${v}°` }, set(v => { s.fov = v }), 'More shows you more to the sides and makes far things smaller.'), slider('Brightness', s.bright, { min: 0.7, max: 1.5, step: 0.05, show: pct }, set(v => { s.bright = v }), 'Raise it until you can just make out the corner of the room behind this page.'), slider('Movement', s.bob, { min: 0, max: 1, step: 0.1, show: pct }, set(v => { s.bob = v }), 'How much steps, landings and shots move the view. Turn it down if it makes you queasy.'), slider('Shake', s.shake, { min: 0, max: 1, step: 0.1, show: v => (v ? pct(v) : 'Off') }, set(v => { s.shake = v }), 'How much blasts, jets and ropes shake the view.'), slider('Motion blur', s.smear, { min: 0, max: 1, step: 0.1, show: v => (v ? pct(v) : 'Off') }, set(v => { s.smear = v }), 'Smears the world on fast turns, never your gun. Always off in Competitive.'),
        group('Colours'), sides('Your team', FRIENDS, s.friend, i => { s.friend = i }, 'The names, marks and points of your side.'), sides('Enemies', ENEMIES, s.enemy, i => { s.enemy = i }, 'If red and green look alike to you, take yellow or orange. If blue and green do, take pink.'),
        group('Screen'), toggle('Dot in the crosshair', s.dot, set(v => { s.dot = v }), 'A small dot in the middle of the four lines.'), toggle('Full screen when playing', s.full, set(v => { s.full = v }), locksKeys ? 'In full screen the browser hands us keys such as Escape and Ctrl.' : 'Fills the whole screen. Escape leaves full screen in this browser.'), toggle('Show frame rate', s.fps, set(v => { s.fps = v }), 'Frames a second, in the corner.'), toggle('Show ping', s.ping, set(v => { s.ping = v }), 'How long a message to the server and back takes.'),
      ]
    },
    () => [
      group('Volume'), slider('Everything', s.volume, part, set(v => { s.volume = v; hear('all', () => app.sound.shot(s.gun)) }), 'All sound of the game.'), slider('Guns and steps', s.effects, part, set(v => { s.effects = v; hear('effects', () => app.sound.shot(s.gun)) }), 'Everything that happens in the world.'), slider('Hits and signals', s.marks, part, set(v => { s.marks = v; hear('marks', () => app.sound.play('hit')) }), 'The sounds only you hear: your hits, points, the clock.'), slider('Surroundings', s.ambient, part, set(v => { s.ambient = v }), 'Wind, water, machines.'), slider('Announcer', s.voice, part, set(v => { s.voice = v; hear('voice', () => app.sound.say('found', 4)) }), 'Calls the zone, the bomb, the score.'), slider('Music', s.music, part, set(v => { s.music = v }), 'Menus, the last minute and the end of a match.'),
      group('Where it comes from'), toggle('Headphone sound', s.headphones, set(v => { s.headphones = v; around() }), 'With headphones on you hear whether steps are ahead, behind, above or below. Turn it off for loudspeakers.'),
    ],
  ]
  const list = h('div', { class: 'scroll' }, ...pages[at]())
  const tell = (e: Element | null) => { const row = e?.closest<HTMLElement>('[data-tip]'); title.textContent = row?.querySelector('span')?.textContent ?? ['Controller', 'Mouse and keys', 'Picture', 'Sound'][at]; text.textContent = row?.dataset.tip ?? ''; gallery.zoom = ZOOMS[title.textContent!] ?? 1.35 }
  list.addEventListener('focusin', e => tell(e.target as Element)); list.addEventListener('pointerover', e => tell(e.target as Element)); tell(null)
  about.append(title, text); if (at === 0) about.append(view.root, h('div', { class: 'two' }, gallery.root, curve.root), pads); if (at === 1) about.append(gallery.root)
  const back = app.inMatch ? 'The match goes on while you are here.' : ''
  return {
    shot: 'side',
    body: [top(app, 'Settings', back, button('Credits', () => app.show('credits'))), h('div', { class: 'settings-page' }, tabs(['Controller', 'Mouse and keys', 'Picture', 'Sound'], at, i => { app.tab.settings = i; app.fresh() }), list, about), bar(app, [['Tabs', 'rb']])],
    stick: at === 0, gone: () => gallery.gone(),
    pad: b => { if (at !== 0 || b !== 'rt') return false; gallery.fire(); return true },
    frame: dt => {
      if (at === 1) gallery.frame(dt, null)
      if (at !== 0) return
      const g = gamepads()[0] ?? null
      view.update(g); curve.update(g); gallery.frame(dt, g); pads.textContent = g ? `Connected: ${g.id.replace(/\s*\(.*/, '')}` : 'No controller yet. Plug one in and press a button.'
    },
  }
}

/** Settings: what each thing does stands beside it, and the controller shows itself while you press it. */
import type { App } from '../../app.ts'
import type { Quality } from '../../gfx/view.ts'
import { ACTIONS, CURVES, LAYOUTS, resetKeys, save, settings as s, type Action } from '../../settings.ts'
import { keyGlyph } from '../glyphs.ts'
import { button, choice, h, later, slider, tabs, toggle } from '../kit.ts'
import { curveView, padView } from '../padview.ts'
import { trial } from '../trial.ts'
import { bar, top, type Page } from './page.ts'

const set = <T,>(f: (v: T) => void) => (v: T) => { f(v); save() }, pct = (v: number) => `${Math.round(v * 100)}%`, group = (t: string) => h('p', { class: 'group' }, t)
export function settingsPage(app: App): Page {
  const at = app.tab.settings ?? (app.input.using === 'pad' ? 0 : 1), about = h('aside', { class: 'about' }), title = h('h3'), text = h('p'), view = padView(), curve = curveView(), pads = h('p', { class: 'fine' }), gallery = trial(() => app.input.shake(0.35, 0.5, 60), name => app.sound.play(name))
  const bind = (a: Action) => {
    const twice = (Object.keys(s.keys) as Action[]).some(o => o !== a && s.keys[o] === s.keys[a])
    const b = h('button', { type: 'button', class: `row bind ${twice ? 'clash' : ''}`, key: `key:${a}`, onclick: () => { b.lastChild!.replaceWith(h('em', {}, 'Press a key')); setTimeout(() => app.input.catch(c => { if (c) { for (const [o, k] of Object.entries(s.keys)) if (k === c && o !== a) s.keys[o as Action] = s.keys[a]; s.keys[a] = c; save() } app.fresh() })) } }, h('span', {}, ACTIONS[a]), keyGlyph(s.keys[a]))
    b.dataset.tip = 'Press it, then the key or mouse button you want. A key that is taken swaps places. Escape leaves it as it was.'
    return b
  }
  const there = button('Try it in the Range', () => app.tryOut()); there.style.margin = '1em .4em'
  /** Lets one hear what has just been set. */
  const hear = (name: string, f: () => void) => later(`hear ${name}`, f, 160)
  const around = () => [[-3, 0], [0, -3], [3, 0], [0, 3], [-3, 0]].forEach(([x, z], i) => setTimeout(() => { const c = app.view.camera; app.sound.step('stone', { at: c.localToWorld(c.position.clone().set(x, -1.2, z)) }) }, i * 330))
  const pages = [
    () => [
      group('Looking'), slider('Side to side', s.padX, { min: 1, max: 20, step: 0.5 }, set(v => { s.padX = v }), 'How fast the view turns with the stick pushed all the way.'), slider('Up and down', s.padY, { min: 1, max: 20, step: 0.5 }, set(v => { s.padY = v }), 'Most people like this a little slower than side to side.'), slider('While aiming', s.padAds, { min: 0.3, max: 1.6, step: 0.05, show: pct }, set(v => { s.padAds = v }), 'Slower while you look down the sights, so small corrections stay small.'),
      choice('Stick response', CURVES, s.curve, set(i => { s.curve = i }), 'Linear answers evenly. Standard is gentle near the middle. Dynamic is gentle in the middle and fast at the edge. The curve below follows your right stick.'), slider('Dead zone', s.dead, { min: 0, max: 0.3, step: 0.01, show: pct }, set(v => { s.dead = v }), 'How far a stick has to move before it counts. Raise it if the view drifts by itself.'), toggle('Look upside down', s.padInvert, set(v => { s.padInvert = v }), 'Push up to look down.'), there,
      group('Buttons'), choice('Layout', LAYOUTS, s.layout, set(i => { s.layout = i }), 'Bumper jumper puts jump on the left bumper, so your thumb never leaves the stick. Tactical swaps melee and crouch.'), toggle('Swap triggers and bumpers', s.flip, set(v => { s.flip = v }), 'Fire and aim with the bumpers.'),
      group('Help'), toggle('Aim assist', s.assist, set(v => { s.assist = v }), 'Slows the view a little over an enemy and follows them a little. Off in nobody\'s favour: everyone with a controller can use it.'), toggle('Always sprint', s.padAutoSprint, set(v => { s.padAutoSprint = v }), 'Push forward and you run, without pressing the stick.'), toggle('Vibration', s.rumble, set(v => { s.rumble = v; app.input.shake(0.6, 0.8, 220) }), 'Shots, landings and hits in your hands.'),
    ],
    () => [
      group('Mouse'), slider('Speed', s.sens, { min: 0.2, max: 20, step: 0.1 }, set(v => { s.sens = v }), 'The same scale many shooters use: 0.022 degrees for each count of the mouse.'), slider('While aiming', s.sensAds, { min: 0.3, max: 2, step: 0.05, show: pct }, set(v => { s.sensAds = v }), 'At 100% the picture moves as fast under the sights as from the hip.'), toggle('Look upside down', s.invert, set(v => { s.invert = v }), 'Push forward to look down.'), toggle('Always sprint', s.autoSprint, set(v => { s.autoSprint = v }), 'Forward is a run. Hold your aim or crouch to go slower.'), there,
      group('Keys'), ...(Object.keys(ACTIONS) as Action[]).map(bind), button('Reset keys', () => { resetKeys(); app.fresh() }),
    ],
    () => [
      group('Speed or beauty'), choice('Quality', ['Competitive', 'Balanced', 'Cinematic'], ['competitive', 'balanced', 'cinematic'].indexOf(s.quality), set(i => { s.quality = (['competitive', 'balanced', 'cinematic'] as Quality[])[i]; app.view.setQuality(s.quality) }), /^((?!chrome|android).)*safari/i.test(navigator.userAgent) ? 'Competitive is for the most frames a second. Safari stops at 60 frames, Chrome and Edge go higher.' : 'Competitive is for the most frames a second, Cinematic for the best picture. The game always runs as fast as your screen.'), toggle('Fewer pixels when it gets slow', s.smooth, set(v => { s.smooth = v }), 'Lowers the resolution for a moment instead of dropping frames.'),
      group('Camera'), slider('Field of view', s.fov, { min: 65, max: 120, step: 1, show: v => `${v}°` }, set(v => { s.fov = v }), 'More shows you more to the sides and makes far things smaller.'), slider('Movement', s.bob, { min: 0, max: 1, step: 0.1, show: pct }, set(v => { s.bob = v }), 'How much steps, landings and shots move the view. Turn it down if it makes you queasy.'), slider('Shake', s.shake, { min: 0, max: 1, step: 0.1, show: v => (v ? pct(v) : 'Off') }, set(v => { s.shake = v }), 'How much blasts, jets and ropes shake the view.'), slider('Motion blur', s.smear, { min: 0, max: 1, step: 0.1, show: pct }, set(v => { s.smear = v }), 'Smears the world on fast turns, never your gun. Always off in Competitive.'),
      group('Screen'), toggle('Full screen when playing', s.full, set(v => { s.full = v }), 'In full screen the browser hands us keys such as Escape and Ctrl.'), toggle('Show frame rate', s.fps, set(v => { s.fps = v }), 'Frames a second, in the corner.'), toggle('Show ping', s.ping, set(v => { s.ping = v }), 'How long a message to the server and back takes.'),
    ],
    () => [
      group('Volume'), slider('Everything', s.volume, { min: 0, max: 1, step: 0.05, show: pct }, set(v => { s.volume = v })), slider('Effects', s.effects, { min: 0, max: 1, step: 0.05, show: pct }, set(v => { s.effects = v; hear('effects', () => app.sound.shot(s.gun)) }), 'Guns, steps, blasts.'), slider('Announcer', s.voice, { min: 0, max: 1, step: 0.05, show: pct }, set(v => { s.voice = v; hear('voice', () => app.sound.say('found', 4)) }), 'Calls the zone, the bomb, the score.'), slider('Music', s.music, { min: 0, max: 1, step: 0.05, show: pct }, set(v => { s.music = v }), 'Menus, the last minute and the end of a match.'),
      group('Where it comes from'), toggle('Headphone sound', s.headphones, set(v => { s.headphones = v; around() }), 'With headphones on you hear whether steps are ahead, behind, above or below. Turn it off for loudspeakers.'),
    ],
  ]
  const list = h('div', { class: 'scroll' }, ...pages[at]())
  const tell = (e: Element | null) => { const row = e?.closest<HTMLElement>('[data-tip]'); title.textContent = row?.querySelector('span')?.textContent ?? ['Controller', 'Mouse and keys', 'Picture', 'Sound'][at]; text.textContent = row?.dataset.tip ?? '' }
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
      const g = (navigator.getGamepads?.() ?? []).filter(p => p?.connected).sort((a, b) => b!.timestamp - a!.timestamp)[0] ?? null
      view.update(g); curve.update(g); gallery.frame(dt, g); pads.textContent = g ? `Connected: ${g.id.replace(/\s*\(.*/, '')}` : 'No controller yet. Plug one in and press a button.'
    },
  }
}

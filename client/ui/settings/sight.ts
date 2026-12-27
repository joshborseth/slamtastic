/** The crosshair: every choice of client/hud/cross.ts as a row, and the code to share it with. */
import type { App } from '../../app.ts'
import { codeOf, CROSS, crossOf, isCross, spelled, USUAL, type Cross } from '../../hud/cross.ts'
import { save, settings as s } from '../../settings.ts'
import { button, choice, h, slider } from '../kit.ts'
import type { Group, Row } from './rows.ts'

const set = (k: keyof Cross, v: number) => { s.cross = codeOf({ ...crossOf(s.cross), [k]: v }); save() }
const choices = (): Row[] => CROSS.map(({ key, name, about, picks }) => {
  const now = () => crossOf(s.cross)[key], from = typeof picks[0] === 'number' ? picks[0] : 0
  return { name, help: about, also: 'crosshair reticle', test: 'cross', now: () => `${now()}`, changed: () => now() !== USUAL[key], reset: () => set(key, USUAL[key]),
    build: () => (typeof picks[1] === 'number' ? slider(name, now(), { min: from, max: picks[1], step: 1 }, v => set(key, v), about) : choice(name, picks as readonly string[], now(), v => set(key, v), about)) }
})
/** The code itself: to copy, or to put somebody else's there. */
const code = (app: App): Row => ({
  name: 'Code', help: 'Your whole crosshair in a few letters. Copy it for a friend, or paste theirs here.', also: 'crosshair share import copy paste', test: 'cross', now: () => s.cross, changed: () => s.cross !== '', reset: () => { s.cross = ''; save() },
  build: () => {
    const field = h('input', { type: 'text', value: s.cross, placeholder: 'Default', maxLength: CROSS.length + 1, autocapitalize: 'characters', autocomplete: 'off', key: 'cross', label: 'Code of the crosshair' })
    field.oninput = () => { const good = isCross(field.value); field.classList.toggle('wrong', !good); if (good) { s.cross = codeOf(crossOf(field.value)); save() } }
    const copy = button('Copy', () => void navigator.clipboard?.writeText(spelled(crossOf(s.cross))).then(() => app.toast('Copied.'), () => app.toast('Your browser does not allow copying. Write it down.')))
    return h('div', { class: 'binds code' }, h('span', {}, 'Code'), h('div', { class: 'cells' }, field, copy))
  },
})
export const sight = (app: App): Group => ({ group: 'Crosshair', rows: [...choices(), code(app)] })

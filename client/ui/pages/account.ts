/** Signing up, logging in, getting back in, and what an account needs afterwards. */
import { api, type Me } from '../api.ts'
import type { App } from '../../app.ts'
import { button, h } from '../kit.ts'
import { bar, inTurn, top, type Page } from './page.ts'

type Field = Parameters<typeof h<'input'>>[1]
const field = (label: string, key: string, more: Field) => { const input = h('input', { type: 'text', key, ...more }); return { input, box: h('label', {}, label, input) } }
const password = (label: string, key: string, fresh: boolean, cls = '') => field(label, key, { type: 'password', maxLength: 200, class: cls, placeholder: fresh ? '8 characters or more' : '', autocomplete: fresh ? 'new-password' : 'current-password' })
/** What became of each form, by the name of its button. The page may be drawn again, or left, while the answer is still on its way. */
const sent: Record<string, { busy: boolean; error: string; show: () => void }> = {}
const forget = () => { for (const s of Object.values(sent)) s.error = '' }
const left = (app: App) => () => { if (app.at !== 'account') forget() }
/** Fields and a button. What goes wrong is said above the button, and everything typed stays. */
function form(app: App, does: string, cls: string, fields: { box: HTMLElement }[], go: () => Promise<void>, ...more: HTMLElement[]) {
  const error = h('p', { class: 'error', role: 'alert' }), send = h('button', { class: `btn ${cls}`, type: 'submit', key: `send ${does}` }, h('b', {}, does)), s = (sent[does] ??= { busy: false, error: '', show: () => {} })
  s.show = () => { error.textContent = s.error; send.disabled = s.busy; if (!s.busy && send.isConnected && document.activeElement === document.body) send.focus() }
  s.show()
  return h('form', { onsubmit: e => {
    e.preventDefault(); if (s.busy) return
    s.busy = true; s.error = ''; s.show()
    void go().catch((x: Error) => { app.sound.play('nope'); if (app.at === 'account') s.error = x.message; else app.toast(x.message) }).finally(() => { s.busy = false; s.show() })
  } }, ...fields.map(f => f.box), error, send, ...more)
}
const plain = (text: string, key: string, go: () => void) => h('button', { type: 'button', class: 'plain', key, style: 'justify-self:start', onclick: go }, text)
const fact = (title: string, ...text: (string | HTMLElement)[]) => h('li', {}, h('b', {}, title), ...text)
/** The browser's own keeper of passwords wants to know whose they are. */
const whose = (app: App) => ({ box: h('input', { type: 'text', hidden: true, autocomplete: 'username', value: app.name }) })

const NEW = 0, KNOWN = 1, LOST = 2
export function account(app: App): Page {
  if (app.me) return mine(app, app.me)
  const at = app.tab.account ?? NEW, { settings: s } = app, turn = (to: number) => () => { forget(); app.tab.account = to; app.fresh(); document.querySelector<HTMLElement>('.account-page .first')?.focus() }
  const name = field('Name', 'name', { class: 'first', value: s.name, placeholder: 'Name', maxLength: 16, autocomplete: 'username', autocapitalize: 'words' }), pass = password(at === LOST ? 'New password' : 'Password', 'pass', at !== KNOWN)
  const code = field('Recovery code', 'code', { placeholder: 'XXXX-XXXX-XXXX-XXXX', maxLength: 24, autocomplete: 'off', autocapitalize: 'characters' })
  const go = async () => {
    const m = await api<NonNullable<Me> & { code?: string }>(['signup', 'login', 'recover'][at], { name: name.input.value, password: pass.input.value, ...(at === LOST ? { code: code.input.value } : at === NEW ? { look: s.look, gun: s.gun, camos: s.camos, classes: s.classes } : {}) })
    const here = app.at === 'account'
    app.signedIn(m); app.tab.account = KNOWN
    app.toast(at === NEW ? `Welcome, ${m.name}.` : `Good to have you back, ${m.name}.`)
    if (m.code) reveal(app, m.code, false); else { if (!m.safe) app.toast('Your account has no recovery code yet. Get one on the Account page: click your name at the top right.'); if (here) app.back() }
  }
  return {
    shot: 'side', gone: left(app),
    body: [top(app, ['Sign up', 'Log in', 'New password'][at]), h('div', { class: 'account-page' },
      form(app, ['Sign up', 'Log in', 'Set password'][at], 'big', at === LOST ? [name, code, pass] : [name, pass], go,
        at === NEW ? plain('Already have an account? Log in', 'swap', turn(KNOWN)) : plain(at === LOST ? 'Back to log in' : 'New here? Sign up', 'swap', turn(at === LOST ? KNOWN : NEW)),
        ...(at === KNOWN ? [plain('Lost your password?', 'lost', turn(LOST))] : [])),
      inTurn(at === LOST ? h('ul', {},
        fact('The code from your sign-up', 'It lets you set a new password. Upper or lower case and dashes do not matter.'), fact('It works once', 'You get a new code right after.'), fact('It logs out every computer', 'Also the ones somebody else may be using.'),
      ) : h('ul', {},
        fact('Ranked', 'A rank for controller and a rank for mouse.'), fact('Your career', 'Every match and all your stats, saved.'), fact('On any computer', 'Your classes and your soldier come with you when you log in.'),
        fact('No email needed', 'You get a recovery code instead. It lets you back in if you lose your password.'),
      ))), bar(app)],
  }
}

/** Shows a new code. Whoever has left the page by now is somewhere it must not barge in, such as a match, and can get another one. */
function reveal(app: App, code: string, push = true) { if (app.at === 'account') { app.code = code; app.show('recovery', push) } else unseen(app, 'You left before your recovery code was here.') }
/** A code nobody wrote down is as good as none, so the profile goes on asking. */
function unseen(app: App, why: string) { if (app.me) app.me.safe = false; app.toast(`${why} Get a new one on the Account page: click your name at the top right.`) }
/** Passwords that did their work do not stay in their fields. */
const wipe = () => { for (const i of document.querySelectorAll<HTMLInputElement>('.account-page [type=password]')) i.value = '' }

/** An account from the inside: its password, its code, and getting out. */
function mine(app: App, me: NonNullable<Me>): Page {
  const old = password('Old password', 'old', false, 'first'), next = password('New password', 'next', true), pass = password('Your password', 'proof', false)
  const change = async () => { await api('password', { password: old.input.value, next: next.input.value }); wipe(); app.toast('Password changed. Every other computer is logged out.') }
  const renew = async () => { const r = await api<{ code: string }>('code', { password: pass.input.value }); wipe(); if (app.me) app.me.safe = true; reveal(app, r.code) }
  return {
    shot: 'side', gone: left(app),
    body: [top(app, 'Account', me.name), h('div', { class: 'account-page' },
      h('section', {}, h('h3', {}, 'Password'), form(app, 'Change password', '', [whose(app), old, next], change)),
      h('section', {}, h('h3', {}, 'Recovery code'), h('p', { class: 'fine' }, me.safe ? 'You have one. If you lost it, get a new one here: the old one then stops working.' : 'You have none yet. With one you can set a new password if you ever lose yours.'),
        form(app, 'New code', '', [whose(app), pass], renew)),
      h('section', { class: 'wide' }, h('h3', {}, 'Log out'), h('div', { class: 'pair' }, button('Log out', () => app.signOut()), button('Log out everywhere', () => app.signOut(true))), h('p', { class: 'fine' }, 'Everywhere means every computer you are logged in on, this one too.'))), bar(app)],
  }
}

/** A new recovery code. It is on this page and nowhere else, so a second press on what sent the form does not close it. */
export function recovery(app: App): Page {
  const text = app.code, since = performance.now(); let kept = false
  const copy = button('Copy', () => void navigator.clipboard.writeText(text).then(() => app.toast('Copied. Put it somewhere safe.'), () => app.toast('Your browser does not allow copying. Write it down.')))
  return {
    shot: 'side',
    gone: () => { if (!kept && app.code && app.at !== 'recovery') { app.code = ''; unseen(app, 'Did not write your recovery code down?') } },
    body: [top(app, 'Recovery code'), h('div', { class: 'recovery-page' },
      h('h3', {}, 'Write this down'), h('output', { class: 'secret' }, ...text.split('-').map(t => h('b', {}, t))),
      h('p', {}, 'If you lose your password, this code lets you set a new one. It works once, and we cannot show it again.'),
      h('div', { class: 'pair' }, button('I have it', () => { if (performance.now() - since < 1000) return; kept = true; app.code = ''; app.back() }, 'big first'), 'clipboard' in navigator ? copy : null)), bar(app)],
  }
}
/** What a guest sees where a record would be. */
export const needsAccount = (app: App, why: string) => h('div', { class: 'empty' }, h('h3', {}, 'No account'), h('p', {}, why), button('Log in or sign up', () => app.show('account'), 'big first'))

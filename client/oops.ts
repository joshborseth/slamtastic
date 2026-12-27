/** Tells the server when something breaks in the page, so nobody has to notice it, open the console and write to us. What it says: what broke and where in the code, the release, the map, the browser and the graphics card. Never who it happened to.
 *  Imported before everything else, so it hears whatever goes wrong while the rest is starting. */
import { at } from './file.ts'

export type Kind = 'error' | 'said' | 'lost'
export type Report = { kind: Kind; what: string; stack: string; build: string; place: string; gpu: string; agent: string }
/** No page says more than this, or one thing that breaks in every picture would be told sixty times a second. */
const MOST = 6
/** What is no fault of ours: requests we called off ourselves, and what an extension of the browser does in our page. */
const NOISE = /AbortError|aborted|ResizeObserver loop|^Script error\.?$|(chrome|moz|safari-web)-extension:/

const words = (x: unknown) => (x instanceof Error ? `${x.name}: ${x.message}` : typeof x === 'string' ? x : (() => { try { return JSON.stringify(x) ?? String(x) } catch { return String(x) } })())
/** What `parts` say together, and where the first of them that knows came from. Null for noise. */
export function told(parts: readonly unknown[], home = ''): Pick<Report, 'what' | 'stack'> | null {
  const what = parts.map(words).join(' ').trim(), stack = parts.find((x): x is Error => x instanceof Error)?.stack ?? ''
  // The address of the server says nothing, and is long.
  return !what || NOISE.test(what) || NOISE.test(stack) ? null : { what: what.slice(0, 600), stack: (home ? stack.replaceAll(home, '') : stack).slice(0, 2000) }
}

/** Where the player is. client/main.ts says so once the game stands. */
export const here = { place: () => '', gpu: () => '' }
const safe = (f: () => string) => { try { return f() } catch { return '' } }
const said = new Set<string>()
export function oops(kind: Kind, ...parts: unknown[]) {
  const t = told(parts, location.origin); if (!t || said.size >= MOST || said.has(t.what)) return
  said.add(t.what)
  const build = document.querySelector<HTMLMetaElement>('meta[name="slam-build"]')?.content ?? ''
  const report: Report = { kind, ...t, build, place: safe(here.place), gpu: safe(here.gpu), agent: navigator.userAgent }
  // It may be the last thing this page does.
  void fetch(at('/api/oops'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(report), keepalive: true }).catch(() => {})
}
if (typeof document !== 'undefined') {
  window.addEventListener('error', e => oops('error', e.error ?? e.message)); window.addEventListener('unhandledrejection', e => oops('error', e.reason))
  // Whatever is caught is already written to the console, by us and by three.js. That is worth knowing, too.
  const say = console.error.bind(console); console.error = (...parts: unknown[]) => { say(...parts); oops('said', ...parts) }
}

/** Builds everything the server serves: the rules as WebAssembly, their record layouts for TypeScript, and the page. */
import { $ } from 'bun'
import { existsSync } from 'node:fs'
import { madeFrom } from '../server/made.ts'
import { needs } from './needs.ts'

const root = new URL('..', import.meta.url).pathname
process.chdir(root)
const only = process.argv[2]

/** Reads the records and constants out of the Blood source, so both sides always agree on them. */
async function layouts() {
  const src = await Bun.file('core/types.blood').text() + await Bun.file('core/guns.blood').text() + await Bun.file('core/world.blood').text()
  let out = '// Made by tools/build.ts from core/*.blood. Do not edit.\n'
  for (const m of src.matchAll(/^pub const (\w+): (?:u32|u64|f32) = ([\d._]+)/gm)) out += `export const ${m[1]} = ${m[2]}\n`
  for (const m of src.matchAll(/@repr\(C\)[^\n]*\npub struct (\w+) \{([^}]*)\}/g)) {
    const fields = [...m[2].matchAll(/(\w+): (u32|f32)/g)]
    out += `/** Word of each field in a ${m[1]}. */\nexport const ${m[1]} = { ${fields.map((f, i) => `${f[1]}: ${i}`).join(', ')} } as const\n`
    out += `export const ${m[1]}Words = ${fields.length}\n`
    out += `export const ${m[1]}Floats: readonly number[] = [${fields.flatMap((f, i) => (f[2] === 'f32' ? [i] : [])).join(', ')}]\n`
  }
  await Bun.write('shared/layout.ts', out)
}

async function core() {
  const cache = `${process.env.HOME}/.cache/slamtastic-research`
  const env = {
    ...process.env, BLOOD_CC: process.env.BLOOD_CC ?? 'clang',
    BLOOD_WASM_LD: process.env.BLOOD_WASM_LD ?? `${cache}/lld/usr/lib/llvm-19/bin/wasm-ld`,
    PATH: `${process.env.PATH}:${process.env.HOME}/.blood/bin:${cache}/toolchain`,
  }
  await $`blood build slam.drive --target wasm32-unknown-unknown --emit cdylib -o ../public/slam.wasm`.cwd('core').env(env)
}

/** Bundles for the browser. `files`, `needs` and `made` are what client/files.ts will say in them. */
async function bundle(entrypoints: string[], files: object = {}, needs: object = {}, made = '') {
  const r = await Bun.build({
    entrypoints, outdir: 'dist', minify: !process.env.PLAIN, target: 'browser', sourcemap: 'linked', naming: '[name].js',
    plugins: [{ name: 'files', setup(b) { b.onLoad({ filter: /client\/files\.ts$/ }, () => ({ loader: 'js', contents: `export const FILES = ${JSON.stringify(files)}, NEEDS = ${JSON.stringify(needs)}, MADE = '${made}'` })) } }],
  })
  if (!r.success) throw new AggregateError(r.logs)
  for (const o of r.outputs) if (o.path.endsWith('.js')) console.log(o.path.split('/').pop(), `${Math.round(o.size / 1024)} KB`)
}
async function page(lab = false) {
  const files: Record<string, [string, number]> = {}, count = async (dir: string, name: string) => { const b = await Bun.file(`${dir}/${name}`).bytes(); files[`/${name}`] = [Bun.hash(b).toString(36).slice(0, 7), b.length] }
  for (const f of new Bun.Glob('**/*').scanSync('public')) await count('public', f)
  // Whatever names a file gets its address, so the helper and the style come before the page that asks for them.
  const named = async (from: string, to: string) => Bun.write(`dist/${to}`, (await Bun.file(from).text()).replace(/(["(])(\/[\w./-]+)(?=[")])/g, (all, open, url) => (files[url] ? `${open}${url}?v=${files[url][0]}` : all)))
  await bundle(['client/helper/work.ts', 'client/helper/carry.ts']); for (const f of ['work.js', 'carry.js']) await count('dist', f)
  for (const f of ['style.css', 'loadout.css', 'front.css', 'practice.css', 'hud.css', 'settings.css', 'theater.css']) { await named(`client/${f}`, f); await count('dist', f) }
  await bundle(['client/main.ts', ...(lab ? ['tools/lab/lab.ts', 'tools/lab/pilot.ts', 'tools/lab/place.ts', 'tools/lab/fx.ts', 'tools/lab/hud.ts', 'tools/lab/booth.ts'] : [])], files, await needs(Object.keys(files)), await madeFrom(root)); await count('dist', 'main.js')
  // Which commit this is, so somebody who likes a build can say which one to promote. In the page itself, so that a new commit alone changes no other file.
  const commit = (await $`git rev-parse --short=8 HEAD`.nothrow().quiet().text()).trim()
  await named('client/index.html', 'index.html'); if (commit) await Bun.write('dist/index.html', (await Bun.file('dist/index.html').text()).replace('<head>', `<head>\n  <meta name="slam-build" content="${commit}">`))
  if (lab) await $`cp tools/lab/lab.html tools/lab/place.html tools/lab/fx.html tools/lab/hud.html tools/lab/booth.html dist/`
}

await layouts()
if (!only || only === 'core') await core()
if (existsSync('client/main.ts') && (!only || only !== 'core')) await page(only === 'lab')

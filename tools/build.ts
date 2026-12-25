/** Builds everything the server serves: the rules as WebAssembly, their record layouts for TypeScript, and the page. */
import { $ } from 'bun'
import { existsSync } from 'node:fs'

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

async function page(lab = false) {
  const r = await Bun.build({
    entrypoints: ['client/main.ts', ...(lab ? ['tools/lab/lab.ts', 'tools/lab/pilot.ts', 'tools/lab/place.ts', 'tools/lab/fx.ts'] : [])], outdir: 'dist', minify: !process.env.PLAIN, target: 'browser', sourcemap: 'linked',
    naming: '[name].js',
  })
  if (!r.success) throw new AggregateError(r.logs)
  await $`cp client/index.html client/style.css client/hud.css dist/`
  if (lab) await $`cp tools/lab/lab.html tools/lab/place.html tools/lab/fx.html dist/`
  for (const o of r.outputs) if (o.path.endsWith('.js')) console.log(o.path.split('/').pop(), `${Math.round(o.size / 1024)} KB`)
}

await layouts()
if (!only || only === 'core') await core()
if (existsSync('client/main.ts') && (!only || only !== 'core')) await page(only === 'lab')

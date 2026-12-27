/** The pages of the game on the hall of the server, in a process of their own: they need other things in the place of whole files, which would stay for the tests after them. */
import { expect, test } from 'bun:test'

test('eight pages and the server never disagree for long about where somebody is', async () => {
  const p = Bun.spawn([process.execPath, 'test', './test/paper/play.ts'], { cwd: `${import.meta.dir}/..`, stdout: 'pipe', stderr: 'pipe' }), [out, code] = await Promise.all([new Response(p.stderr).text(), p.exited])
  // Without the lines of code that are shown around what has failed.
  expect(code ? out.replace(/^ *\d+ \|.*\n/gm, '').slice(0, 6000) : '').toBe('')
}, 240000)

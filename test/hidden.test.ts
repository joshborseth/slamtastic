/** A tab in the background: the browser draws no pictures for it and lets timers ring once a second. What a match needs has to get done all the same. */
import { afterAll, expect, test } from 'bun:test'
import { picture } from '../client/gfx/breath.ts'
import { spread } from '../client/gfx/spread.ts'

const real = { setTimeout: globalThis.setTimeout, document: globalThis.document, requestAnimationFrame: globalThis.requestAnimationFrame }
Object.assign(globalThis, { document: { hidden: true }, requestAnimationFrame: () => 0, setTimeout: (f: () => void, ms = 0) => real.setTimeout(f, Math.max(1000, ms)) })
afterAll(() => { Object.assign(globalThis, real) })
/** A card that is through with everything it is given. */
const gl = { fenceSync: () => ({}), flush() {}, isContextLost: () => false, getSyncParameter: () => 1, deleteSync() {}, UNSIGNALED: 0 }
spread.start({ getContext: () => gl, resetState() {} } as never)

test('whoever waits for the next picture goes on without one', async () => { const from = performance.now(); await picture(); expect(performance.now() - from).toBeLessThan(3000) })
test('pictures get to the card, behind a loading screen as well as in a match', async () => {
  for (const gentle of [false, true]) {
    spread.gentle = gentle; let done = 0; const from = performance.now()
    await spread.run((function* () { for (; done < 500; done++) yield })())
    expect(done).toBe(500); expect(performance.now() - from).toBeLessThan(4000)
  }
}, 30000)

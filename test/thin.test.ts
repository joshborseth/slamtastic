/** Files packed as small as they get: what comes out is what went in, the light without the gzip it lies in, and a new release takes the place of the old one. */
import { expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { brotliDecompressSync, gzipSync } from 'node:zlib'
import { Thin } from '../server/thin.ts'

test('a file is packed once, thinner than before, and found again after a restart', async () => {
  const all = mkdtempSync(join(tmpdir(), 'thin-')), dir = join(all, 'kept'), shape = join(all, 'a.glb'), light = join(all, 'b.light'); mkdirSync(dir)
  const plain = new Uint8Array(Uint16Array.from({ length: 30000 }, (_, i) => 900 + 200 * Math.sin(i / 40) + (i * 7919) % 5).buffer); writeFileSync(shape, plain); writeFileSync(light, gzipSync(plain))
  try {
    const thin = new Thin(dir), later = async (from: string, path: string, sum: string) => { for (;;) { const b = await thin.of(from, path, sum); if (b) return b; await Bun.sleep(20) } }
    expect(await thin.of(shape, '/props/a.glb', 'one')).toBeNull()
    const a = await later(shape, '/props/a.glb', 'one'), l = await later(light, '/maps/b.light', 'one')
    for (const b of [a, l]) { expect(Buffer.compare(brotliDecompressSync(b), plain)).toBe(0); expect(b.length).toBeLessThan(gzipSync(plain).length) }
    await later(shape, '/props/a.glb', 'two'); while (readdirSync(dir).length > 2) await Bun.sleep(5)
    expect(readdirSync(dir).sort()).toEqual(['_maps_b.light.one', '_props_a.glb.two'])
    expect(await new Thin(dir).of(light, '/maps/b.light', 'one')).toEqual(l)
    expect(await new Thin('').of(shape, '/props/a.glb', 'one')).toBeNull()
  } finally { rmSync(all, { recursive: true, force: true }) }
}, 60000)

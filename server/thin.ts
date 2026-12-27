/** The files of the game packed as small as they get: a sixth less for shapes and for baked light than what is packed while somebody waits. A large one takes half a minute.
 *  So it is done once, one file after another, in a process of its own that stands back behind the matches, and lies on the disk from then on. Until it does, a file goes out as it always did. */
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompressSync, constants, gunzipSync } from 'node:zlib'

type Bytes = Uint8Array<ArrayBuffer>
export class Thin {
  private have = new Map<string, Bytes | null>(); private line: Promise<unknown>
  /** `dir` is where they lie, or nothing for a server that keeps nothing. Nothing is packed in the first `rest` milliseconds: a server that is started for a quick look is gone again before the work would pay. */
  constructor(private dir: string, rest = 0) { if (dir) mkdirSync(dir, { recursive: true }); this.line = dir && rest ? Bun.sleep(rest) : Promise.resolve() }
  /** The thin form of a file whose contents add up to `sum`, or null as long as there is none. Whoever asks first sees to it that there will be one. */
  async of(from: string, path: string, sum: string): Promise<Bytes | null> {
    if (!this.dir) return null
    const name = path.replaceAll('/', '_'), key = `${name}.${sum}`, to = join(this.dir, key), known = this.have.get(key); if (known !== undefined) return known
    this.have.set(key, null); const read = async () => { const f = Bun.file(to); if (await f.exists()) this.have.set(key, await f.bytes()); return this.have.get(key)! }, got = await read(); if (got) return got
    this.line = this.line.then(async () => {
      await Bun.spawn(['nice', '-n', '19', process.execPath, import.meta.path, from, to], { stdio: ['ignore', 'ignore', 'inherit'] }).exited
      // What the file held in an earlier release is of no use to anybody.
      if (await read()) for (const old of readdirSync(this.dir)) if (old.startsWith(`${name}.`) && old !== key) rmSync(join(this.dir, old), { force: true })
    }).catch(e => console.error(`Packing ${path}`, e))
    return null
  }
}
if (import.meta.main) {
  // Baked light is a gzip already and gets no smaller that way, so it goes out unpacked, packed better. The page takes either.
  const [from, to] = process.argv.slice(2), b = await Bun.file(from).bytes(), all = from.endsWith('.light') ? gunzipSync(b) : b
  // Two servers over the same folder may pack the same file: each writes under a name of its own, and only a whole one gets the real name.
  const mine = `${to}.${process.pid}`; await Bun.write(mine, brotliCompressSync(all, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: all.length } })); renameSync(mine, to)
}

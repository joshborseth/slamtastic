/** What a page and the server have to have in common beyond the messages between them: the rules, the maps and everything else in shared/. A page that was made from anything else would play by other rules
 *  on other ground, and read what it is told wrongly. tools/build.ts writes it into the page, the server works it out as it starts. */
import { join } from 'node:path'

export async function madeFrom(root: string) {
  const all = new Bun.CryptoHasher('sha256')
  for (const name of ['public/slam.wasm', ...[...new Bun.Glob('shared/**/*').scanSync(root)].map(f => f.replaceAll('\\', '/')).sort()]) all.update(await Bun.file(join(root, name)).bytes())
  return all.digest('hex').slice(0, 12)
}

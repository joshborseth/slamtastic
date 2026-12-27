/** The seasons of ranked. The server may run meanwhile: it looks each time.
 *  bun tools/season.ts                    which one it is, when it ends, and who leads
 *  bun tools/season.ts ends 2027-03-31    says when it ends (`ends never` takes that back)
 *  bun tools/season.ts turn               ends it now: places are written down, placements begin again
 *  The file is SLAM_DB, or data/slam.db. */
import { existsSync } from 'node:fs'
import { Store } from '../server/store.ts'
import { rankName } from '../shared/ranks.ts'

const [what, when] = process.argv.slice(2), file = process.env.SLAM_DB ?? new URL('../data/slam.db', import.meta.url).pathname
if (!existsSync(file)) { console.error(`There is no ${file}`); process.exit(1) }
const { ladder } = new Store(file)
if (what === 'turn') console.log(`Season ${ladder.season} is over. Season ${ladder.turn()} has begun.`)
else if (what === 'ends') {
  const at = when === 'never' ? null : Date.parse(when ?? ''); if (Number.isNaN(at)) { console.error('When? Such as 2027-03-31, or never.'); process.exit(1) }
  ladder.say(at)
} else if (what) { console.error('Nothing, `ends <day>` or `turn`.'); process.exit(1) }
console.log(`Season ${ladder.season}, ${ladder.ends === null ? 'no end in sight' : `until ${new Date(ladder.ends).toISOString().slice(0, 10)}`}`)
for (const queue of ['squad', 'duel'] as const) for (const input of ['pad', 'mouse'] as const) { const { all, rows } = ladder.board(queue, input); console.log(`${queue}, ${input}: ${all} placed${rows.slice(0, 3).map(r => `, ${r.name} ${rankName(r.sr, r.place)} ${r.sr}`).join('')}`) }

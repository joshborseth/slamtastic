/** What broke in the pages of the players, the latest first: `bun tools/oops.ts [how many]`. `SLAM_DB` is the file of the server, as the server itself reads it. */
import { Database } from 'bun:sqlite'
import { existsSync } from 'node:fs'
import { Oops } from '../server/oops.ts'

const file = process.env.SLAM_DB ?? new URL('../data/slam.db', import.meta.url).pathname, many = Number(process.argv[2] ?? 20)
if (!existsSync(file)) { console.error(`There is no ${file}. Say with SLAM_DB where the server keeps its file.`); process.exit(1) }
const list = new Oops(new Database(file)).list(many), when = (t: number) => new Date(t).toISOString().slice(0, 16).replace('T', ' ')
for (const o of list) console.log(`${when(o.last)}  ${o.times}x since ${when(o.first)}  ${o.kind}  build ${o.build || '?'}  ${o.place || 'at the start'}\n  ${o.what}\n  ${o.gpu || 'no card known'}\n  ${o.agent}\n${o.stack.split('\n').slice(0, 5).map(l => `    ${l.trim()}`).join('\n')}\n`)
console.log(list.length ? `${list.length} shown.` : 'Nothing has broken.')

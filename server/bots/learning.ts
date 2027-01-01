/** Gets to know a map for the bots. That takes a second or two the first time, so it has a thread that is there for nothing else, and what comes of it is kept on disk. */
import { groundOf, packLearnt } from './grounds.ts'

export type Lesson = { wasm: ArrayBuffer; map: string; /** Where it is kept, or '' for where the tools keep theirs. */ dir: string }
declare const self: Worker
/** As many as there are maps at all their hours. */
const MOST = 14
self.onmessage = ({ data: { wasm, map, dir } }: MessageEvent<Lesson>) => {
  const rules = new WebAssembly.Module(wasm); self.postMessage(packLearnt((dir ? groundOf(rules, map, dir, MOST) : groundOf(rules, map)).learnt))
}

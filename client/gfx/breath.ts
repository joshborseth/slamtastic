let since = 0, bell: MessageChannel | null = null
const line: (() => void)[] = []
/** Its messages come one after another, each as a piece of work of its own. A timer would add four milliseconds to every one. */
function ring() {
  if (!bell) { bell = new MessageChannel(); bell.port1.onmessage = () => { since = performance.now(); line.shift()!(); if (line.length) ring() } }
  bell.port2.postMessage(0)
}
/** Between two pieces of long work: after ten milliseconds of it the page gets to draw and to answer. Whoever else waits here has their own turn. */
export const breath = () => (!line.length && performance.now() - since < 10 ? Promise.resolve() : new Promise<void>(r => { if (line.push(r) === 1) ring() }))
/** The next picture, or a quarter of a second: a tab in the background draws none, and nothing that a match waits for may wait for one there. */
export const picture = () => new Promise<void>(r => { requestAnimationFrame(() => r()); setTimeout(r, 250) })
const turns: (() => void)[] = []
const next = () => {
  // Without pictures there is nothing to hold up, and a quarter of a second for each would be long.
  if (document.hidden) { for (const go of turns.splice(0)) go(); return }
  const go = turns.shift()!; if (turns.length) void picture().then(next); go()
}
/** A picture for one piece of work alone: whoever else waits here has the one after it. Two pieces that fit into a picture each do not fit into one together. */
export const turn = () => new Promise<void>(r => { if (turns.push(r) === 1) void picture().then(next) })
/** Once the next picture is on its way to the screen: the page is laid out by then, and asking where something lies costs nothing. */
export const painted = () => picture().then(() => new Promise<void>(r => { setTimeout(r, 0) }))

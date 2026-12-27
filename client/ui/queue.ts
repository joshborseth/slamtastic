/** The search for a ranked match, wherever one is meanwhile: how long it has gone on, and how many are there. */
import type { App } from '../app.ts'
import { PATIENT, QUEUES } from '../../shared/modes.ts'
import { h, write } from './kit.ts'

export const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s)) % 60).padStart(2, '0')}`
/** Who is there, and how long it will still take, when the server can say. With enough people but no match yet it says what is still looked for:
 *  a party of three or four is kept for another party at first (`PATIENT`), and after that both sides have to come out even. */
export function found(app: App) {
  const q = app.queue!, late = (performance.now() - q.since) / 1000
  if (q.waiting >= q.size) return (app.lobby?.people.length ?? 1) > 2 && late < PATIENT ? 'Looking for a party to face yours' : late > 4 ? 'Making even teams' : `${q.size} of ${q.size} found`
  return `${q.waiting} of ${q.size} found${q.guess === null ? '' : q.guess < 45 ? '. Less than a minute' : `. About ${Math.round(q.guess / 60)} min`}`
}
export class Searching {
  readonly root = h('div', { class: 'searching', hidden: true, role: 'status' }); private time = h('b'); private text = h('span')
  constructor(private app: App) { this.root.append(h('i'), this.time, this.text) }
  /** It stands on every page but the one that says so itself. */
  frame() {
    const q = this.app.queue, on = !!q && this.app.at !== 'home'
    this.root.hidden = !on; if (!q || !on) return
    write(this.time, clock((performance.now() - q.since) / 1000)); write(this.text, `Ranked ${QUEUES[q.queue].name}. ${found(this.app)}`)
  }
}

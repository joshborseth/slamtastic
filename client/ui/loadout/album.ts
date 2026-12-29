/** The pictures of a class: guns in their paint, parts, perks, wildcards and what one throws. A page hands them out one by one, and the gun room draws them all in one go. */
import type { App } from '../../app.ts'
import * as L from '../../../shared/layout.ts'
import { gunSide } from '../classcard.ts'
import { icon } from '../icons.ts'
import { h } from '../kit.ts'
import type { Photo } from '../stage.ts'
import type { Thing } from './slots.ts'

type What = Photo extends infer P ? (P extends { canvas: unknown } ? Omit<P, 'canvas'> : never) : never
export class Album {
  private due: Photo[] = []
  /** `flat` is over a match, where there is no gun room: then all of it is drawn in one colour. */
  constructor(private app: App, readonly flat: boolean) {}
  private photo(what: What) { const canvas = h('canvas'); this.due.push({ canvas, ...what } as Photo); return canvas }
  /** The outline of it stands there until the gun itself has been drawn. */
  gun(gun: number, kit: number) { return h('i', { class: `photo ${gun === L.SIDEARM ? 'short' : ''}` }, gunSide(gun), !this.flat && this.photo({ is: 'gun', gun, kit })) }
  paint(gun: number) { return this.photo({ is: 'paint', gun }) }
  of(t: Thing) {
    if (t.gun !== undefined) return this.gun(t.gun, t.arm?.kit ?? 0)
    if (t.shot) return this.flat ? icon('part', t.shot.slot) : this.photo({ is: 'part', ...t.shot })
    return t.pic ? icon(...t.pic) : null
  }
  /** Asks for everything handed out since the last time. What is on no page any more is forgotten. */
  show() { const all = this.due; this.due = []; if (this.flat) this.app.stage.clear(); else this.app.stage.photos(all) }
}

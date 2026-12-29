/** The ten points: a cell for each, with a picture of what it went into. What one looks at lights up, and what one is about to take blinks. */
import { cost, POINTS, type Load } from '../../../shared/classes.ts'
import * as L from '../../../shared/layout.ts'
import { pieces, same, type Piece } from '../../../shared/pieces.ts'
import { gunSide } from '../classcard.ts'
import { icon } from '../icons.ts'
import { h } from '../kit.ts'
import type { IconKind } from './slots.ts'

const art = (l: Load, p: Piece): [IconKind, number] => (p.kind === 'gun' ? ['gun', 0] : p.kind === 'second' ? ['gun', l.second === L.SIDEARM ? 1 : 0] : p.kind === 'part2' ? ['part', p.i] : p.kind === 'lethal' ? ['lethal', l.lethal] : p.kind === 'tac' ? ['tac', l.tac] : [p.kind, p.i])
export const pieceIcon = (l: Load, p: Piece) => (p.kind === 'gun' && l.gun === L.BENNY ? gunSide(L.BENNY) : icon(...art(l, p)))
export class Points {
  readonly root = h('div', { class: 'points' }); private ten = h('div', { class: 'ten' }); private said = h('b')
  constructor() { this.root.append(this.ten, this.said) }
  /** `would` is what the class would be with the thing one looks at, `lit` the point one looks at. */
  show(l: Load, would: Load | null = null, lit: Piece | null = null) {
    const now = pieces(l), then = would ? pieces(would) : now, n = would ? cost(would) : now.length, much = Math.max(POINTS, n), gone = would ? now.filter(p => !then.some(q => same(p, q))) : []
    this.ten.replaceChildren(...Array.from({ length: much }, (_, i) => {
      const p = now[i], cls = p ? `${lit && same(p, lit) ? 'lit' : ''} ${n < now.length && gone.some(q => same(p, q)) ? 'less' : ''}` : i < n ? `next ${n > POINTS ? 'much' : ''}` : 'free'
      return h('s', { class: cls }, p ? pieceIcon(l, p) : null)
    }))
    this.said.textContent = `${n}`; this.said.classList.toggle('much', n > POINTS); this.root.setAttribute('aria-label', `${now.length} of ${POINTS} points`)
  }
}

/** Rounds on their way: the streak, the mark they leave, and where they come out again of whatever they went through. */
import type { Game } from '../game.ts'
import { BENNY } from '../../shared/layout.ts'
import { BREAKER, clamp, V } from './util.ts'

const UP = new V(0, 1, 0)
/** Farther than any gun gets through something soft, in metres. */
const DEEP = 0.6

export class Rounds {
  /** What the last round of each seat met last. */
  private met: { at: V; v: number }[] = []
  constructor(private g: Pick<Game, 'cast' | 'fx' | 'map' | 'replay' | 'rules' | 'sound' | 'view'>) {}
  /** What a round of `who` meets, in the order the rules tell it: `first` is the shot itself. After it come the other pellets of a load, or what the same bullet meets
   *  behind something it went through. `n` is nothing when it met a body. */
  fly(first: boolean, who: number, gun: number, v: number, muzzle: V, at: V, n: V, foe: boolean, mine: boolean) {
    const { fx, replay, view, sound } = this.g, last = first || gun === BREAKER ? undefined : this.met[who]
    // Only what lies straight on from there: news of a shot can be late when that of its end is not.
    const was = last && at.clone().sub(last.at).angleTo(last.at.clone().sub(muzzle)) < 0.4 ? last : undefined, from = was?.at ?? muzzle, far = from.distanceTo(at), way = at.clone().sub(from).normalize()
    this.met[who] = { at, v }
    if (was) this.out(was.v, was.at, way, far, gun)
    if (mine || !replay.quiet) fx.tracer(from, at, gun, foe, mine)
    this.land(v, at, n, way, gun, first)
    if (mine || !foe || !(first || was)) return
    const eye = view.camera.position, k = clamp(eye.clone().sub(from).dot(way), 0, far), near = from.clone().addScaledVector(way, k), d = near.distanceTo(eye)
    if (k > (was ? 0.3 : 2)) { sound.bullet(near, d); if (d < 1.8) fx.whip(near, way) }
  }
  /** The far side of a board has a hole too, and its dust flies on with the bullet: whoever stands behind it sees where they are shot from. */
  private out(v: number, at: V, way: V, far: number, gun: number) {
    const { rules, fx, cast } = this.g, mat = rules.matOf(v, at); if (!mat) return
    const deep = Math.min(DEEP, far - 0.01), back = way.clone().negate(), n = new V(), t = cast(at.clone().addScaledVector(way, deep), back, deep, n); if (t >= deep - 0.004) return
    // As if it had come from out there and bounced: what flies off a hit goes the way of the bounce.
    fx.impact(at.clone().addScaledVector(way, deep - t), n, mat, way.clone().addScaledVector(n, -2 * way.dot(n)), gun, rules.tintOf(v))
  }
  /** `loud` is false for what the first hit of the same shot already says to the ear. */
  private land(v: number, at: V, n: V, way: V, gun: number, loud: boolean) {
    const { rules, fx, sound, map } = this.g, mat = rules.matOf(v, at), w = map.water
    if (!mat || n.lengthSq() < 0.5) return
    // What lies under water is not hit: the round breaks the surface on its way there.
    if (w !== undefined && at.y < w - 0.02 && way.y < 0) { const top = at.clone().addScaledVector(way, (w - at.y) / way.y); fx.impact(top, UP, 'water', way, gun); if (loud) sound.wall('water', top); return }
    // What Benny hits is told by the blast.
    if (gun === BENNY) return
    fx.impact(at, n, mat, way, gun, rules.tintOf(v)); if (loud) sound.wall(mat, at)
  }
}

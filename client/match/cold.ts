/** In the cold one sees them breathe: a small cloud before each face nearby, sooner after a run. Ours is left out, it would hang before the sights. */
import type { Game } from '../game.ts'
import { V } from './util.ts'

const FAR = 24, at = new V(), way = new V()

export class Cold {
  private wait = new Map<number, number>()
  constructor(private g: Game) {}
  frame(dt: number) {
    const { people, view, fx } = this.g, eye = view.camera.position
    for (const o of people.rest) {
      if (!o.seen || o.man.dead || !o.man.root.visible || o.at.distanceTo(eye) > FAR) continue
      const left = (this.wait.get(o.seat) ?? Math.random() * 3) - dt * (1 + Math.min(1, Math.hypot(o.seen.vx, o.seen.vz) / 6)); this.wait.set(o.seat, left)
      if (left > 0) continue
      this.wait.set(o.seat, 2.7 + Math.random() * 0.8)
      way.set(-Math.sin(o.yaw), -0.12, -Math.cos(o.yaw)); fx.breath(at.copy(o.at).addScaledVector(way, 0.2).setY(o.at.y + o.seen.h - 0.2), way)
    }
  }
}

/** What each seat hears after a step, taken straight out of the rules' memory: packing it for eight lines and unpacking it again would take longer than the match itself. */
import * as L from '../../shared/layout.ts'
import type { Happening, Seen, Snapshot, Thrown } from '../../shared/net.ts'
import type { Recorded } from '../../shared/sim.ts'

const P = L.Player, W = L.PlayerWords
export function* heard({ match, players: u, nades: pr }: Recorded, events: Happening[]): Generator<[number, Snapshot]> {
  const f = new Float32Array(u.buffer, u.byteOffset, u.length), q = new Float32Array(pr.buffer, pr.byteOffset, pr.length), nades: Thrown[] = [], seen: Seen[] = []
  for (let i = 0; i < 8; i++) {
    const o = i * W, main = u[o + P.slot] === 0
    if (u[o + P.active]) seen.push({
      seat: i, alive: !!u[o + P.alive], ground: !!u[o + P.ground], slide: f[o + P.slide_t] > 0, stunned: f[o + P.stun_t] > 0, carry: !!u[o + P.carry], work: f[o + P.work] > 0, safe: f[o + P.safe_t] > 0, dummy: !!u[o + P.dummy], team: u[o + P.team], hush: !!(u[o + P.perks] & L.PK_SILENT), flat: f[o + P.sprint] > 1, tac: f[o + P.tac_t] > 0, stim: false, climb: f[o + P.mantle_t] > 0, cook: false, other: false,
      x: f[o], y: f[o + 1], z: f[o + 2], vx: f[o + P.vx], vy: f[o + P.vy], vz: f[o + P.vz], yaw: f[o + P.yaw] + f[o + P.kick_y], pitch: f[o + P.pitch], h: f[o + P.height], ads: f[o + P.ads], sprint: Math.min(1, f[o + P.sprint]), reload: f[o + P.reload_t] > 0 ? 0.5 : -1, melee: -1, nade: -1, swap: -1, gun: u[o + (main ? P.main : P.second)], hp: Math.ceil(f[o + P.hp]), kit: u[o + (main ? P.kit : P.kit_b)],
      kills: u[o + P.kills], deaths: u[o + P.deaths], assists: u[o + P.assists], score: u[o + P.score], spawn: f[o + P.spawn_t], objA: u[o + P.obj_a], objB: u[o + P.obj_b],
    })
  }
  for (let o = 0, k = 0; o < pr.length; o += L.ProjWords, k++) if (pr[o]) { const kind = pr[o + L.Proj.kind]; nades.push({ k, kind, x: q[o + L.Proj.x], y: q[o + L.Proj.y], z: q[o + L.Proj.z], vx: q[o + L.Proj.vx], vy: q[o + L.Proj.vy], vz: q[o + L.Proj.vz], left: kind === L.T_CLOUD ? q[o + L.Proj.t] : 0 }) }
  for (const o of seen) { const at = o.seat * W; yield [o.seat, { tick: match[L.Match.tick], ack: u[at + P.seq], queued: 0, owed: 0, own: u.slice(at, at + W), match, seen, events, nades }] }
}

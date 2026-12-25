/** Takes the pictures of the maps and modes that the menus show, with the game itself, and writes them to public/ui.
 *  Needs the lab pages served (`bun tools/build.ts lab`, then the server). Runs as steps of the shooting script, in a page of that server.
 *  ONLY="map/drydock mode/1" takes some of them. LOOK=1 INTO=dir leaves small jpgs there instead. */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const V = { cloth: '#2f4d5f', vest: '#22262a', gear: '#22262a', patch: 0 }, R = { cloth: '#5a2a24', vest: '#22262a', gear: '#22262a', patch: 1 }
/** People as they look on posters. */
const BLUE = [
  { ...V, face: 1, head: 1, kit: 1, pack: 0, camo: 1, cloth: '#4c5a45', vest: '#3b4149', gun: '#3b4149', gunCamo: 18 }, { ...V, face: 5, build: 0.8, head: 2, mask: 1, kit: 2, pack: 1, camo: 4, gunCamo: 11 },
  { ...V, face: 6, build: 0.35, head: 5, mask: 4, kit: 0, pack: 2, camo: 2, cloth: '#5b5f45', vest: '#6d6248', gunCamo: 10 }, { ...V, face: 8, build: 0.6, head: 8, kit: 3, pack: 0, camo: 8, gunCamo: 13 },
]
const RED = [{ ...R, face: 11, build: 0.8, head: 3, mask: 5, kit: 2, pack: 1, camo: 4, gunCamo: 9 }, { ...R, face: 12, build: 0.4, head: 7, mask: 2, kit: 1, pack: 2, camo: 3, cloth: '#3a3d40', gunCamo: 14 }]
/** Someone in the picture: metres ahead of the camera and to its right, `up` from the ground or `high` above zero, `turn` away from facing the camera. */
const man = (side, look, gun, ahead, right, turn = 0, doing = {}, up = 0) => ({ side, look, gun, ahead, right, turn, doing, up })
const run = { forward: 6.4, sprint: 1 }, aim = { ads: 1 }, fly = { ground: false, jet: true, up: 3 }
/** Eye, what it looks at, how wide. `wait` is how many sixtieths of a second go by first. `size` is the picture's, and maps get a small one as well. */
const PICTURES = {
  front: { map: 'front' },
  'map/stormbreak': { map: 'stormbreak', cam: [-26, 9.5, -19, 6, 6.5, 4], fov: 72 },
  'map/stormbreak_night': { map: 'stormbreak_night', cam: [-6, 4.1, 5.4, 3, 5, -7], fov: 74, wait: 260 },
  'map/drydock': { map: 'drydock', cam: [-31, 13, 20, 0, 3.4, -2], fov: 74 },
  'map/drydock_storm': { map: 'drydock_storm', cam: [22, 6, 2, -6, 4.4, -3], fov: 78 },
  'map/foundry': { map: 'foundry', cam: [31, 12, 18, 0, 5, -2], fov: 74 },
  'map/foundry_night': { map: 'foundry_night', cam: [-31, 13, 18, 0, 4, -2], fov: 74 },
  'map/range': { map: 'range', cam: [41, 9.5, 13, 5, 9.5, -34], fov: 74 },
  'mode/quick': { map: 'stormbreak', cam: [13.6, 7.9, 19.2, 1, 8, 17.6], fov: 60, size: [1080, 1080], focus: 3.3, men: [man(0, 0, 0, 3.2, 0.1, 0.1, run), man(0, 2, 1, 5, -1.5, -0.15, run), man(0, 1, 6, 5.4, 1.6, 0.2, { ...fly, ads: 1 }, 1.7)] },
  'mode/0': { map: 'drydock', cam: [21, 1.3, 9, 12, 2, 3], fov: 58, size: [900, 1080], focus: 3.2, men: [man(0, 1, 6, 3, -0.35, 2.4, aim), man(0, 3, 0, 4.6, 0.9, 2.7, aim)], fire: [0] },
  'mode/1': { map: 'foundry_night', cam: [12.6, 1.2, 1.6, 6, 0.5, -0.2], fov: 58, size: [900, 1080], focus: 2.8, bomb: [2.35, 0.1], men: [man(1, 0, 3, 2.9, -0.3, 0.7, { work: true, h: 1.2 }), man(1, 1, 5, 4.6, 0.8, 0.4, aim)] },
  'mode/2': { map: 'drydock', cam: [16.4, 3.4, 0.6, 21.8, 4.7, -5.3], fov: 60, size: [900, 1080], focus: 4.4, ring: [23.2, 5.4, -5.2], men: [{ ...man(0, 2, 0, 4.4, -0.1, 2.5, { ...fly, carry: true }), high: 3.5 }] },
  'mode/3': { map: 'range', cam: [1.2, 1.5, 7, 0, 2, -4], fov: 58, size: [900, 1080], focus: 2.6, men: [man(0, 0, 2, 2.6, -0.1, 2.5, aim)] },
  'mode/4': { map: 'stormbreak', cam: [4.6, 3.6, -9.2, -2, 3.7, 0], fov: 60, size: [900, 1080], focus: 3.9, men: [man(0, 0, 0, 2.7, -0.5, 2.75, aim), man(0, 1, 6, 3.35, 0.64, -2.8, aim), man(1, 0, 1, 5.9, 0.02, 0.06, aim), man(1, 1, 5, 7.6, 0.5, 0.1, run)], fire: [0, 2] },
  'mode/duel': { map: 'foundry', cam: [-28.4, 1.1, 5, -20, 1.9, 3], fov: 58, size: [1080, 1080], focus: 3.2, men: [man(0, 0, 0, 3.1, -0.62, 1.7, aim), man(1, 0, 6, 5.2, 0.7, -1.1, aim)] },
  'mode/squad': { map: 'foundry', cam: [28.4, 1, 5, 20, 2, 3], fov: 64, size: [1080, 1080], focus: 3.6, men: [man(0, 0, 0, 3.4, -0.4, 0.1, { forward: 1.6 }), man(0, 1, 6, 4.2, 0.95, -0.1, { forward: 1.6 }), man(0, 2, 1, 4.9, -1.75, 0.2, { forward: 1.6 }), man(0, 3, 3, 6.4, 0.45, -0.1, { forward: 1.6 })] },
}

/** In the page: the gun room without people, as the front page sees it. It stands there until the live one can be drawn. */
function empty() { const { app } = window; document.querySelector('.ui').style.opacity = 0; for (const m of [app.stage.hero, ...app.stage.squad]) { m.here = false; m.man.root.visible = false } }
/** In the page: sets it up and lets a second and a half pass, so cloth hangs, people are in stride and jets burn. */
async function pose(s, looks) {
  const { lab } = window, { THREE, V, view, fx, things } = lab, ours = things.OURS, theirs = things.THEIRS, list = [], extra = []
  lab.look(s.cam, s.fov); view.setQuality('cinematic'); view.look.focus = s.focus ?? 0
  const eye = view.camera.position, ahead = new V(s.cam[3] - s.cam[0], 0, s.cam[5] - s.cam[2]).normalize(), right = new V(-ahead.z, 0, ahead.x)
  const spot = (a, r, up = 0) => { const p = eye.clone().addScaledVector(ahead, a).addScaledVector(right, r); p.y += 0.7; const h = lab.hit(p.toArray(), [p.x, p.y - 9, p.z]); return h.at.add(new V(0, up, 0)) }
  for (const m of s.men ?? []) {
    const look = { ...lab.plain(), ...looks[m.side][m.look] }, man = new lab.Soldier(look), at = spot(m.ahead, m.right, m.up); at.y = m.high ?? at.y
    man.team = (m.side ? theirs : ours).clone(); man.root.position.copy(at); man.root.rotation.y = Math.atan2(at.x - eye.x, at.z - eye.z) + m.turn
    Object.assign(man.doing, m.doing, { gun: m.gun }); await man.arm(m.gun, look); await man.wear(look); list.push([man, m]); extra.push(man.root)
    if (m.doing.carry) { const c = things.core(); extra.push(c); c.userData.of = man }
  }
  if (s.bomb) { const b = new things.Bomb(); b.position.copy(spot(...s.bomb)); b.show(-1, 0.9); extra.push(b) }
  let ring = null
  if (s.ring) { ring = new things.Ring(1.6, theirs); ring.group.position.set(...s.ring); extra.push(ring.group) }
  lab.put(...extra); await view.warm(); fx.clear()
  const a = new V(), b = new V()
  const all = s.wait ?? 100, draw = view.draw
  for (let i = 0; i < all; i++) {
    const last = all - i
    // Only what the picture still remembers is drawn: without a graphics card a hundred frames take ten minutes.
    view.draw = last > 14 ? () => {} : draw
    for (const [k, [man, m]] of list.entries()) {
      if ((s.fire ?? []).includes(k) && (last === 2 || last === 14 || last === 26)) { man.doing.shot = 0; man.root.updateMatrixWorld(true); man.muzzle(a); b.set(0, 0, -1).applyQuaternion(man.root.quaternion); fx.shot(a, b, m.gun); fx.tracer(a, a.clone().addScaledVector(b, 40), m.gun) } else man.doing.shot += 1 / 60
      man.update(1 / 60, eye); man.root.updateMatrixWorld(true)
      if (m.doing.jet) for (const n of [0, 1]) fx.thrust(man.nozzle(n, a), b.set(Math.sin(man.root.rotation.y) * 0.25, -1, Math.cos(man.root.rotation.y) * 0.25).normalize(), m.side ? theirs : ours, 1 / 60)
    }
    for (const c of extra) if (c.userData.of) c.userData.of.hand(c.position)
    ring?.update(1 / 60); lab.tick(1 / 60)
  }
}

export default [{ run: async p => {
  const base = p.url().split('/').slice(0, 3).join('/'), only = process.env.ONLY?.split(' '), look = process.env.LOOK, dir = `${tmpdir()}/pictures-${process.pid}`, root = new URL('../public/ui/', import.meta.url).pathname
  // Without a graphics card one picture takes minutes.
  p.setDefaultTimeout(400000); mkdirSync(dir, { recursive: true }); mkdirSync(`${root}map`, { recursive: true }); mkdirSync(`${root}mode`, { recursive: true })
  for (const [name, s] of Object.entries(PICTURES)) {
    if ((only && !only.includes(name)) || !existsSync(`${root}../maps/${s.map}.light`)) continue
    const [w, h] = s.size ?? [1920, 1080], raw = `${dir}/raw.png`
    await p.setViewportSize({ width: w, height: h }); await p.goto(name === 'front' ? base : `${base}/fx.html?map=${s.map}`); await p.waitForFunction(() => window.ready, null, { timeout: 120000 })
    if (name === 'front') { await p.waitForTimeout(9000); await p.evaluate(empty); await p.waitForTimeout(800) } else await p.evaluate(([f, s, looks]) => (0, eval)(`(${f})`)(s, looks), [`${pose}`, s, [BLUE, RED]])
    await p.screenshot({ path: raw })
    const make = (to, wide, q) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-vf', `scale=${wide}:-2:flags=lanczos`, ...(to.endsWith('.webp') ? ['-c:v', 'libwebp', '-quality', `${q}`, '-compression_level', '6'] : ['-q:v', '3']), to])
    if (look) { make(`${process.env.INTO}/${name.replace('/', '-')}.jpg`, 640, 0); continue }
    make(`${root}${name}.webp`, name === 'front' ? 1280 : name.startsWith('map') ? w : Math.round(w * 0.8), 76)
    if (name.startsWith('map')) make(`${root}${name}-s.webp`, 480, 78)
  }
  rmSync(dir, { recursive: true, force: true })
} }]

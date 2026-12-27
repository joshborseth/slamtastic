/** Smoke that stands: it runs out from where it was thrown, round corners and through doors but never through a wall, and hides whatever is behind it. How thick it is anywhere is worked out from the walls alone, so everybody sees the same cloud, whatever their settings are. */
import * as THREE from 'three'
import * as L from '../../../shared/layout.ts'
import type { Cast } from '../soldier.ts'
import { AIRY, DEEP, NO_SUN } from '../air.ts'
import { airUniforms, HEAD } from './air.ts'
import { CELL, DOWN, EDGE, fogs, LOW, MANY, NX, NY, NZ, ROUGH, THICK, UP, VEIL } from './veil.ts'

const V = THREE.Vector3, ALL = NX * NY * NZ, R = L.SMOKE_WIDE, HIGH = NX * NY, CELLS = [1, -1, NX, -NX, HIGH, -HIGH]
/** Cells looked at in one frame, at least and at most, and into how many steps the way of smoke is sorted. */
const LEAST = 80, WORK = 180, STEPS = 64
/** So much further than its edge a cloud is known at any time, or the edge would show where it ends: as far as billows push it out, and the cells beside that which the card reads along. */
const AHEAD = 0.4, SOON = 0.03
/** Seconds until it stands, and in which it goes. */
const RISES = 1.1, GOES = 1.5

/** Billows, small and smaller, that repeat without a seam. The dice are the same for everybody. */
function billows() {
  const N = 32, d = new Uint8Array(N * N * N * 2); let seed = 7; const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const [c, cells] of [4, 8].entries()) {
    const at = Float32Array.from({ length: cells ** 3 * 3 }, dice), size = N / cells
    for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const px = x / size, py = y / size, pz = z / size; let near = 9
      for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const cx = Math.floor(px) + i, cy = Math.floor(py) + j, cz = Math.floor(pz) + k, o = (((cz + cells) % cells) * cells * cells + ((cy + cells) % cells) * cells + ((cx + cells) % cells)) * 3
        near = Math.min(near, (cx + at[o] - px) ** 2 + (cy + at[o + 1] - py) ** 2 + (cz + at[o + 2] - pz) ** 2)
      }
      d[(z * N * N + y * N + x) * 2 + c] = 255 * Math.max(0, 1 - Math.sqrt(near))
    }
  }
  return box(d, N, N, N, true)
}
function box(d: Uint8Array<ArrayBuffer>, x: number, y: number, z: number, repeat = false) {
  const t = new THREE.Data3DTexture(d, x, y, z); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1
  if (repeat) t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping
  t.needsUpdate = true; return t
}
let puffs: THREE.Data3DTexture | undefined

const FRAGMENT = /* glsl */ `
  ${HEAD}
  ${DEEP}
  uniform highp sampler3D uPuffs; uniform highp sampler2DShadow uShadow; uniform mat4 uToSun; varying vec3 vP; flat varying int vCloud;
  // Every cloud on the way is walked through at once: the ones this way meets are bits, from the first to the last of them. A list of them would cost more than the smoke.
  int met = 0, first = 99, last = - 1;
  float billow( vec3 p ) {
    p.y -= uNow * 0.16; return ( textureLod( uPuffs, p * 0.21, 0.0 ).r * 0.62 + textureLod( uPuffs, p * 0.47 + vec3( uNow * 0.013, 0.31, 0.0 ), 0.0 ).g * 0.38 ) * 1.7 - 0.95;
  }
  // How thick it is at a place, and how deep inside a cloud that is (below 0 outside). Only the edge is torn into billows, never the middle, and nobody sees them in what only lends shade.
  vec2 thick( vec3 p, bool torn ) {
    float sum = 0.0, deep = - 9.0, n = 9.0;
    for ( int i = first; i <= last; i ++ ) {
      if ( ( ( met >> i ) & 1 ) == 0 ) continue;
      vec2 v = inFog( p, i ); vec4 now = uFogNow[ i ]; float rim = now.x - v.g; deep = max( deep, rim ); if ( v.r <= 0.0 || rim < - 0.6 * now.w ) continue;
      if ( torn && rim < ${EDGE.toFixed(3)} + now.w ) { if ( n > 8.0 ) n = billow( p ); rim += n * now.w; }
      sum += v.r * smoothstep( 0.0, ${EDGE.toFixed(3)}, rim ) * now.y;
      // Where one of them is solid the others add nothing.
      if ( sum > 0.98 ) return vec2( 1.0, deep );
    }
    return vec2( sum, deep );
  }
  void main() {
    vec3 ray = vP - cameraPosition; float whole = length( ray ), wall = behind() / metres( gl_FragCoord.z ) * whole, t = 1e3, end = 0.0, many = 0.0; ray /= whole; bool other = false;
    // The first of them draws the whole pixel, the others leave it alone. They say so behind the loop: with a discard inside it Microsoft's compiler gives up ("invalid access of unbound variable"), and Chrome on Windows then takes all 3D away.
    for ( int i = 0; i < uFogs; i ++ ) {
      vec2 part = roundOf( cameraPosition, ray * 200.0, i ) * 200.0; if ( part.y <= part.x || part.x >= wall ) continue;
      if ( met == 0 ) { if ( i != vCloud ) { other = true; break; } first = i; } met |= 1 << i; last = i; many ++; t = min( t, part.x ); end = max( end, part.y );
    }
    end = min( end, wall ); if ( other || end <= t ) discard;
    // The steps begin at a different place in every pixel and every picture, or the edge would show them as shells. The shorter they are the less grain that leaves, which matters where smoke begins and not inside it. Many clouds at once are walked through in longer ones, or they would cost too much.
    float slip = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) + uNow * 37.1 ), clear = 1.0, mid = 0.0, deep = 0.0, pace = clamp( 0.16 + t * 0.007, 0.2, 0.3 ) + clamp( many * 0.05 - 0.1, 0.0, 0.15 );
    for ( int i = 0; i < 48; i ++ ) {
      float w = min( pace, end - t ); if ( w <= 0.0 ) break;
      float at = t + w * slip; vec2 here = thick( cameraPosition + ray * at, true ); float d = here.x;
      if ( d > 0.0 ) { float a = clear * ( 1.0 - exp( - ${THICK.toFixed(3)} * d * w ) ); mid += a * at; deep += a * here.y; clear -= a; if ( clear < 0.012 ) break; }
      t += w; if ( d > 0.5 ) pace *= 1.4;
    }
    float k = 1.0 - clear; if ( k < 0.004 ) discard; vec3 p = cameraPosition + ray * ( mid / k );
    // Hollows between the billows are dark, and so is it deep inside.
    float hollow = mix( 1.0, 0.42, smoothstep( - 0.12, 0.2, deep / k ) );
    float toSun = thick( p + uSun * 0.3, true ).x * 0.4 + thick( p + uSun * 1.1, false ).x * 1.6, toSky = thick( p + vec3( 0.0, 0.7, 0.0 ), false ).x * 1.3;
    vec4 s = uToSun * vec4( p + uSun * 0.25, 1.0 ); float sun = s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 ? texture( uShadow, vec3( s.xy, min( s.z, 0.9999 ) ) ) : 1.0;
    vec3 mean, lean, tint, way; skyAt( p, mean, lean ); flaresAt( p, tint, way );
    vec3 light = uGlow * sun * ( 0.1 + 0.95 * exp( - toSun * 1.6 ) ) * hollow + mean * ( 0.35 + 0.8 * exp( - toSky * 1.1 ) ) * hollow + tint * 0.8;
    vec3 c = vec3( 0.6, 0.61, 0.62 ) * light; float haze = hazeAt( p, cameraPosition ); if ( haze > 0.002 ) c = mix( c, airColor( ray ), haze );
    // Nothing shines through the middle of it.
    k = min( 1.0, k * 1.013 ); gl_FragColor = vec4( c * k, k );
  }`

/** One of them. `open` says which cells the smoke has reached, `far` how long its way there was, and `from` the last place on it that it had to go round. */
type Cloud = { name: number; at: THREE.Vector3; first: THREE.Vector3; room: number; age: number; seen: boolean; gone: number; open: Uint8Array; far: Float32Array; from: Int16Array; queue: number[][]; next: number; told: boolean }
/** The first cloud ever, never let go. Once the last thing of a kind is gone, the browser throws away what it has compiled for that kind: the cloud behind the loading screen would be for nothing, and the first smoke of a match take twenty times as long. */
let kept: Cloud | undefined
export class Clouds {
  readonly mesh: THREE.Mesh
  private list: Cloud[] = []; private data = new Uint8Array(ALL * MANY * 2); private fog: THREE.Data3DTexture; /** Room for `write`: a cloud that spreads is written down in every picture. */ private near = new Float32Array(ALL); private was = new Float32Array(ALL)
  private none = new V(); private a = new V(); private b = new V(); private d = new V()
  /** Films look through it a little, or nobody would see what they are about. */
  thin = 1
  private sun = { uShadow: { value: NO_SUN as THREE.Texture }, uToSun: { value: new THREE.Matrix4() } }
  constructor(private cast: Cast) {
    for (let i = 1; i < this.data.length; i += 2) this.data[i] = 255
    this.fog = box(this.data, NX, NY, NZ * MANY); fogs.uFog.value = this.fog; puffs ??= billows()
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(2, 2, 2); g.index = b.index; g.setAttribute('position', b.attributes.position); g.instanceCount = 0
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      // Seen from inside as well, so it is the far side of the box that is drawn.
      side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...airUniforms, ...this.sun, uPuffs: { value: puffs } },
      vertexShader: /* glsl */ `${VEIL} varying vec3 vP; flat varying int vCloud;
        void main() { vCloud = gl_InstanceID; vP = uFogAt[ vCloud ].xyz + vec3( ${(NX - 1) / 2 * CELL}, ${(LOW * CELL).toFixed(3)}, ${(NZ - 1) / 2 * CELL} ) + position * FOG_WIDE; gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 ); }`,
      fragmentShader: FRAGMENT,
    }))
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = this.mesh.matrixWorldAutoUpdate = false; this.mesh.renderOrder = 7; this.mesh.layers.set(AIRY); this.mesh.visible = false
  }
  /** The sun, whose shadows fall on smoke that stands half in the shade of a house. */
  light: THREE.DirectionalLight | null = null
  /** One that stands. Told in every frame, with the seconds it has `left`. */
  stand(name: number, at: THREE.Vector3, left: number) {
    const age = L.SMOKE_TIME - left; let c = this.list.find(x => x.name === name && x.at.distanceToSquared(at) < 0.04)
    if (!c) {
      const room = Array.from({ length: MANY }, (_, i) => i).find(i => this.list.every(x => x.room !== i)); if (room === undefined) return
      this.list.push((c = this.begin(name, at, room, age)))
    }
    c.told = c.seen = true; c.gone = 0; if (Math.abs(c.age - age) > 0.4) c.age = age
  }
  private begin(name: number, at: THREE.Vector3, room: number, age: number): Cloud {
    // One that goes off in the air sinks to the floor.
    const drop = this.cast(this.a.copy(at), this.d.set(0, -1, 0), 4, this.none), low = at.y - (drop < 4 ? drop : 0.07) + CELL / 2
    // `gone` has a fraction from the start: were it a whole number at first, the browser would throw away all it has compiled for clouds as soon as one is let go, and the first smoke of a match would be the slow one again.
    const c: Cloud = { name, at: at.clone(), first: new V(at.x - (NX - 1) / 2 * CELL, low - LOW * CELL, at.z - (NZ - 1) / 2 * CELL), room, age, seen: true, gone: 0.001, open: new Uint8Array(ALL), far: new Float32Array(ALL).fill(9), from: new Int16Array(ALL).fill(-1), queue: Array.from({ length: STEPS + 1 }, () => []), next: 0, told: true }; kept ??= c
    for (const x of [0, 1]) for (const z of [0, 1]) this.reach(c, (NZ / 2 - 1 + z) * HIGH + LOW * NX + NX / 2 - 1 + x, -1)
    return c
  }
  private place(c: Cloud, i: number, out: THREE.Vector3) { return i < 0 ? out.set(c.first.x + (NX - 1) / 2 * CELL, c.first.y + LOW * CELL, c.first.z + (NZ - 1) / 2 * CELL) : out.set(c.first.x + (i % NX) * CELL, c.first.y + (Math.floor(i / NX) % NY) * CELL, c.first.z + Math.floor(i / HIGH) * CELL) }
  /** Whether smoke gets to cell `i` straight from the place `by`, and if that is a shorter way than it knew. */
  private reach(c: Cloud, i: number, by: number) {
    const a = this.place(c, by, this.a), b = this.place(c, i, this.b), d = this.d.copy(b).sub(a), y = d.y / (d.y > 0 ? UP : DOWN), far = (by < 0 ? 0 : c.far[by]) + Math.hypot(d.x, y, d.z) / R
    if (far > 1.2) return true
    if (far >= c.far[i] - 1e-4) return true
    const l = d.length(); if (l > 1e-4 && this.cast(a, d.multiplyScalar(1 / l), l + 0.02, this.none) < l + 0.02) return false
    c.far[i] = far; c.from[i] = by; c.queue[Math.min(STEPS, Math.floor(far / 1.2 * STEPS))].push(i); return true
  }
  /** Lets it run on, nearest cells first, and no further than it will be seen soon: all at once would hold up the picture. True when there was something to do. */
  private run(c: Cloud, work: number) {
    if (c.next > STEPS) return false
    // The first picture hardly shows it yet, and has the shot and the bang to work out besides.
    const front = c.age < SOON ? 0 : (this.now(c)[0] + AHEAD) / 1.2 * STEPS; let least = LEAST
    while (work > 0 && c.next <= STEPS && (least > 0 || c.next <= front)) {
      const q = c.queue[c.next], i = q.pop(); if (i === undefined) { c.next++; continue }
      if (c.open[i]) continue; c.open[i] = 1; work--; least--
      const x = i % NX, y = Math.floor(i / NX) % NY, z = Math.floor(i / HIGH)
      // The outermost cells stay empty, so no cloud touches the end of its room.
      for (let k = 0; k < 6; k++) { const to = i + CELLS[k]; if ((k < 2 ? x + CELLS[k] < 1 || x + CELLS[k] > NX - 2 : k < 4 ? y + (k === 2 ? 1 : -1) < 1 || y + (k === 2 ? 1 : -1) > NY - 2 : z + (k === 4 ? 1 : -1) < 1 || z + (k === 4 ? 1 : -1) > NZ - 2) || c.open[to]) continue; if (!this.reach(c, to, c.from[i])) this.reach(c, to, i) }
    }
    this.write(c); return true
  }
  /** Walls take the way of the cells beside them, so smoke lies flat against them. */
  private write(c: Cloud) {
    const { data, near, was } = this, { open, far } = c, o = c.room * ALL * 2
    for (let i = 0; i < ALL; i++) near[i] = open[i] ? far[i] : 9
    for (const s of [1, NX, HIGH]) { was.set(near); for (let i = s; i < ALL - s; i++) if (!open[i]) { const a = was[i - s], b = was[i + s]; if (a < near[i]) near[i] = a; if (b < near[i]) near[i] = b } }
    for (let i = 0, at = o; i < ALL; i++, at += 2) { data[at] = open[i] * 255; data[at + 1] = Math.min(255, near[i] / 1.3 * 255) }
    this.fog.needsUpdate = true
  }
  /** How far one that is `age` old has spread, how thick it still is, and how torn its edge. In the end it falls apart from outside. */
  private now(c: Cloud): [number, number, number] { const rise = Math.min(1, c.age / RISES), left = L.SMOKE_TIME - c.age, go = Math.min(1, Math.max(0, left / GOES)); return [(0.12 + 0.88 * (1 - (1 - rise) ** 3)) * (0.45 + 0.55 * go ** 0.7), Math.min(1, c.age * 5, go ** 1.5 * 3) * this.thin, ROUGH * (1 + 1.2 * (1 - go))] }
  /** How much of what is at `to` can be seen from `eye`, from 0 to 1. The middle of what the card draws. */
  through(eye: THREE.Vector3, to: THREE.Vector3) {
    let sum = 0; const way = this.d.copy(to).sub(eye), l = way.length(); if (!this.list.length || l < 1e-3) return 1; way.multiplyScalar(1 / l)
    for (const c of this.list) {
      const mid = this.place(c, -1, this.a), t = this.b.copy(mid).sub(eye).dot(way), [reach, k] = this.now(c); if (k <= 0) continue
      for (let s = Math.max(0.15, t - R * 1.2); s < Math.min(l, t + R * 1.2); s += 0.3) { const [air, far] = this.cell(c, this.b.copy(eye).addScaledVector(way, s)); if (air > 0) { const e = Math.min(1, Math.max(0, (reach - far) / EDGE)); sum += air * e * e * (3 - 2 * e) * k * 0.3 } }
    }
    return Math.exp(-THICK * sum)
  }
  /** What the card reads at a place: between the eight cells around it. */
  private cell(c: Cloud, p: THREE.Vector3): readonly [number, number] {
    const x = (p.x - c.first.x) / CELL, y = (p.y - c.first.y) / CELL, z = (p.z - c.first.z) / CELL; if (x < 0 || y < 0 || z < 0 || x > NX - 1 || y > NY - 1 || z > NZ - 1) return NOTHING
    const i = Math.min(NX - 2, Math.floor(x)), j = Math.min(NY - 2, Math.floor(y)), k = Math.min(NZ - 2, Math.floor(z)), o = c.room * ALL; let air = 0, far = 0
    for (let n = 0; n < 8; n++) { const w = Math.abs(1 - (n & 1) - (x - i)) * Math.abs(1 - ((n >> 1) & 1) - (y - j)) * Math.abs(1 - (n >> 2) - (z - k)), at = (o + (k + (n >> 2)) * HIGH + (j + ((n >> 1) & 1)) * NX + i + (n & 1)) * 2; air += w * this.data[at]; far += w * this.data[at + 1] }
    const e = Math.min(1, Math.max(0, (air / 255 - 0.1) / 0.4)); return [e * e * (3 - 2 * e), far / 255 * 1.3]
  }
  /** Those that stand, for the map: where, how wide and how thick. */
  *all(): Generator<{ at: THREE.Vector3; wide: number; k: number }> { for (const c of this.list) { const [reach, k] = this.now(c); yield { at: c.at, wide: R * Math.min(1, reach), k } } }
  clear() { this.list = []; this.mesh.visible = false; fogs.uFogs.value = 0 }
  update(dt: number) {
    let work = WORK; const { shadow } = this.light ?? {}; this.sun.uShadow.value = shadow?.map?.depthTexture ?? NO_SUN; if (shadow) this.sun.uToSun.value.copy(shadow.matrix); fogs.uFog.value = this.fog
    this.list = this.list.filter(c => { c.age += dt; if (!c.told) c.gone += dt; const lives = c.age < L.SMOKE_TIME && c.gone < 0.5; c.told = false; if (lives && work > 0 && this.run(c, work)) work -= WORK / 2; return lives })
    const at = fogs.uFogAt.value, now = fogs.uFogNow.value; this.list.forEach((c, i) => { const [reach, k, torn] = this.now(c); at.set([c.first.x, c.first.y, c.first.z, c.room], i * 4); now.set([reach, k, c.room, torn], i * 4) })
    fogs.uFogs.value = (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.list.length; this.mesh.visible = this.list.length > 0
  }
  dispose() { this.clear(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.fog.dispose(); if (fogs.uFog.value === this.fog) fogs.uFog.value = null }
}
const NOTHING = [0, 9] as const

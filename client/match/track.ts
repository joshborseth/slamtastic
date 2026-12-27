/** The track of the Range: a running surface with a strip of lights along its middle. The lights show our speed as we go over them, where a slide began and what became of it, and ahead of us the stretch in which the next one keeps the pace. */
import * as THREE from 'three'
import type { Beat, Said } from '../../shared/practice/rhythm.ts'
import { LAP, onTrack, TRACK, trackAt } from '../../shared/practice/yard.ts'
import { shared, surface } from '../gfx/materials.ts'

const CELL = 0.25, CELLS = Math.floor(LAP / CELL), STEPS = 420, WIDE = TRACK.half
/** What lies in a cell besides the speed. */
const MARK = { slide: 1, good: 2, early: 3, held: 4 } as const
/** Metres a second at the foot and at the top of the graph, and of a sprint and of slides in rhythm. */
const LOW = 4.6, HIGH = 8.6, SPRINT = 6.5, PACE = 7
/** Seconds after the wait in which the next slide is still on the beat. */
const WINDOW = 1.15

/** The texture is that of asphalt, dark and grey: so much paler is rubber. */
const PALE = 2.6
/** What one runs on: red rubber, a little darker where everybody runs. */
function rubber(ring: number[], idx: number[]) {
  const n = ring.length / 3, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), up = new Float32Array(n * 3), tint = new Float32Array(n * 3), g = new THREE.BufferGeometry(), c = new THREE.Color(0xd4562c)
  for (let i = 0; i < n; i++) { const o = i * 3, k = 0.94 + 0.1 * Math.sin(i * 0.61) * Math.sin(i * 0.173); pos.set([ring[o], 0.012, ring[o + 2]], o); uv.set([ring[o] / 1.6, ring[o + 2] / 1.6], i * 2); up[o + 1] = 1; tint.set([c.r * PALE * k, c.g * PALE * k, c.b * PALE * k], o) }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); g.setAttribute('color', new THREE.BufferAttribute(tint, 3)); g.setIndex(idx); g.computeBoundingSphere()
  const look = surface('asphalt', null, false); look.side = THREE.DoubleSide; look.roughness = 2; look.polygonOffset = true; look.polygonOffsetFactor = look.polygonOffsetUnits = -1; 
  // Rubber is dull: with a blue sky shining on it red turns purple.
  const made = look.onBeforeCompile, key = look.customProgramCacheKey()
  look.onBeforeCompile = (s, r) => { made.call(look, s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= 0.12; material.specularColorBlended *= 0.12; material.specularF90 *= 0.12;') }
  look.customProgramCacheKey = () => `${key} dull`; const m = new THREE.Mesh(g, look); m.receiveShadow = true; return m
}
export class Strip {
  readonly group = new THREE.Group(); private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private floor: THREE.Mesh
  /** For each cell: speed, mark, when, and how far across we were. */
  private cells = new Float32Array(CELLS * 4); private map: THREE.DataTexture; private last = -1; private fresh = false
  constructor() {
    for (let i = 0; i < CELLS; i++) this.cells[i * 4 + 2] = -999
    this.map = new THREE.DataTexture(this.cells, CELLS, 1, THREE.RGBAFormat, THREE.FloatType); this.map.needsUpdate = true
    const pos: number[] = [], uv: number[] = [], idx: number[] = []
    for (let i = 0; i <= STEPS; i++) for (const k of [-1, 1]) { const s = (LAP * i) / STEPS, p = trackAt(i === STEPS ? 0 : s, k * WIDE); pos.push(p.x, 0.022, p.z); uv.push(s, k * WIDE); if (i < STEPS && k > 0) { const o = i * 2; idx.push(o, o + 1, o + 3, o, o + 3, o + 2) } }
    this.floor = rubber(pos, idx); this.group.add(this.floor)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere()
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uTime: shared.time, uCells: { value: this.map }, uNow: { value: 0 }, uHere: { value: 0 }, uFrom: { value: 0 }, uTill: { value: 0 }, uGo: { value: 0 }, uHot: { value: 0 } },
      vertexShader: 'varying vec2 vAt; varying float vFar; void main() { vAt = uv; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vFar = -p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: /* glsl */ `
        varying vec2 vAt; varying float vFar; uniform sampler2D uCells; uniform float uTime, uNow, uHere, uFrom, uTill, uGo, uHot;
        const float LAP = ${LAP.toFixed(4)}, CELLS = ${CELLS.toFixed(1)};
        vec4 cell( float i ) { return texelFetch( uCells, ivec2( int( mod( i, CELLS ) ), 0 ), 0 ); }
        float line( float d, float w ) { float e = fwidth( d ); return 1.0 - smoothstep( w - e, w + e, abs( d ) ); }
        // Behind sprint pace orange, at sprint pace white, above it gold.
        vec3 pace( float v ) { return mix( mix( vec3( 1.0, 0.16, 0.03 ), vec3( 0.85, 0.9, 0.95 ), smoothstep( 6.4, 7.3, v ) ), vec3( 1.0, 0.72, 0.05 ), smoothstep( 7.5, 8.2, v ) ); }
        void main() {
          float s = vAt.x, off = vAt.y, side = abs( off ), i = floor( s / ${CELL.toFixed(2)} ), k = fract( s / ${CELL.toFixed(2)} );
          vec3 c = vec3( 0.0 ); float a = 0.0;
          // Two white lines along the edges, a mark every ten metres, and the start.
          float edge = line( side - ${(WIDE - 0.12).toFixed(2)}, 0.05 ), ten = line( mod( s + 5.0, 10.0 ) - 5.0, 0.04 ) * step( 1.5, side );
          float start = step( s, 0.9 ) * step( side, ${(WIDE - 0.17).toFixed(2)} ), check = step( 0.5, fract( floor( s / 0.45 ) * 0.5 + floor( ( off + 9.0 ) / 0.45 ) * 0.5 ) );
          float paint = max( edge, ten ) * 0.85; c = vec3( 0.62, 0.61, 0.57 ) * paint; a = paint; c = mix( c, vec3( 0.7 ) * check + 0.02, start ); a = max( a, start * 0.95 );
          // The panel in the middle.
          float panel = step( side, 0.5 ) * ( 1.0 - start ); vec4 here = cell( i ), next = cell( i + 1.0 ); float age = uNow - here.b, on = exp( -max( 0.0, age - 26.0 ) * 0.35 ) * step( 0.0, age ) * step( age, 60.0 );
          c = mix( c, vec3( 0.012, 0.015, 0.018 ), panel ); a = max( a, panel * 0.94 );
          // Its own light: a fine grid, and what we wrote on it.
          vec2 dot2 = abs( fract( vec2( s, off ) * 16.0 ) - 0.5 ); float led = smoothstep( 0.48, 0.3, max( dot2.x, dot2.y ) ); led = mix( led, 0.62, smoothstep( 5.0, 16.0, vFar ) );
          float v = mix( here.r, abs( next.b - here.b ) < 2.0 ? next.r : here.r, k ), high = clamp( ( v - ${LOW.toFixed(1)} ) / ${(HIGH - LOW).toFixed(1)}, 0.0, 1.0 ), up = 0.5 - off, bar = step( up, high ) * step( 0.0, up );
          vec3 light = pace( v ) * ( bar * ( 0.32 + 0.9 * smoothstep( high - 0.16, high, up ) ) + line( up - high, 0.025 ) * 2.6 ) * on;
          light += vec3( 0.2, 0.24, 0.27 ) * ( line( up - ${((SPRINT - LOW) / (HIGH - LOW)).toFixed(3)}, 0.008 ) * step( 0.5, fract( s * 1.0 ) ) + line( up - ${((PACE - LOW) / (HIGH - LOW)).toFixed(3)}, 0.008 ) );
          c += light * led * panel * 1.5;
          // Where a slide began, and what became of it: across the whole lane.
          float what = here.g; vec3 tint = what < 1.5 ? vec3( 0.8 ) : what < 2.5 ? vec3( 1.0, 0.72, 0.05 ) : vec3( 1.0, 0.13, 0.03 );
          float mark = step( 0.5, what ) * step( side, ${(WIDE - 0.17).toFixed(2)} ) * on * step( abs( k - 0.5 ), what < 1.5 ? 0.16 : 0.5 ); c = mix( c, tint * 1.3, mark * 0.9 ); a = max( a, mark * 0.9 );
          // Where the next slide is a good one: from here until the legs are empty.
          float ahead = mod( s - uHere + LAP, LAP ), into = step( uFrom, ahead ) * step( ahead, uTill ) * step( side, ${(WIDE - 0.17).toFixed(2)} ) * uGo;
          float chev = smoothstep( 0.1, 0.0, abs( fract( ( ahead - side * 0.7 ) * 0.5 - uTime * 0.9 ) - 0.5 ) - 0.2 ), first = line( ahead - uFrom, 0.09 ) * uGo * step( side, ${(WIDE - 0.17).toFixed(2)} ), thin = ( 1.0 - smoothstep( uTill - 5.0, uTill, ahead ) ) * smoothstep( 34.0, 16.0, ahead );
          float z = into * ( 0.16 + 0.3 * chev ) * thin * ( 1.0 - 0.75 * panel ); c = mix( c, vec3( 0.16, 1.0, 0.34 ) * ( 1.0 + uHot ), clamp( z + first, 0.0, 1.0 ) ); a = max( a, max( z * 0.8, first ) );
          gl_FragColor = vec4( c, a );
        }`,
    }))
    this.mesh.renderOrder = 2; this.mesh.frustumCulled = false; this.group.add(this.mesh)
  }
  /** One step on. Returns whether we are on the track. */
  step(x: number, y: number, z: number, speed: number, now: number, said: Said | null | undefined) {
    const at = onTrack(x, z), on = Math.abs(at.off) < WIDE + 0.4 && y < 1.6; if (!on) { this.last = -1; return false }
    const cell = Math.floor(at.s / CELL) % CELLS, from = this.last < 0 || (cell - this.last + CELLS) % CELLS > 6 ? cell : (this.last + 1) % CELLS
    // A new pass wipes out what the last one wrote.
    if (cell !== this.last) for (let i = from; ; i = (i + 1) % CELLS) { this.put(i, speed, 0, now); if (i === cell) break }
    if (said !== undefined) this.cells[cell * 4 + 1] = said === null ? MARK.slide : said.what === 'good' ? MARK.good : said.what === 'early' ? MARK.early : MARK.held
    this.last = cell; this.fresh = true; return true
  }
  private put(i: number, speed: number, mark: number, now: number) { const o = i * 4, c = this.cells; c[o] = speed; c[o + 1] = mark; c[o + 2] = now; c[o + 3] = 0 }
  /** Before each picture: where we are, and how far ahead the next good slide lies. `rest` is what is left of the wait, in seconds. */
  frame(x: number, z: number, now: number, beat: Beat, speed: number, rest: number, dt: number) {
    const u = this.mesh.material.uniforms; u.uNow.value = now; if (this.fresh) { this.map.needsUpdate = true; this.fresh = false }
    const at = onTrack(x, z), on = Math.abs(at.off) < WIDE + 0.4 && (beat === 'slide' || beat === 'snap' || beat === 'rest' || beat === 'go'); u.uHere.value = at.s
    u.uGo.value += ((on ? 1 : 0) - u.uGo.value) * (1 - Math.exp(-dt * 10)); u.uHot.value = beat === 'go' ? 1 : 0
    if (on) { const pace = Math.max(speed, 7); u.uFrom.value = rest * pace; u.uTill.value = (rest + WINDOW) * pace }
  }
  wipe() { for (let i = 0; i < CELLS; i++) this.cells[i * 4 + 2] = -999; this.fresh = true; this.last = -1 }
  dispose() { this.group.removeFromParent(); this.floor.geometry.dispose(); (this.floor.material as THREE.Material).dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.map.dispose() }
}

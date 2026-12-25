/** Grass and reeds by the ten thousand: real blades in tufts, lit like the ground they grow from, bent by the wind and by feet. Everything larger is a prop. */
import * as THREE from 'three'
import { groundAt, type GameMap } from '../../shared/map.ts'
import { LIGHT_WIDTH, type Patches } from '../../shared/mesh.ts'
import { lit, texture } from './materials.ts'
import { Runs, type Shape } from './pack.ts'
import { eye, sees } from './sight.ts'
import { feet, WIND, wind } from './wind.ts'

/** Each kind: how high and wide a blade is, how far a tuft spreads, blades a tuft, how much they droop, the colour at the root, at the tip and of dry blades (as light), and the ground it wants. */
const KINDS = {
  grass: { high: 0.25, wide: 0.0078, spread: 0.24, blades: 8, droop: 1.35, root: [0.09, 0.115, 0.024], tip: [0.27, 0.35, 0.065], dry: [0.42, 0.36, 0.13], on: /grass|turf/ },
  meadow: { high: 0.46, wide: 0.0075, spread: 0.17, blades: 6, droop: 0.9, root: [0.06, 0.08, 0.016], tip: [0.3, 0.35, 0.085], dry: [0.5, 0.42, 0.18], on: /grass|turf/ },
  dune: { high: 0.6, wide: 0.0055, spread: 0.13, blades: 16, droop: 1.5, root: [0.3, 0.26, 0.12], tip: [0.55, 0.53, 0.24], dry: [0.62, 0.52, 0.27], on: /sand|dunes|dirt|grass|turf/ },
  reeds: { high: 1.35, wide: 0.015, spread: 0.2, blades: 6, droop: 0.4, root: [0.05, 0.075, 0.02], tip: [0.2, 0.27, 0.07], dry: [0.45, 0.37, 0.17], on: /./ },
} as const
export const isGrass = (name: string): name is keyof typeof KINDS => name in KINDS

const CELL = 6, REACH = 46
/** Up to which distance the tufts have how many blades of how many pieces. */
const LEVELS = [[5.5, 1, 3], [17, 0.75, 2], [REACH, 0.4, 1]] as const
/** How much of the grass is left at a distance. The same in the shader. */
const left = (d: number) => Math.min(1, 1.15 / (1 + (d / 9) ** 1.6)) * (1 - THREE.MathUtils.smoothstep(d, REACH * 0.7, REACH))

/** Texels in a row of the picture of all tufts. Each has two: its place and turn, and its looks. */
const ROW = 1024
/** Six by six metres of one kind of grass: how many tufts from where in the list, the ball around them, and what is drawn of them now. */
type Cell = { from: number; many: number; x: number; y: number; z: number; r: number; shown: number; level: number }

/** The tuft at every level in one shape: `n` blades of `parts` pieces each, standing around the middle. The place along a blade is in y, which blade it is in the last attribute. */
function tufts(blades: number) {
  const pos: number[] = [], blade: number[] = [], idx: number[] = [], levels: Shape[] = []
  LEVELS.forEach(([, share, parts], i) => {
    const n = Math.max(2, Math.round(blades * share)), start = idx.length; let r = 7 + i * 4; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647
    for (let b = 0; b < n; b++) {
      const a = (b / n) * Math.PI * 2 + rnd() * 1.4, out = 0.25 + rnd() * 0.75, face = a + (rnd() - 0.5) * 2.2, high = 0.45 + rnd() * 0.65, first = pos.length / 3
      for (let i = 0; i <= parts; i++) for (const s of i === parts ? [0] : [-1, 1]) { pos.push(s, i / parts, b); blade.push(a, out, face, high) }
      for (let i = 0; i < parts; i++) { const q = first + i * 2; if (i === parts - 1) idx.push(q, q + 1, q + 2); else idx.push(q, q + 1, q + 3, q, q + 3, q + 2) }
    }
    levels.push({ start, count: idx.length - start })
  })
  const geo = new THREE.InstancedBufferGeometry(); geo.instanceCount = 0
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(pos.length).fill(127), 3, true)); geo.setAttribute('aBlade', new THREE.Float32BufferAttribute(blade, 4)); geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1))
  return { geo, levels }
}
/** All grass of one kind. */
class Lawn extends Runs {
  readonly cells: Cell[] = []
  constructor(geo: THREE.InstancedBufferGeometry, m: THREE.Material, private levels: Shape[]) { super(geo, m); this.receiveShadow = true }
  protected runs() { for (const c of this.cells) if (c.shown) this.run(this.levels[c.level], c.from, c.shown) }
  update() {
    this.visible = false
    for (const c of this.cells) {
      c.shown = 0; if (!sees(c.x, c.y, c.z, c.r)) continue
      const x = Math.max(0, Math.abs(c.x - eye.x) - CELL / 2), y = c.y - eye.y, z = Math.max(0, Math.abs(c.z - eye.z) - CELL / 2), d = Math.sqrt(x * x + y * y + z * z), k = left(d); if (k < 0.005) continue
      c.level = d < LEVELS[0][0] ? 0 : d < LEVELS[1][0] ? 1 : 2; c.shown = Math.ceil(c.many * Math.min(1, k / 0.97 + 0.02)); this.visible = true
    }
  }
}

export function plants(map: GameMap, mesh: Patches, light: THREE.Texture | null) {
  const group = new THREE.Group(), g = map.ground, trash: { dispose(): void }[] = [], lawns: Lawn[] = [], list = (map.plants ?? []).filter(p => isGrass(p.name))
  if (!g || !list.length) return null
  // Where something stands on the ground, on a finer grid.
  const FINE = 4, wide = (g.nx - 1) * g.step * FINE, taken = new Uint8Array(wide * (g.nz - 1) * g.step * FINE)
  for (const s of map.solids) {
    if (s.hidden) continue
    for (let z = Math.max(g.z0, s.a[2] - 0.05); z < s.b[2] + 0.05; z += 1 / FINE) for (let x = Math.max(g.x0, s.a[0] - 0.05); x < s.b[0] + 0.05; x += 1 / FINE) {
      const y = groundAt(g, x, z)?.y
      if (y !== undefined && s.a[1] < y + 0.25 && s.b[1] > y + 0.02) taken[Math.floor((z - g.z0) * FINE) * wide + Math.floor((x - g.x0) * FINE)] = 1
    }
  }
  const patch = mesh.ground, sheet = patch ? new THREE.Vector4((patch.x + 0.5) / LIGHT_WIDTH, (patch.y + 0.5) / mesh.height, (patch.w - 1) / LIGHT_WIDTH / ((g.nx - 1) * g.step), (patch.h - 1) / mesh.height / ((g.nz - 1) * g.step)) : new THREE.Vector4()
  for (const name of new Set(list.map(p => p.name))) {
    const kind = KINDS[name as keyof typeof KINDS], spots = new Map<string, number[][]>(), wants = g.layers.map(l => (kind.on.test(l) ? 1 : 0))
    for (const p of list) {
      if (p.name !== name) continue
      let r = p.seed * 7919 + 13; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647
      for (let i = 0; i < p.many; i++) {
        const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * p.r, x = p.at[0] + Math.cos(a) * d, z = p.at[2] + Math.sin(a) * d, size = p.size[0] + rnd() * (p.size[1] - p.size[0]), pick = rnd(), turn = rnd(), at = groundAt(g, x, z)
        if (!at || at.n[1] < 0.72 || (map.water !== undefined && at.y < map.water + (name === 'reeds' ? -0.5 : 0.35))) continue
        const m = (Math.round((z - g.z0) / g.step) * g.nx + Math.round((x - g.x0) / g.step)) * 4, share = wants.reduce<number>((s, w, j) => s + (w * g.mix[m + j]) / 255, 0)
        // Thick where its ground is, thinning out toward the edge, and shorter there.
        const lush = THREE.MathUtils.smoothstep(share, 0.5, 0.95)
        if (share < 0.36 + pick * 0.55 || (lush < 0.6 && turn > 0.4 + lush)) continue
        if (taken[Math.floor((z - g.z0) * FINE) * wide + Math.floor((x - g.x0) * FINE)]) continue
        const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`, c = spots.get(key) ?? []
        c.push([x, at.y - 0.02, z, turn * Math.PI * 2, size * (0.55 + 0.45 * Math.min(1, share * 1.2)), rnd(), (rnd() + i / p.many) % 1, lush]); spots.set(key, c)
      }
    }
    const many = [...spots.values()].reduce((n, c) => n + c.length, 0), data = new Float32Array(ROW * Math.max(1, Math.ceil((many * 2) / ROW)) * 4), pic = new THREE.DataTexture(data, ROW, data.length / ROW / 4, THREE.RGBAFormat, THREE.FloatType)
    const m = lit(new THREE.MeshStandardMaterial({ lightMap: light, roughness: 0.62, metalness: 0, side: THREE.DoubleSide }), !!light, {
      key: 'grass', uniforms: {
        uWind: wind, uFeet: feet, uSheet: { value: sheet }, uCorner: { value: new THREE.Vector2(g.x0, g.z0) }, uClouds: { value: texture('/tex/clouds.webp') }, uTufts: { value: pic },
        uBlade: { value: new THREE.Vector4(kind.high, kind.wide, kind.spread, kind.droop) }, uRoot: { value: new THREE.Vector3(...kind.root) }, uTip: { value: new THREE.Vector3(...kind.tip) }, uDry: { value: new THREE.Vector3(...kind.dry) }, uReach: { value: REACH },
      },
      vertex: [
        ['#include <common>', /* glsl */ `#include <common>
          ${WIND}
          attribute vec4 aBlade; uniform highp sampler2D uTufts; uniform int uFrom; uniform vec4 uFeet[ 8 ], uSheet, uBlade; uniform vec2 uCorner; uniform float uReach; uniform vec3 uRoot, uTip, uDry; uniform sampler2D uClouds; varying vec4 vGrass;`],
        ['#include <uv_vertex>', /* glsl */ `#include <uv_vertex>
          int tuft = ( uFrom + gl_InstanceID ) * 2; ivec2 spot = ivec2( tuft % ${ROW}, tuft / ${ROW} ); vec4 aSpot = texelFetch( uTufts, spot, 0 ), aLook = texelFetch( uTufts, spot + ivec2( 1, 0 ), 0 );
          ${light ? 'vLightMapUv = uSheet.xy + ( aSpot.xz - uCorner ) * uSheet.zw;' : ''}`],
        // The blade is built first, so its normal is ready for the light.
        ['#include <beginnormal_vertex>', /* glsl */ `
          float t = position.y, away = length( aSpot.xyz - cameraPosition ), size = aLook.x * 2.0, big = size;
          // Fewer far away: each sinks into the ground at a distance of its own.
          float left = min( 1.0, 1.15 / ( 1.0 + pow( away / 9.0, 1.6 ) ) ) * ( 1.0 - smoothstep( uReach * 0.7, uReach, away ) );
          big *= smoothstep( 0.0, 0.12, left - aLook.z * 0.97 + 0.02 * step( 0.99, left ) );
          float a = aBlade.x + aSpot.w, high = uBlade.x * big * aBlade.w; vec2 outward = vec2( cos( a ), sin( a ) );
          float f = aBlade.z + aSpot.w; vec3 side = vec3( cos( f ), 0.0, sin( f ) );
          vec3 root = aSpot.xyz + vec3( outward.x, 0.0, outward.y ) * aBlade.y * uBlade.z * size * ( 0.35 + 0.65 * aLook.w );
          float blow = gust( root.xz ) * 0.32 + 0.06 * sin( uTime * 4.1 + root.x * 9.0 + root.z * 7.0 );
          vec2 lean = outward * uBlade.w * ( 0.25 + 0.5 * aLook.y ) + uWind.xy * blow;
          float down = 0.0;
          for ( int i = 0; i < 8; i ++ ) {
            vec3 from = root - uFeet[ i ].xyz; float d = length( from.xz ), k = ( 1.0 - smoothstep( 0.12, 0.62, d ) ) * uFeet[ i ].w * ( 1.0 - smoothstep( 0.5, 1.2, abs( from.y ) ) );
            lean += from.xz / max( d, 0.05 ) * k * 1.9; down = max( down, k );
          }
          float far = length( lean ); lean *= min( 1.0, 1.7 / max( far, 0.01 ) );
          // Bends more toward the tip, and keeps its length.
          float rise = 1.0 / sqrt( 1.0 + dot( lean, lean ) * t * 0.55 ) * ( 1.0 - down * 0.35 );
          vec3 spine = vec3( lean.x * t * t * 0.62, t * rise, lean.y * t * t * 0.62 ) * high, along = normalize( vec3( lean.x * t * 1.24, rise, lean.y * t * 1.24 ) );
          // Never thinner than a pixel, or they flicker.
          // The fewer are left, the wider they are.
          float wide = max( uBlade.y * size * ( 1.0 + smoothstep( 3.0, 30.0, away ) * 1.6 ), away * 0.0009 ) * ( 1.0 - 0.8 * t * t ) * step( 0.001, big );
          vec3 cross1 = normalize( cross( side, along ) ); if ( cross1.y < 0.0 ) cross1 = - cross1;
          // Leans toward straight up: a lawn is lit like the ground, with a little sparkle of single blades.
          vec3 objectNormal = normalize( cross1 * 0.32 + vec3( 0.0, 1.0, 0.0 ) + side * position.x * 0.35 );
          vec4 cl = textureLod( uClouds, root.xz * 0.021, 1.0 );
          vec3 tone = mix( uTip, uDry, smoothstep( 0.42, 0.95, aLook.y * 0.6 + ( cl.g - 0.5 ) * 0.9 + 0.12 + 0.5 * ( 1.0 - aLook.w ) ) );
          // At its edge it stands in dry bunches, not in single green blades.
          vGrass = vec4( mix( mix( uDry * 0.6, uRoot, aLook.w ), tone, t * 0.85 + 0.15 ) * ( 0.8 + 0.4 * cl.r ), t );`],
        ['#include <begin_vertex>', 'vec3 transformed = root + spine + side * position.x * wide;'],
      ],
      fragment: [
        ['#include <common>', '#include <common>\nvarying vec4 vGrass;'],
        ['#include <map_fragment>', 'diffuseColor.rgb = vGrass.rgb;'],
        ['#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'],
        ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 1.0, 0.55, vGrass.a );'],
        ['#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
            // The low sun shines through the upper half of the blades.
            float through = pow( max( dot( - normalize( vViewPosition ), directionalLights[ 0 ].direction ), 0.0 ), 5.0 ) * 0.9 + 0.12;
            reflectedLight.directDiffuse += through * vGrass.a * directLight.color * diffuseColor.rgb * vec3( 1.0, 1.05, 0.4 ) * RECIPROCAL_PI;
          #endif
          float deepIn = mix( 0.62, 1.0, smoothstep( 0.0, 0.55, vGrass.a ) );
          reflectedLight.directDiffuse *= deepIn; reflectedLight.indirectDiffuse *= deepIn; reflectedLight.directSpecular *= vGrass.a * 0.6; reflectedLight.indirectSpecular *= vGrass.a * 0.5;`],
      ],
    })
    const { geo, levels } = tufts(kind.blades), lawn = new Lawn(geo, m, levels); let from = 0
    for (const [key, all] of spots) {
      // In the order in which they sink away, so fewer can be drawn from further off.
      all.sort((a, b) => a[6] - b[6])
      let lo = Infinity, hi = -Infinity
      all.forEach((v, i) => { data.set([v[0], v[1], v[2], v[3], Math.min(1, v[4] / 2), v[5], v[6], v[7]], (from + i) * 8); lo = Math.min(lo, v[1]); hi = Math.max(hi, v[1]) })
      const [cx, cz] = key.split(',').map(Number)
      lawn.cells.push({ from, many: all.length, x: (cx + 0.5) * CELL, y: (lo + hi) / 2, z: (cz + 0.5) * CELL, r: Math.hypot(CELL * 0.71, (hi - lo) / 2) + 1.4, shown: 0, level: 0 }); from += all.length
    }
    pic.needsUpdate = true; group.add(lawn); lawns.push(lawn); trash.push(m, geo, pic)
  }
  return { group, update() { for (const l of lawns) l.update() }, dispose() { for (const t of trash) t.dispose() } }
}

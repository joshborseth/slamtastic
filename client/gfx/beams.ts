/** Beams of strong lamps in wet or dusty air: searchlights that stand, and a lighthouse that turns. Each is one card along its axis that always shows the eye its flat side. */
import * as THREE from 'three'
import type { Life } from '../../shared/map.ts'
import { AIR, air } from './air.ts'
import { shared, texture } from './materials.ts'

/** `at` is the lamp, `to` the way it points, `h` how far it is seen, `r` how wide it is out there, `every` the seconds of a turn. */
export function beams(list: Life[]) {
  const geo = new THREE.InstancedBufferGeometry(), n = list.length, at = new Float32Array(n * 4), to = new Float32Array(n * 4), tint = new Float32Array(n * 4), c = new THREE.Color(), way = new THREE.Vector3()
  const card = new THREE.PlaneGeometry(2, 1, 1, 12).translate(0, 0.5, 0); geo.setAttribute('position', card.attributes.position); geo.setIndex(card.index); geo.instanceCount = n
  list.forEach((l, i) => { way.set(...(l.to ?? [0, 0, -1])).normalize(); c.set(l.tint ?? 0xfff0d0); at.set([...l.at, l.h ?? 60], i * 4); to.set([way.x, way.y, way.z, l.every ? 6.2832 / l.every : 0], i * 4); tint.set([c.r, c.g, c.b, l.r ?? 5], i * 4) })
  geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); geo.setAttribute('aTo', new THREE.InstancedBufferAttribute(to, 4)); geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 4))
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...air, uTime: shared.time, uMap: { value: texture('/tex/clouds.webp') } },
    vertexShader: /* glsl */ `attribute vec4 aAt, aTo, aTint; uniform float uTime; varying vec2 vQ; varying vec3 vP, vC; varying float vToward, vClear;
      void main() {
        float a = uTime * aTo.w, s = sin( a ), c = cos( a ); vec3 way = vec3( aTo.x * c + aTo.z * s, aTo.y, aTo.z * c - aTo.x * s ), eye = cameraPosition - aAt.xyz, side = cross( way, eye );
        // Where one looks straight into it the card has no side to show, and glare takes over.
        float off = length( side ), far = length( eye ); side /= max( off, 0.001 );
        vToward = pow( max( dot( way, eye / far ), 0.0 ), 24.0 ); 
        float along = clamp( dot( way, eye ) / aAt.w, 0.0, 1.0 ), wide = 0.35 + ( aTint.w - 0.35 ) * position.y;
        // Whoever stands in a beam, or close beside it, sees bright rain and no shape: a card so near would only cut the screen in two.
        vClear = smoothstep( 0.9, 2.4, off / max( 1.0, aTint.w * along ) );
        vP = aAt.xyz + way * aAt.w * position.y + side * position.x * wide; vQ = position.xy; vC = aTint.rgb; gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 );
      }`,
    fragmentShader: /* glsl */ `uniform float uTime; uniform sampler2D uMap; varying vec2 vQ; varying vec3 vP, vC; varying float vToward, vClear; ${AIR}
      void main() {
        float k = vQ.y, body = pow( max( 1.0 - vQ.x * vQ.x, 0.0 ), 2.0 ), core = exp( - vQ.x * vQ.x * 9.0 ), drift = texture2D( uMap, vP.xz * 0.02 + vec2( uTime * 0.02, vP.y * 0.03 ) ).r;
        float light = ( body * 0.5 + core * 0.5 ) * ( 0.65 + 0.7 * drift ) * pow( max( 1.0 - k, 0.0 ), 1.6 ) * smoothstep( 0.0, 0.012, k ) * ( 0.35 + 0.65 * exp( - k * 5.0 ) ) * ( 1.0 + 1.5 * vToward );
        light *= vClear * smoothstep( 1.0, 6.0, distance( vP, cameraPosition ) );
        gl_FragColor = vec4( vC * light * ( 1.0 - 0.6 * hazeAt( vP, cameraPosition ) ), 0.0 );
      }`,
  })
  const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.userData.life = true; o.renderOrder = 5
  return o
}

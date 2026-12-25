/** Two things light does that no wall can bake: it is lost where things meet, and it shows in the air. Both are worked out at half the size, together, and laid over the picture. */
import * as THREE from 'three'
import { air, NO_SUN } from './air.ts'
import { retire } from './free.ts'
import { mirror } from './mirror.ts'
import { HELD, pass, sheet, type Painter, type Stage } from './passes.ts'
import type { World } from './world.ts'

/** Where a pixel of the small picture is, as the eye sees it: x right, y up, z toward the eye. What is held is measured with its own lens, and has its distance below zero. */
const PLACE = /* glsl */ `
  uniform highp sampler2D uNear2; uniform vec4 uLens; uniform vec2 uSize2;
  float away( ivec2 p ) { return texelFetch( uNear2, clamp( p, ivec2( 0 ), ivec2( uSize2 ) - 1 ), 0 ).r; }
  vec3 place( vec2 p, float z ) { vec2 s = ( p / uSize2 * 2.0 - 1.0 ) * ( z < 0.0 ? uLens.zw : uLens.xy ); return vec3( s, -1.0 ) * abs( z ); }`

/** Distances in metres at half the size, for all that follows. */
const near2 = () => pass(/* glsl */ `uniform highp sampler2D uDeep; uniform vec4 uEnds;
  void main() {
    float d = texelFetch( uDeep, ivec2( gl_FragCoord.xy ) * 2, 0 ).r;
    gl_FragColor = vec4( d < ${HELD} ? - uEnds.z * uEnds.w / ( uEnds.w - d / ${HELD} * ( uEnds.w - uEnds.z ) ) : uEnds.x * uEnds.y / ( uEnds.y - d * ( uEnds.y - uEnds.x ) ) );
  }`, { uDeep: { value: null }, uEnds: { value: new THREE.Vector4() } })

const shade = (turns: number, steps: number, along: number) => pass(/* glsl */ `
  ${PLACE}
  uniform highp sampler2DShadow uShadow; uniform highp sampler3D uMean; uniform mat4 uToSun;
  uniform vec3 uEye, uRight, uUp, uAhead, uSunDir, uSunC, uFrom, uStep, uCount; uniform vec4 uAir; uniform vec3 uShaft;
  // How much of the sky each spot sees, from the highest things around it on both sides of a few cuts.
  float open( vec3 p, float z, ivec2 px ) {
    vec3 v = normalize( - p );
    float zl = away( px - ivec2( 1, 0 ) ), zr = away( px + ivec2( 1, 0 ) ), zd = away( px - ivec2( 0, 1 ) ), zu = away( px + ivec2( 0, 1 ) );
    vec2 c = gl_FragCoord.xy;
    vec3 dx = abs( zl - z ) < abs( zr - z ) ? p - place( c - vec2( 1.0, 0.0 ), zl ) : place( c + vec2( 1.0, 0.0 ), zr ) - p;
    vec3 dy = abs( zd - z ) < abs( zu - z ) ? p - place( c - vec2( 0.0, 1.0 ), zd ) : place( c + vec2( 0.0, 1.0 ), zu ) - p;
    vec3 cr = cross( dx, dy ), n = dot( cr, cr ) > 1e-12 ? normalize( cr ) : vec3( 0.0, 0.0, 1.0 );
    float reach = z < 0.0 ? 0.05 : 0.75, size = clamp( reach / abs( z ) * uSize2.y * 0.5 / ( z < 0.0 ? uLens.w : uLens.y ), 3.0, uSize2.y * 0.14 );
    float turn = float( ( ( px.x + px.y ) & 3 ) * 4 + ( px.x & 3 ) ) / 16.0, slip = float( ( px.y - px.x ) & 3 ) / 4.0, sum = 0.0;
    for ( int i = 0; i < ${turns}; i ++ ) {
      float a = ( float( i ) + turn ) * 3.14159265 / float( ${turns} ); vec2 w = vec2( cos( a ), sin( a ) );
      vec3 d = vec3( w, 0.0 ), axis = cross( d, v ), flat3 = d - v * dot( d, v ), cut = n - axis * dot( n, axis ) / max( dot( axis, axis ), 1e-5 );
      float l = max( length( cut ), 1e-4 ), cn = clamp( dot( cut, v ) / l, -1.0, 1.0 ), g = sign( dot( flat3, cut ) ) * acos( cn );
      for ( int s = 0; s < 2; s ++ ) {
        float side = s == 0 ? -1.0 : 1.0, top = cos( g + side * 1.5708 );
        float low = top;
        for ( int k = 0; k < ${steps}; k ++ ) {
          float t = ( float( k ) + slip + 0.3 ) / float( ${steps} ); t *= t;
          ivec2 q = px + ivec2( round( w * side * max( t * size, 1.0 + float( k ) ) ) );
          if ( q.x < 0 || q.y < 0 || q.x >= int( uSize2.x ) || q.y >= int( uSize2.y ) ) break;
          float zq = away( q ); if ( zq * z < 0.0 ) continue;
          vec3 e = place( vec2( q ) + 0.5, zq ) - p; float far = length( e );
          top = max( top, mix( low, dot( e, v ) / far, clamp( 1.6 - 1.6 * far / reach, 0.0, 1.0 ) ) );
        }
        float h = g + clamp( side * acos( clamp( top, -1.0, 1.0 ) ) - g, -1.5708, 1.5708 );
        sum += l * ( cn + 2.0 * h * sin( g ) - cos( 2.0 * h - g ) ) * 0.25;
      }
    }
    return clamp( sum / float( ${turns} ), 0.0, 1.0 );
  }
  void main() {
    ivec2 px = ivec2( gl_FragCoord.xy ); float z = away( px ); vec3 p = place( gl_FragCoord.xy, z );
    float ao = abs( z ) > 60.0 ? 1.0 : mix( open( p, z, px ), 1.0, smoothstep( 25.0, 60.0, abs( z ) ) );
    vec3 lit = vec3( 0.0 );
    #if ${along} > 0
    if ( z > 0.0 ) {
      vec3 ray = uRight * p.x + uUp * p.y - uAhead * p.z; float whole = max( length( ray ), 1e-5 ), far = min( whole, 55.0 ); ray /= whole;
      ivec2 lo = px & 1, hi = ( px >> 1 ) & 1; float slip = ( float( ( ( lo.x ^ lo.y ) * 2 + lo.y ) * 4 + ( hi.x ^ hi.y ) * 2 + hi.y ) + 0.5 ) / 16.0;
      float sun = 0.0, sum = 0.0, before = 0.0; vec3 glow = vec3( 0.0 );
      for ( int i = 0; i < ${along}; i ++ ) {
        float e = ( float( i ) + 1.0 ) / float( ${along} ), t0 = far * e * e, len = t0 - before, t = before + len * slip; before = t0;
        vec3 at = uEye + ray * t; float thick = ( 1.0 + uAir.y * 14.0 * exp( - max( at.y - uAir.w, 0.0 ) * uAir.z ) ) * len;
        vec4 s = uToSun * vec4( at, 1.0 );
        sun += thick * ( s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 ? texture( uShadow, vec3( s.xy, min( s.z, 0.9999 ) ) ) : 1.0 ); sum += thick;
        vec3 g = ( ( at - uFrom ) / uStep + 0.5 ) / uCount;
        if ( uShaft.y > 0.0 && all( greaterThan( g, vec3( 0.0 ) ) ) && all( lessThan( g, vec3( 1.0 ) ) ) ) glow += max( textureLod( uMean, g, 0.0 ).rgb - uShaft.z, 0.0 ) * thick;
      }
      float part = sun / max( sum, 1e-4 ), mu = max( dot( ray, uSunDir ), 0.0 );
      // Air that is lit all the way through is only haze. Light and shade next to each other are what one sees as a shaft.
      float phase = 0.06 + 0.18 * pow( mu, 3.0 ) + 0.5 * pow( mu, 20.0 );
      lit = uSunC * phase * part * ( 1.12 - part ) * ( 1.0 - exp( - sum * 0.036 ) ) * uShaft.x;
      lit += glow / max( sum, 1e-4 ) * ( 1.0 - exp( - sum * 0.035 ) ) * uShaft.y;
    }
    #endif
    gl_FragColor = vec4( lit, ao );
  }`, { uNear2: { value: null }, uLens: { value: new THREE.Vector4() }, uSize2: { value: new THREE.Vector2() }, uShadow: { value: null }, uMean: { value: null }, uToSun: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uAhead: { value: new THREE.Vector3() }, uSunDir: air.uAirDir, uSunC: { value: new THREE.Color() }, uFrom: { value: new THREE.Vector3() }, uStep: { value: new THREE.Vector3(1, 1, 1) }, uCount: { value: new THREE.Vector3(1, 1, 1) }, uAir: air.uAir, uShaft: { value: new THREE.Vector3() } })

/** Every block of four by four pixels holds all the angles and offsets once, so averaging one takes out all the grain. Not across edges. */
const calm = () => pass(/* glsl */ `uniform sampler2D uTex; uniform highp sampler2D uNear2; uniform vec2 uSize2;
  void main() {
    ivec2 px = ivec2( gl_FragCoord.xy ), top = ivec2( uSize2 ) - 1; float z = texelFetch( uNear2, px, 0 ).r, sum = 0.0, k = 14.0 / ( abs( z ) + 0.05 ); vec4 c = vec4( 0.0 );
    for ( int y = -2; y < 2; y ++ ) for ( int x = -2; x < 2; x ++ ) {
      ivec2 q = clamp( px + ivec2( x, y ), ivec2( 0 ), top ); float d = texelFetch( uNear2, q, 0 ).r, w = max( 1.0 - abs( d - z ) * k, 0.0 ) + 0.0001; c += texelFetch( uTex, q, 0 ) * w; sum += w;
    }
    gl_FragColor = c / sum;
  }`, { uTex: { value: null }, uNear2: { value: null }, uSize2: { value: new THREE.Vector2() } })

export class Shade {
  /** Metres to what is seen, at half the size. Below zero for what is held. */
  readonly near2: THREE.WebGLRenderTarget
  readonly out: THREE.WebGLRenderTarget
  private raw: THREE.WebGLRenderTarget
  private far = near2(); private work: THREE.ShaderMaterial; private soft = calm()
  private mean: THREE.Data3DTexture | null = null; private mirror: THREE.ShaderMaterial; private wet = false
  w = 1; h = 1
  constructor(w: number, h: number, q: { turns: number; steps: number; shafts: number; mirror: number }) {
    this.near2 = sheet(w >> 1, h >> 1, { format: THREE.RedFormat, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    this.raw = sheet(w >> 1, h >> 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    this.out = sheet(w >> 1, h >> 1, { type: THREE.HalfFloatType })
    this.work = shade(q.turns, q.steps, q.shafts); this.mirror = mirror(PLACE, q.mirror)
  }
  get all() { return [this.far, this.work, this.soft, ...(this.wet ? [this.mirror] : [])] }
  world(w: World | null, probes: { value: THREE.Data3DTexture | null }[], grid: { origin: { value: THREE.Vector3 }; step: { value: THREE.Vector3 }; count: { value: THREE.Vector3 } }) {
    this.mean?.dispose(); this.mean = null; this.wet = w?.map.weather === 'rain'
    const u = this.work.uniforms, a = w?.map.air ?? {}
    if (!w || !probes[0].value) return
    // One small box with the light of every place, from the three the walkers are lit by.
    const src = probes.map(p => p.value!.image.data as unknown as Uint16Array), d = new Uint16Array(src[0].length), one = THREE.DataUtils.toHalfFloat(1), { width, height, depth } = probes[0].value.image
    for (let i = 0; i < d.length; i += 4) { d[i] = src[0][i]; d[i + 1] = src[1][i]; d[i + 2] = src[2][i]; d[i + 3] = one }
    // What the open sky gives is haze already. Only what is brighter than most places glows.
    const some: number[] = []; for (let i = 0; i < d.length; i += 28) some.push(THREE.DataUtils.fromHalfFloat(d[i]) * 0.3 + THREE.DataUtils.fromHalfFloat(d[i + 1]) * 0.6 + THREE.DataUtils.fromHalfFloat(d[i + 2]) * 0.1)
    some.sort((x, y) => x - y)
    const t = this.mean = new THREE.Data3DTexture(d, width, height, depth)
    t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true
    u.uMean.value = t; u.uFrom.value.copy(grid.origin.value); u.uStep.value.copy(grid.step.value); u.uCount.value.copy(grid.count.value)
    u.uSunC.value.setRGB(...w.map.sunColor).multiplyScalar(0.3); u.uShaft.value.set(a.shafts ?? 1, a.lamps ?? 1, some[Math.floor(some.length * 0.85)])
  }
  draw(p: Painter, stage: Stage, w: World | null, cam: THREE.PerspectiveCamera, held: THREE.PerspectiveCamera) {
    const hw = (this.w = stage.w >> 1), hh = (this.h = stage.h >> 1), f = this.far.uniforms, u = this.work.uniforms, s = this.soft.uniforms
    f.uDeep.value = stage.pic.depthTexture; f.uEnds.value.set(cam.near, cam.far, held.near, held.far)
    p.draw(this.far, this.near2, hw, hh)
    const tan = (c: THREE.PerspectiveCamera) => Math.tan((c.fov * Math.PI) / 360), e = cam.matrixWorld.elements
    u.uNear2.value = this.near2.texture; u.uLens.value.set(tan(cam) * cam.aspect, tan(cam), tan(held) * held.aspect, tan(held)); u.uSize2.value.set(hw, hh)
    u.uRight.value.set(e[0], e[1], e[2]); u.uUp.value.set(e[4], e[5], e[6]); u.uAhead.value.set(-e[8], -e[9], -e[10]); u.uEye.value.setFromMatrixPosition(cam.matrixWorld)
    u.uShadow.value = w?.sun.shadow.map?.depthTexture ?? NO_SUN
    if (w?.sun.shadow.map) u.uToSun.value.copy(w.sun.shadow.matrix)
    p.draw(this.work, this.raw, hw, hh)
    if (this.wet) {
      const m = this.mirror.uniforms
      m.uTex.value = stage.pic.texture; m.uPart.value.set(stage.w / stage.width, stage.h / stage.height); m.uNear2.value = this.near2.texture
      for (const k of ['uLens', 'uSize2', 'uEye', 'uRight', 'uUp', 'uAhead']) m[k].value.copy(u[k].value)
      p.draw(this.mirror, this.raw, hw, hh)
    }
    s.uTex.value = this.raw.texture; s.uNear2.value = this.near2.texture; s.uSize2.value.set(hw, hh)
    p.draw(this.soft, this.out, hw, hh)
  }
  dispose() { for (const t of [this.near2, this.raw, this.out]) t.dispose(); retire([...this.all, this.mirror]); this.mean?.dispose() }
}

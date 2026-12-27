/** Pictures the graphics card squeezes itself, sixteen pixels into sixteen bytes: a quarter of the room, nothing extra to download, no copy kept in the page. */
import * as THREE from 'three'
import { loose, pixels, type Loose } from '../carrier.ts'
import { spread } from './spread.ts'

export const VERT = '#version 300 es\nvoid main() { gl_Position = vec4( vec2( gl_VertexID % 2, gl_VertexID / 2 ) * 4.0 - 1.0, 0.0, 1.0 ); }'
export const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\nuniform sampler2D uTile; uniform int uLevel;\n'
/** Blocks of four by four pixels: one line through colour space, sixteen places along it (BC7, mode 6). Needs a `vec4 read( ivec2 )`. */
export const LINE = `out uvec4 o;
void main() {
  ivec2 at = ivec2( gl_FragCoord.xy ) * 4; vec4 c[ 16 ], mid = vec4( 0.0 );
  for ( int i = 0; i < 16; i ++ ) { c[ i ] = read( at + ivec2( i & 3, i >> 2 ) ); mid += c[ i ] / 16.0; }
  vec4 lo = vec4( 1.0 ), hi = vec4( 0.0 );
  for ( int i = 0; i < 16; i ++ ) { lo = min( lo, c[ i ] ); hi = max( hi, c[ i ] ); }
  vec4 d = hi - lo + 1e-4;
  for ( int k = 0; k < 4; k ++ ) { vec4 n = vec4( 0.0 ); for ( int i = 0; i < 16; i ++ ) { vec4 e = c[ i ] - mid; n += e * dot( e, d ); } if ( dot( n, n ) > 1e-12 ) d = normalize( n ); }
  d /= max( length( d ), 1e-6 );
  float a = 0.0, b = 0.0;
  for ( int i = 0; i < 16; i ++ ) { float t = dot( c[ i ] - mid, d ); a = min( a, t ); b = max( b, t ); }
  vec4 A = clamp( mid + d * a, 0.0, 1.0 ), B = clamp( mid + d * b, 0.0, 1.0 );
  // Once more: the two ends that suit the places found so far best.
  { vec4 ab = B - A; float l = max( dot( ab, ab ), 1e-8 ), aa = 0.0, bb = 0.0, x = 0.0; vec4 ac = vec4( 0.0 ), bc = vec4( 0.0 );
    for ( int i = 0; i < 16; i ++ ) { float t = round( clamp( dot( c[ i ] - A, ab ) / l, 0.0, 1.0 ) * 15.0 ) / 15.0, s = 1.0 - t; aa += s * s; bb += t * t; x += s * t; ac += c[ i ] * s; bc += c[ i ] * t; }
    float det = aa * bb - x * x; if ( det > 0.01 ) { A = clamp( ( ac * bb - bc * x ) / det, 0.0, 1.0 ); B = clamp( ( bc * aa - ac * x ) / det, 0.0, 1.0 ); } }
  uvec4 p = uvec4( clamp( round( ( A * 255.0 - 1.0 ) / 2.0 ), 0.0, 127.0 ) ), q = uvec4( clamp( round( ( B * 255.0 - 1.0 ) / 2.0 ), 0.0, 127.0 ) );
  A = ( vec4( p ) * 2.0 + 1.0 ) / 255.0; B = ( vec4( q ) * 2.0 + 1.0 ) / 255.0;
  vec4 ab = B - A; float l = max( dot( ab, ab ), 1e-8 ); uint w[ 16 ];
  for ( int i = 0; i < 16; i ++ ) w[ i ] = uint( round( clamp( dot( c[ i ] - A, ab ) / l, 0.0, 1.0 ) * 15.0 ) );
  if ( w[ 0 ] > 7u ) { uvec4 t = p; p = q; q = t; for ( int i = 0; i < 16; i ++ ) w[ i ] = 15u - w[ i ]; }
  o.x = 64u | p.r << 7 | q.r << 14 | p.g << 21 | ( q.g & 15u ) << 28;
  o.y = q.g >> 4 | p.b << 3 | q.b << 10 | p.a << 17 | q.a << 24 | 1u << 31;
  o.z = 1u | w[ 0 ] << 1; for ( int i = 1; i < 8; i ++ ) o.z |= w[ i ] << ( i * 4 );
  o.w = 0u; for ( int i = 8; i < 16; i ++ ) o.w |= w[ i ] << ( i * 4 - 32 );
}`
/** Two numbers a pixel, each with its own ends and eight places between them (BC5). */
export const PAIR = `out uvec4 o;
uvec2 one( float c[ 16 ] ) {
  float lo = 1.0, hi = 0.0; for ( int i = 0; i < 16; i ++ ) { lo = min( lo, c[ i ] ); hi = max( hi, c[ i ] ); }
  uint a = uint( round( hi * 255.0 ) ), b = uint( round( lo * 255.0 ) ), x = a | b << 8, y = 0u;
  if ( a > b ) for ( int i = 0; i < 16; i ++ ) {
    uint k = uint( round( ( hi - c[ i ] ) / ( hi - lo ) * 7.0 ) ), v = k == 0u ? 0u : k == 7u ? 1u : k + 1u; int s = 16 + i * 3;
    if ( s < 32 ) { x |= v << s; if ( s > 29 ) y |= v >> ( 32 - s ); } else y |= v << ( s - 32 );
  }
  return uvec2( x, y );
}
void main() {
  ivec2 at = ivec2( gl_FragCoord.xy ) * 4; float r[ 16 ], g[ 16 ];
  for ( int i = 0; i < 16; i ++ ) { vec4 c = read( at + ivec2( i & 3, i >> 2 ) ); r[ i ] = c.r; g[ i ] = c.g; }
  o = uvec4( one( r ), one( g ) );
}`

/** Bit-exact 64-bit EAC single-channel encoder (Khronos OpenGL ES 3.0.6 C.1.4 / C.1.5) in column-major order (k = x*4 + y). */
const EAC_HELP = `uint bswap( uint v ) { return ( v >> 24 ) | ( ( v >> 8 ) & 0xff00u ) | ( ( v << 8 ) & 0xff0000u ) | ( v << 24 ); }
uvec2 eac( float v[ 16 ] ) {
  float lo = 255.0, hi = 0.0;
  for ( int i = 0; i < 16; i ++ ) { lo = min( lo, v[ i ] ); hi = max( hi, v[ i ] ); }
  uint base = uint( clamp( round( lo ), 0.0, 255.0 ) );
  if ( hi - lo < 0.5 ) return uvec2( bswap( ( base << 24 ) | ( 13u << 16 ) | 0x9249u ), bswap( 0x24924924u ) );
  // Table 9 (-10,-8,-5,-2,+1,+4,+7,+9) has uniform step 3, so every pixel quantizes in O(1).
  int m = clamp( int( round( ( hi - lo ) / 19.0 ) ), 1, 15 );
  float fm = float( m ), fb = clamp( round( 0.5 * ( lo + hi + fm ) ), 0.0, 255.0 ), inv = 1.0 / ( 3.0 * fm );
  uint w0 = ( uint( fb ) << 24 ) | ( uint( m ) << 20 ) | ( 9u << 16 ), w1 = 0u;
  for ( int k = 0; k < 16; k ++ ) {
    int q = clamp( int( floor( ( v[ k ] - fb ) * inv + 4.1666667 ) ), 0, 7 );
    uint idx = q < 4 ? uint( 3 - q ) : uint( q );
    int s = 45 - k * 3;
    if ( s >= 32 ) w0 |= idx << ( s - 32 );
    else if ( s >= 30 ) { w0 |= idx >> ( 32 - s ); w1 |= idx << s; }
    else w1 |= idx << s;
  }
  return uvec2( bswap( w0 ), bswap( w1 ) );
}
`
/** Blocks of four by four pixels as ETC2 RGBA8 + EAC alpha (16 bytes/block, 4:1 compression for Apple Silicon / Safari / mobile cards without BC7). */
export const ETC_LINE = `out uvec4 o;
${EAC_HELP}
uvec2 etc2rgb( vec3 c[ 16 ] ) {
  const vec2 MOD[ 8 ] = vec2[ 8 ]( vec2( 2.0, 8.0 ), vec2( 5.0, 17.0 ), vec2( 9.0, 29.0 ), vec2( 13.0, 42.0 ), vec2( 18.0, 60.0 ), vec2( 24.0, 80.0 ), vec2( 33.0, 106.0 ), vec2( 47.0, 183.0 ) );
  vec3 q00 = vec3( 0.0 ), q01 = vec3( 0.0 ), q10 = vec3( 0.0 ), q11 = vec3( 0.0 );
  for ( int k = 0; k < 16; k ++ ) {
    if ( k < 8 ) { if ( ( k & 3 ) < 2 ) q00 += c[ k ]; else q01 += c[ k ]; }
    else { if ( ( k & 3 ) < 2 ) q10 += c[ k ]; else q11 += c[ k ]; }
  }
  vec3 d0 = ( q00 + q01 ) - ( q10 + q11 ), d1 = ( q00 + q10 ) - ( q01 + q11 );
  int flip = dot( d1, d1 ) > dot( d0, d0 ) ? 1 : 0;
  vec3 a0 = ( flip == 0 ? q00 + q01 : q00 + q10 ) * 0.125, a1 = ( flip == 0 ? q10 + q11 : q01 + q11 ) * 0.125;
  ivec3 q0 = ivec3( clamp( round( a0 * ( 31.0 / 255.0 ) ), 0.0, 31.0 ) ), q1 = ivec3( clamp( round( a1 * ( 31.0 / 255.0 ) ), 0.0, 31.0 ) ), dq = q1 - q0;
  bool diff = all( greaterThanEqual( dq, ivec3( -4 ) ) ) && all( lessThanEqual( dq, ivec3( 3 ) ) );
  vec3 b0, b1; uint hdr;
  if ( diff ) {
    b0 = vec3( ( q0 << 3 ) | ( q0 >> 2 ) ); b1 = vec3( ( q1 << 3 ) | ( q1 >> 2 ) );
    hdr = ( uint( q0.r ) << 27 ) | ( ( uint( dq.r + 8 ) & 7u ) << 24 ) | ( uint( q0.g ) << 19 ) | ( ( uint( dq.g + 8 ) & 7u ) << 16 ) | ( uint( q0.b ) << 11 ) | ( ( uint( dq.b + 8 ) & 7u ) << 8 ) | 2u | uint( flip );
  } else {
    ivec3 p0 = ivec3( clamp( round( a0 * ( 15.0 / 255.0 ) ), 0.0, 15.0 ) ), p1 = ivec3( clamp( round( a1 * ( 15.0 / 255.0 ) ), 0.0, 15.0 ) );
    b0 = vec3( p0 * 17 ); b1 = vec3( p1 * 17 );
    hdr = ( uint( p0.r ) << 28 ) | ( uint( p1.r ) << 24 ) | ( uint( p0.g ) << 20 ) | ( uint( p1.g ) << 16 ) | ( uint( p0.b ) << 12 ) | ( uint( p1.b ) << 8 ) | uint( flip );
  }
  uint t0 = 0u, t1 = 0u, msb = 0u, lsb = 0u;
  for ( int sub = 0; sub < 2; sub ++ ) {
    vec3 base = sub == 0 ? b0 : b1; int ks[ 8 ]; float al[ 8 ];
    for ( int i = 0; i < 8; i ++ ) {
      int k = flip == 0 ? sub * 8 + i : ( i >> 1 ) * 4 + sub * 2 + ( i & 1 );
      ks[ i ] = k; vec3 dc = c[ k ] - base; float lum = ( dc.r + dc.g + dc.b ) * 0.3333333;
      if ( lum < 0.0 ) msb |= 1u << k;
      al[ i ] = abs( lum );
    }
    uint bt = 0u; float bse = 1e20;
    for ( int t = 0; t < 8; t ++ ) {
      float sm = MOD[ t ].x, bg = MOD[ t ].y, mid = 0.5 * ( sm + bg ), se = 0.0;
      for ( int i = 0; i < 8; i ++ ) { float d = ( al[ i ] > mid ? bg : sm ) - al[ i ]; se += d * d; }
      if ( se < bse ) { bse = se; bt = uint( t ); }
    }
    float mid = 0.5 * ( MOD[ bt ].x + MOD[ bt ].y );
    for ( int i = 0; i < 8; i ++ ) if ( al[ i ] > mid ) lsb |= 1u << ks[ i ];
    if ( sub == 0 ) t0 = bt; else t1 = bt;
  }
  return uvec2( bswap( hdr | ( t0 << 5 ) | ( t1 << 2 ) ), bswap( ( msb << 16 ) | lsb ) );
}
void main() {
  ivec2 at = ivec2( gl_FragCoord.xy ) * 4; vec3 rgb[ 16 ]; float a[ 16 ];
  for ( int k = 0; k < 16; k ++ ) { vec4 c = read( at + ivec2( k >> 2, k & 3 ) ); rgb[ k ] = c.rgb * 255.0; a[ k ] = c.a * 255.0; }
  o = uvec4( eac( a ), etc2rgb( rgb ) );
}`
/** Two channels a pixel as EAC RG11 (16 bytes/block, 11-bit output, matches BC5 layout for cards without RGTC). */
export const ETC_PAIR = `out uvec4 o;
${EAC_HELP}
void main() {
  ivec2 at = ivec2( gl_FragCoord.xy ) * 4; float r[ 16 ], g[ 16 ];
  for ( int k = 0; k < 16; k ++ ) { vec4 c = read( at + ivec2( k >> 2, k & 3 ) ); r[ k ] = c.r * 255.0; g[ k ] = c.g * 255.0; }
  o = uvec4( eac( r ), eac( g ) );
}`

/** `colour` is seen, `data` is read as it is, `slope` is a normal map, of which two numbers are kept. */
export type Kind = 'colour' | 'data' | 'slope'
export type CompressMode = 'bptc' | 'etc' | 'none'
/** What this card can squeeze pictures into. Where the processor draws in its place, squeezed pictures bring the browser's drawing down, so they stay as they are. */
export function squeezes(gl: WebGL2RenderingContext): CompressMode {
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  if (/swiftshader/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))) return 'none'
  return gl.getExtension('EXT_texture_compression_bptc') && gl.getExtension('EXT_texture_compression_rgtc') ? 'bptc' : gl.getExtension('WEBGL_compressed_texture_etc') ? 'etc' : 'none'
}
type Pic = { url: string; kind: Kind; flip: boolean; repeat: boolean; whole: boolean; shown: THREE.ExternalTexture[]; on: WebGLTexture | null; at?: Promise<void>; /** Painted by the page itself, and gone once it is on the card. */ own?: Loose }
const CLAMPED = 'vec4 texel( ivec2 p ) { return texelFetch( uTile, min( p, textureSize( uTile, uLevel ) - 1 ), uLevel ); }\n'
/** Colour is averaged as light for the smaller sizes, then written down as the eye steps. */
const SEEN = `${CLAMPED}vec4 read( ivec2 p ) { vec4 c = texel( p ); return vec4( mix( c.rgb * 12.92, 1.055 * pow( max( c.rgb, vec3( 0.0031308 ) ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c.rgb ) ), c.a ); }\n`
/** One program that squeezes. The card builds it beside everything else. Asked whether it is done, it would hold the page until it is, so that comes last. */
export async function build(gl: WebGL2RenderingContext, src: string) {
  const p = gl.createProgram()!, beside = gl.getExtension('KHR_parallel_shader_compile')
  for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, HEAD + src]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s) }
  gl.linkProgram(p)
  if (beside) while (!gl.isContextLost() && !gl.getProgramParameter(p, beside.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 10))
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`squeezing pictures: ${gl.getProgramInfoLog(p)} ${gl.getAttachedShaders(p)!.map(s => gl.getShaderInfoLog(s)).join(' ')}`)
  return p
}
const BPTC_SEEN = 0x8e8d, BPTC = 0x8e8c, RGTC2 = 0x8dbd
const ETC2_SEEN = 0x9279, ETC2 = 0x9278, EAC_RG11 = 0x9272

/** Blocks across in the largest pictures there are, 2048 wide. */
const USUAL = 512

class Press {
  private r: THREE.WebGLRenderer | null = null; private gl!: WebGL2RenderingContext; private mode: CompressMode = 'none'; private ways = 1
  private programs = {} as Record<Kind, Promise<WebGLProgram>>; private bench: WebGLTexture | null = null; private room = [0, 0]; private frame!: WebGLFramebuffer; private pipe!: WebGLBuffer; private tray!: WebGLVertexArrayObject
  private ready!: () => void
  private started = new Promise<void>(r => { this.ready = r }); private pics = new Map<THREE.Texture, Pic>(); private pending = 0

  /** Whether textures are compressed natively on this card (BC7/BC5 or ETC2/EAC). */
  get compressed() { return this.mode !== 'none' }
  /** Active GPU texture compression path: 'bptc' (BC7/BC5), 'etc' (ETC2/EAC), or 'none' (half-size RGBA8 fallback). */
  get format(): CompressMode { return this.mode }
  /** True while textures are still being fetched, unpacked, or compressed on the card. */
  get busy() { return this.pending > 0 || spread.busy }
  /** Once, before anything is drawn. Once more after the card lost everything: all pictures come back. */
  start(r: THREE.WebGLRenderer) {
    const gl = (this.gl = r.getContext() as WebGL2RenderingContext), again = !!this.r, more = gl.getExtension('EXT_texture_filter_anisotropic'); this.r = r
    this.mode = squeezes(gl)
    this.ways = more ? Math.min(8, r.capabilities.getMaxAnisotropy()) : 1
    if (this.mode !== 'none') {
      const plain = `${CLAMPED}vec4 read( ivec2 p ) { return texel( p ); }\n`, [line, pair] = this.mode === 'etc' ? [ETC_LINE, ETC_PAIR] : [LINE, PAIR]
      this.programs = { colour: build(gl, SEEN + line), data: build(gl, plain + line), slope: build(gl, plain + pair) }
    }
    this.bench = null; this.room = [0, 0]; this.frame = gl.createFramebuffer()!; this.pipe = gl.createBuffer()!; this.tray = gl.createVertexArray()!
    this.ready()
    if (again) spread.drop(); spread.start(r)
    // What the page painted belongs to a place, and that is built anew.
    if (again) for (const [t, p] of this.pics) { p.on = null; for (const s of p.shown) s.sourceTexture = null; if (p.url) p.at = this.bring(p); else this.pics.delete(t) }
  }
  /** The texture is there at once and black until its picture is on the card. `whole` leaves it as it is: for pictures whose channels have nothing to do with each other. */
  take(url: string, kind: Kind, { repeat = true, flip = true, whole = false } = {}) {
    const p: Pic = { url, kind, flip, repeat, whole, shown: [], on: null }, tex = this.show(p)
    this.pics.set(tex, p); p.at = this.bring(p)
    return tex
  }
  /** The same for a picture that the page has painted: its pixels go to the card a piece at a time and lie there squeezed like all others. Where nothing gets squeezed it keeps its size, because it is made of letters. */
  painted(width: number, height: number, bytes: Uint8Array<ArrayBuffer>) {
    const p: Pic = { url: '', kind: 'colour', flip: false, repeat: false, whole: this.mode === 'none', shown: [], on: null, own: loose(width, height, bytes) }, tex = this.show(p)
    this.pics.set(tex, p); p.at = this.bring(p)
    return tex
  }
  /** One more texture that shows a picture. Its clones show it too, now or once it is there. */
  private show(p: Pic) {
    const tex = new THREE.ExternalTexture(p.on)
    if (p.kind === 'colour') tex.colorSpace = THREE.SRGBColorSpace
    // Tells the shaders of three.js that the third number of a slope has to be worked out.
    if (p.kind === 'slope') tex.format = THREE.RGFormat
    tex.clone = () => this.show(p)
    if (p.shown.length) {
      const off = () => { tex.removeEventListener('dispose', off); const i = p.shown.indexOf(tex); if (i > 0) p.shown.splice(i, 1) }
      tex.addEventListener('dispose', off)
    }
    p.shown.push(tex)
    return tex
  }
  /** One picture is on the card. */
  here(tex: THREE.Texture) { return this.pics.get(tex)?.at }
  /** Everything asked for so far is on the card. `step` hears how much of it is. */
  async settled(step?: (n: number) => void) {
    let done = 0; const seen = new Set<Pic>()
    for (let more: Pic[]; (more = [...this.pics.values()].filter(p => !seen.has(p))).length;) { for (const p of more) { seen.add(p); void p.at!.then(() => step?.(++done / seen.size)) } await Promise.all(more.map(p => p.at)) }
  }
  /** The card is through with everything it was given so far. */
  async caught() {
    const gl = this.gl, mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (!mark) return
    for (let i = 0; i < 500 && !gl.isContextLost() && gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED; i++) await new Promise(r => setTimeout(r, 4))
    gl.deleteSync(mark)
  }
  drop(tex: THREE.Texture) {
    const p = this.pics.get(tex); if (!p) return
    this.pics.delete(tex); if (p.on) this.gl.deleteTexture(p.on); p.on = null
    for (const t of p.shown.splice(0)) { t.sourceTexture = null; t.dispose() }
  }
  private async bring(p: Pic) {
    this.pending++
    try {
      const im = p.own ?? await pixels(p.url, p.flip); p.own = undefined; await this.started; const way = await this.programs[p.kind]
      try { await spread.run(this.squeeze(p, im, way)) } finally { im.close() }
    } catch (e) { console.error(`No picture ${p.url || 'painted here'}`, e) } finally { this.pending-- }
  }
  /** Makes room for blocks that are being worked out, so many across and down. */
  private lay(across: number, down: number) {
    const gl = this.gl; if (this.bench) gl.deleteTexture(this.bench)
    this.bench = gl.createTexture()!; this.room = [across, down]; gl.bindTexture(gl.TEXTURE_2D, this.bench); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, across, down)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pipe); gl.bufferData(gl.PIXEL_PACK_BUFFER, across * down * 16, gl.STREAM_COPY); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
  }
  /** Between two steps others draw: each step brings along all it needs. */
  private *squeeze(p: Pic, im: Loose, way: WebGLProgram) {
    if (!this.pics.has(p.shown[0])) return
    const { kind, repeat, whole } = p, gl = this.gl, { width: w, height: h } = im, seen = kind === 'colour', levels = Math.floor(Math.log2(Math.max(w, h))) + 1, plain = this.mode === 'none' || whole || w % 4 > 0 || h % 4 > 0
    const from = gl.createTexture()!, take = () => { gl.bindVertexArray(this.tray); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from) }
    take(); gl.texStorage2D(gl.TEXTURE_2D, levels, seen ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h)
    for (let y = 0; y < h; y += im.tall) { if (y) { yield; take() } im.put(gl, y) }
    gl.generateMipmap(gl.TEXTURE_2D)
    let to = from
    if (!plain) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST)
      const format = this.mode === 'etc' ? (kind === 'slope' ? EAC_RG11 : seen ? ETC2_SEEN : ETC2) : kind === 'slope' ? RGTC2 : seen ? BPTC_SEEN : BPTC
      const level = gl.getUniformLocation(way, 'uLevel'), tile = gl.getUniformLocation(way, 'uTile')
      if (this.room[0] < w / 4 || this.room[1] < h / 4) this.lay(Math.max(this.room[0], w / 4), Math.max(this.room[1], h / 4))
      to = gl.createTexture()!
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, to); gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h)
      for (let l = 0; l < levels; l++) {
        const lw = Math.max(1, w >> l), lh = Math.max(1, h >> l), bw = Math.ceil(lw / 4), bh = Math.ceil(lh / 4)
        // The two large sizes take a step each, all the small ones together one more.
        if (l < 3) yield
        take(); gl.useProgram(way); gl.uniform1i(tile, 0); gl.uniform1i(level, l)
        for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.SCISSOR_TEST, gl.CULL_FACE, gl.STENCIL_TEST]) gl.disable(c)
        gl.colorMask(true, true, true, true); gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bench, 0); gl.readBuffer(gl.COLOR_ATTACHMENT0)
        gl.viewport(0, 0, bw, bh); gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pipe); gl.readPixels(0, 0, bw, bh, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, to)
        gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, this.pipe); gl.compressedTexSubImage2D(gl.TEXTURE_2D, l, 0, 0, lw, lh, format, bw * bh * 16, 0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      }
      gl.deleteTexture(from)
    } else if (this.mode === 'none' && !whole && Math.max(w, h) > 512 && levels > 1) {
      // Without BC7 or ETC2, drop to mip 1 (quarter the memory) so shared-memory laptops do not choke on ~1.4 GB of uncompressed textures.
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.frame)
      gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, from, 1)
      if (gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
        const tw = Math.max(1, w >> 1), th = Math.max(1, h >> 1), tl = levels - 1
        to = gl.createTexture()!
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, to); gl.texStorage2D(gl.TEXTURE_2D, tl, seen ? gl.SRGB8_ALPHA8 : gl.RGBA8, tw, th)
        for (let l = 0; l < tl; l++) {
          gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, from, l + 1); gl.readBuffer(gl.COLOR_ATTACHMENT0)
          gl.copyTexSubImage2D(gl.TEXTURE_2D, l, 0, 0, 0, 0, Math.max(1, tw >> l), Math.max(1, th >> l))
        }
        gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0)
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.deleteTexture(from)
      } else {
        gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0)
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
      }
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    if (this.ways > 1) gl.texParameterf(gl.TEXTURE_2D, 0x84fe, this.ways)
    // The signs of a whole town took more room than any picture that comes later does.
    if (this.room[0] * this.room[1] > USUAL * USUAL) this.lay(USUAL, USUAL)
    gl.bindTexture(gl.TEXTURE_2D, null); gl.bindVertexArray(null)
    // Nobody wants it any more.
    if (!this.pics.has(p.shown[0])) { gl.deleteTexture(to); return }
    if (p.on) gl.deleteTexture(p.on)
    p.on = to; for (const t of p.shown) t.sourceTexture = to
  }
}
export const press = new Press()

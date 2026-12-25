/** Pictures the graphics card squeezes itself, sixteen pixels into sixteen bytes: a quarter of the room, nothing extra to download, no copy kept in the page. */
import * as THREE from 'three'
import { pixels, type Loose } from '../carrier.ts'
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

/** `colour` is seen, `data` is read as it is, `slope` is a normal map, of which two numbers are kept. */
export type Kind = 'colour' | 'data' | 'slope'
type Pic = { url: string; kind: Kind; flip: boolean; repeat: boolean; whole: boolean; shown: THREE.ExternalTexture[]; on: WebGLTexture | null; at?: Promise<void> }
const CLAMPED = 'vec4 texel( ivec2 p ) { return texelFetch( uTile, min( p, textureSize( uTile, uLevel ) - 1 ), uLevel ); }\n'
/** Colour is averaged as light for the smaller sizes, then written down as the eye steps. */
const SEEN = `${CLAMPED}vec4 read( ivec2 p ) { vec4 c = texel( p ); return vec4( mix( c.rgb * 12.92, 1.055 * pow( c.rgb, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c.rgb ) ), c.a ); }\n`
/** So many pixels go up in one step. */
const BITE = 1 << 19
const BPTC_SEEN = 0x8e8d, BPTC = 0x8e8c, RGTC2 = 0x8dbd

class Press {
  private r: THREE.WebGLRenderer | null = null; private gl!: WebGL2RenderingContext; private able = false; private ways = 1
  private programs = new Map<string, WebGLProgram>(); private bench: WebGLTexture | null = null; private room = 0; private frame!: WebGLFramebuffer; private pipe!: WebGLBuffer; private tray!: WebGLVertexArrayObject
  private ready!: () => void
  private started = new Promise<void>(r => { this.ready = r }); private pics = new Map<THREE.Texture, Pic>()

  /** Whether textures are compressed natively on this card. */
  get compressed() { return this.able }
  /** Once, before anything is drawn. Once more after the card lost everything: all pictures come back. */
  start(r: THREE.WebGLRenderer) {
    const gl = (this.gl = r.getContext() as WebGL2RenderingContext), again = !!this.r, more = gl.getExtension('EXT_texture_filter_anisotropic'); this.r = r
    this.able = !!gl.getExtension('EXT_texture_compression_bptc') && !!gl.getExtension('EXT_texture_compression_rgtc'); this.ways = more ? Math.min(8, r.capabilities.getMaxAnisotropy()) : 1
    this.programs.clear(); this.bench = null; this.room = 0; this.frame = gl.createFramebuffer()!; this.pipe = gl.createBuffer()!; this.tray = gl.createVertexArray()!
    this.ready()
    if (again) spread.drop(); spread.start(r)
    if (again) for (const p of this.pics.values()) { p.on = null; p.at = this.bring(p) }
  }
  /** The texture is there at once and black until its picture is on the card. `whole` leaves it as it is: for pictures whose channels have nothing to do with each other. */
  take(url: string, kind: Kind, { repeat = true, flip = true, whole = false } = {}) {
    const p: Pic = { url, kind, flip, repeat, whole, shown: [], on: null }, tex = this.show(p)
    this.pics.set(tex, p); p.at = this.bring(p)
    return tex
  }
  /** One more texture that shows a picture. Its clones show it too, now or once it is there. */
  private show(p: Pic) {
    const tex = new THREE.ExternalTexture(p.on)
    if (p.kind === 'colour') tex.colorSpace = THREE.SRGBColorSpace
    // Tells the shaders of three.js that the third number of a slope has to be worked out.
    if (p.kind === 'slope') tex.format = THREE.RGFormat
    tex.clone = () => this.show(p); p.shown.push(tex)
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
    this.pics.delete(tex); if (p.on) this.gl.deleteTexture(p.on)
    for (const t of p.shown) { t.sourceTexture = null; t.dispose() }
  }
  private async bring(p: Pic) {
    try {
      const im = await pixels(p.url, p.flip); await this.started
      try { await spread.run(this.squeeze(p, im)) } finally { im.close() }
    } catch (e) { console.error(`No picture ${p.url}`, e) }
  }
  private program(kind: Kind) {
    const key = kind === 'slope' ? PAIR : LINE, read = kind === 'colour' ? SEEN : `${CLAMPED}vec4 read( ivec2 p ) { return texel( p ); }\n`, gl = this.gl
    let p = this.programs.get(kind)
    if (p) return p
    p = gl.createProgram()!
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, HEAD + read + key]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s) }
    gl.linkProgram(p); this.programs.set(kind, p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`squeezing pictures: ${gl.getProgramInfoLog(p)}`)
    return p
  }
  /** Between two steps others draw: each step brings along all it needs. */
  private *squeeze(p: Pic, im: Loose) {
    if (!this.pics.has(p.shown[0])) return
    const { kind, repeat, whole } = p, gl = this.gl, { width: w, height: h } = im, seen = kind === 'colour', levels = Math.floor(Math.log2(Math.max(w, h))) + 1, plain = !this.able || whole || w % 4 > 0 || h % 4 > 0
    const from = gl.createTexture()!, take = () => { gl.bindVertexArray(this.tray); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from) }
    take(); gl.texStorage2D(gl.TEXTURE_2D, levels, seen ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h)
    const rows = Math.max(16, Math.floor(BITE / w))
    for (let y = 0; y < h; y += rows) { if (y) { yield; take() } im.put(gl, y, Math.min(rows, h - y)) }
    gl.generateMipmap(gl.TEXTURE_2D)
    let to = from
    if (!plain) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST)
      const way = this.program(kind), format = kind === 'slope' ? RGTC2 : seen ? BPTC_SEEN : BPTC, side = Math.max(w, h) / 4, level = gl.getUniformLocation(way, 'uLevel'), tile = gl.getUniformLocation(way, 'uTile')
      if (this.room < side) {
        if (this.bench) gl.deleteTexture(this.bench)
        this.bench = gl.createTexture()!; this.room = side; gl.bindTexture(gl.TEXTURE_2D, this.bench); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, side, side)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pipe); gl.bufferData(gl.PIXEL_PACK_BUFFER, side * side * 16, gl.STREAM_COPY); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
      }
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
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    if (this.ways > 1) gl.texParameterf(gl.TEXTURE_2D, 0x84fe, this.ways)
    gl.bindTexture(gl.TEXTURE_2D, null); gl.bindVertexArray(null)
    // Nobody wants it any more.
    if (!this.pics.has(p.shown[0])) { gl.deleteTexture(to); return }
    if (p.on) gl.deleteTexture(p.on)
    p.on = to; for (const t of p.shown) t.sourceTexture = to
  }
}
export const press = new Press()

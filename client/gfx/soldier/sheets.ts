/** The soldiers' pictures: three stacks of large sheets, filled a tile at a time as people turn up. The card squeezes each tile itself, so nothing waits and all of them together stay small. */
import * as THREE from 'three'
import { HEAD, LINE, PAIR, picture, VERT } from '../squeeze.ts'

export const LAYERS = 11
const WIDE = 2048, TILE = 1024, WHOLE = 'vec3 whole( vec3 c ) { return mix( c / 12.92, pow( ( c + 0.055 ) / 1.055, vec3( 2.4 ) ), step( 0.04045, c ) ); }\n'
/** Where a tile keeps what: colours as they are, the two slopes side by side, cloth, vest, gear and roughness in quarters. */
const READ = {
  colour: 'vec4 read( ivec2 p ) { return vec4( texelFetch( uTile, p, uLevel ).rgb, 1.0 ); }',
  slope: `vec4 read( ivec2 p ) { int w = ${TILE} >> uLevel; return vec4( texelFetch( uTile, p, uLevel ).r, texelFetch( uTile, p + ivec2( w, 0 ), uLevel ).r, 0.0, 1.0 ); }`,
  what: `vec4 read( ivec2 p ) { int w = ${TILE / 2} >> uLevel; return vec4( texelFetch( uTile, p, uLevel ).r, texelFetch( uTile, p + ivec2( w, 0 ), uLevel ).r, texelFetch( uTile, p + ivec2( 0, w ), uLevel ).r, texelFetch( uTile, p + w, uLevel ).r ); }`,
}
type Kind = keyof typeof READ
const PLAIN = 'out vec4 o; uniform ivec2 uFrom; void main() { o = read( ivec2( gl_FragCoord.xy ) - uFrom ); if ( uFrom.x < 0 ) o.a = 1.0; }'
const FORMATS = { colour: 0x8e8d, slope: 0x8dbd, what: 0x8e8c }

class Sheets {
  /** What the shader reads. They are there from the start, and fill up. */
  readonly colour = new THREE.ExternalTexture(); readonly slope = new THREE.ExternalTexture(); readonly what = new THREE.ExternalTexture()
  private r: THREE.WebGLRenderer | null = null; private gl!: WebGL2RenderingContext; private small = false
  private programs = {} as Record<Kind, WebGLProgram>; private bench!: WebGLTexture; private frame!: WebGLFramebuffer; private pipe!: WebGLBuffer; private tray!: WebGLVertexArrayObject
  private jobs: (() => void)[] = []; private tiles = new Map<string, Promise<void>>(); private spots = new Map<string, [number, number]>(); private running = false; private ready!: () => void
  private started = new Promise<void>(r => { this.ready = r })

  /** Needs the card once, before anybody is drawn, and again after the card has lost everything. */
  start(r: THREE.WebGLRenderer) {
    const gl = (this.gl = r.getContext() as WebGL2RenderingContext); this.r = r
    this.small = !gl.getExtension('EXT_texture_compression_bptc') || !gl.getExtension('EXT_texture_compression_rgtc')
    const tight = r.capabilities.getMaxAnisotropy(), more = gl.getExtension('EXT_texture_filter_anisotropic')
    for (const k of ['colour', 'slope', 'what'] as const) {
      const t = gl.createTexture()!, size = (k === 'what' ? WIDE / 2 : WIDE) >> +this.small, levels = Math.log2(size) - 2
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t)
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, this.small ? (k === 'colour' ? gl.SRGB8_ALPHA8 : gl.RGBA8) : FORMATS[k], size, size, LAYERS)
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      if (more) gl.texParameterf(gl.TEXTURE_2D_ARRAY, more.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, tight))
      this[k].sourceTexture = t
      const p = (this.programs[k] = gl.createProgram()!)
      for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, HEAD + WHOLE + READ[k] + (this.small ? PLAIN.replace('read(', k === 'colour' ? 'seen(' : 'read(').replace('out vec4 o;', 'out vec4 o; vec4 seen( ivec2 p ) { vec4 c = read( p ); return vec4( whole( c.rgb ), 1.0 ); }') : k === 'slope' ? PAIR : LINE)]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s) }
      gl.linkProgram(p)
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`soldier pictures: ${gl.getProgramInfoLog(p)} ${gl.getAttachedShaders(p)!.map(s => gl.getShaderInfoLog(s)).join(' ')}`)
    }
    this.bench = gl.createTexture()!; this.frame = gl.createFramebuffer()!; this.pipe = gl.createBuffer()!; this.tray = gl.createVertexArray()!
    gl.bindTexture(gl.TEXTURE_2D, this.bench); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, TILE / 4, TILE / 4); gl.bindTexture(gl.TEXTURE_2D, null)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pipe); gl.bufferData(gl.PIXEL_PACK_BUFFER, (TILE / 4) ** 2 * 16, gl.STREAM_COPY); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    r.resetState(); this.ready()
    this.jobs = []; this.running = false; this.tiles.clear(); for (const [name, at] of this.spots) void this.tile(name, ...at).catch(() => {})
  }
  /** One tile, in one quarter of one sheet: 0 top left, 1 top right, 2 below left, 3 below right. */
  tile(name: string, layer: number, quarter: number) {
    let p = this.tiles.get(name); this.spots.set(name, [layer, quarter])
    if (!p) this.tiles.set(name, (p = this.fetch(name, layer, quarter).catch(e => { this.tiles.delete(name); throw e })))
    return p
  }
  private async fetch(name: string, layer: number, quarter: number) {
    const get = async (k: Kind) => {
      const im = await picture(`/soldiers/${name}_${k === 'colour' ? 'c' : k === 'slope' ? 'n' : 'm'}.webp`)
      await this.started
      await new Promise<void>((done, bad) => { this.jobs.push(() => { try { this.squeeze(k, im, layer, quarter); done() } catch (e) { bad(e) } finally { im.close() } }); this.work() })
    }
    await Promise.all([get('colour'), get('slope'), get('what')])
  }
  /** A few at a time, so that somebody walking in during a match costs no frame. */
  private work() {
    if (this.running) return
    this.running = true
    const some = () => { const end = performance.now() + 4; do this.jobs.shift()!(); while (this.jobs.length && performance.now() < end); this.r!.resetState(); if (this.jobs.length) setTimeout(some, 4); else this.running = false }
    setTimeout(some, 0)
  }
  private squeeze(k: Kind, im: ImageBitmap, layer: number, quarter: number) {
    const gl = this.gl, p = this.programs[k], from = gl.createTexture(), full = k === 'what' ? TILE / 2 : TILE
    gl.bindVertexArray(this.tray); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST)
    gl.useProgram(p); gl.uniform1i(gl.getUniformLocation(p, 'uTile'), 0); const at = gl.getUniformLocation(p, 'uLevel')
    for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.SCISSOR_TEST, gl.CULL_FACE, gl.STENCIL_TEST]) gl.disable(c)
    gl.colorMask(true, true, true, true); gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame)
    const t = this[k].sourceTexture as WebGLTexture, x = quarter & 1, y = quarter >> 1
    if (this.small) {
      const size = full / 2, shift = gl.getUniformLocation(p, 'uFrom')
      for (let l = 0; size >> l >= 4; l++) {
        const w = size >> l; gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, l, layer)
        gl.viewport(x * w, y * w, w, w); gl.uniform1i(at, l + 1); gl.uniform2i(shift, x * w, y * w); gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
    } else {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bench, 0); gl.readBuffer(gl.COLOR_ATTACHMENT0)
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t)
      for (let l = 0; full >> l >= 4; l++) {
        const w = full >> l, b = w >> 2; gl.viewport(0, 0, b, b); gl.uniform1i(at, l); gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pipe); gl.readPixels(0, 0, b, b, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
        gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, this.pipe); gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, l, x * w, y * w, layer, w, w, 1, FORMATS[k], b * b * 16, 0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null)
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); gl.deleteTexture(from)
  }
}
export const sheets = new Sheets()

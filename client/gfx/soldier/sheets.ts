/** The soldiers' pictures: three stacks of large sheets, filled a tile at a time as people turn up. The card squeezes each tile itself, so nothing waits and all of them together stay small. */
import * as THREE from 'three'
import { pixels, type Loose } from '../../carrier.ts'
import { spread } from '../spread.ts'
import { build, ETC_LINE, ETC_PAIR, LINE, PAIR, squeezes, type CompressMode } from '../squeeze.ts'

export const LAYERS = 13
const WIDE = 2048, TILE = 1024, WHOLE = 'vec3 whole( vec3 c ) { return mix( c / 12.92, pow( max( ( c + 0.055 ) / 1.055, vec3( 0.04045 ) ), vec3( 2.4 ) ), step( 0.04045, c ) ); }\n'
/** Where a tile keeps what: colours as they are, the two slopes side by side, cloth, vest, gear and roughness in quarters. */
const READ = {
  colour: 'vec4 read( ivec2 p ) { return vec4( texelFetch( uTile, p, uLevel ).rgb, 1.0 ); }',
  slope: `vec4 read( ivec2 p ) { int w = ${TILE} >> uLevel; return vec4( texelFetch( uTile, p, uLevel ).r, texelFetch( uTile, p + ivec2( w, 0 ), uLevel ).r, 0.0, 1.0 ); }`,
  what: `vec4 read( ivec2 p ) { int w = ${TILE / 2} >> uLevel; return vec4( texelFetch( uTile, p, uLevel ).r, texelFetch( uTile, p + ivec2( w, 0 ), uLevel ).r, texelFetch( uTile, p + ivec2( 0, w ), uLevel ).r, texelFetch( uTile, p + w, uLevel ).r ); }`,
}
type Kind = keyof typeof READ
const PLAIN = 'out vec4 o; uniform ivec2 uFrom; void main() { o = read( ivec2( gl_FragCoord.xy ) - uFrom ); if ( uFrom.x < 0 ) o.a = 1.0; }'
export type SheetEncoder = 'line' | 'pair' | 'etc_line' | 'etc_pair' | 'plain'
export type SheetSpec = { format: number | null; enc: SheetEncoder; small: boolean }
const BPTC_SRGB = 0x8e8d, BPTC_RGBA = 0x8e8c, RGTC2 = 0x8dbd
const ETC2_SRGB = 0x9279, ETC2_RGBA = 0x9278, EAC_RG11 = 0x9272

/** Picks a TEXTURE_2D_ARRAY compressed format that this browser actually accepts.
 *  Firefox rejects COMPRESSED_RG_RGTC2 (0x8dbd) on TEXTURE_2D_ARRAY, so soldier normals fall back cleanly to EAC_RG11 (0x9272) or BPTC_RGBA (0x8e8c). */
export function pickSheetFormat(mode: CompressMode, kind: Kind, hasEtc: boolean, can3d: (fmt: number) => boolean): SheetSpec {
  const order: [number, SheetEncoder][] =
    mode === 'bptc'
      ? kind === 'colour'
        ? [[BPTC_SRGB, 'line'], ...(hasEtc ? [[ETC2_SRGB, 'etc_line'] as [number, SheetEncoder]] : [])]
        : kind === 'slope'
          ? [[RGTC2, 'pair'], ...(hasEtc ? [[EAC_RG11, 'etc_pair'] as [number, SheetEncoder]] : []), [BPTC_RGBA, 'line']]
          : [[BPTC_RGBA, 'line'], ...(hasEtc ? [[ETC2_RGBA, 'etc_line'] as [number, SheetEncoder]] : [])]
      : mode === 'etc'
        ? kind === 'colour'
          ? [[ETC2_SRGB, 'etc_line']]
          : kind === 'slope'
            ? [[EAC_RG11, 'etc_pair']]
            : [[ETC2_RGBA, 'etc_line']]
        : []
  for (const [format, enc] of order) if (can3d(format)) return { format, enc, small: false }
  return { format: null, enc: 'plain', small: true }
}

/** Drivers that need no help with a fresh stack. */
const SOUND = /direct3d|opengl|metal|apple/i
/** Fills a fresh squeezed stack with nothing, every size whole and in one go. Before anybody may look at one, a browser blanks it, and one that draws by Vulkan (on Android, on some Linux) reads for that far beyond the end of its own blank buffer: the card gives up, and the front page stays black. What was filled whole it leaves alone. */
function blank(gl: WebGL2RenderingContext, format: number, size: number, levels: number) {
  const room = (l: number) => ((size >> l) / 4) ** 2 * 16 * LAYERS, nothing = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, nothing); gl.bufferData(gl.PIXEL_UNPACK_BUFFER, room(0), gl.STATIC_DRAW)
  for (let l = 0; l < levels; l++) gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, 0, size >> l, size >> l, LAYERS, format, room(l), 0)
  gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.deleteBuffer(nothing)
}

class Sheets {
  /** What the shader reads. They are there from the start, and fill up. */
  readonly colour = new THREE.ExternalTexture(); readonly slope = new THREE.ExternalTexture(); readonly what = new THREE.ExternalTexture()
  private gl!: WebGL2RenderingContext; private spec = {} as Record<Kind, SheetSpec>
  private programs = {} as Record<Kind, Promise<WebGLProgram>>; private bench: WebGLTexture | null = null; private frame!: WebGLFramebuffer; private pipe: WebGLBuffer | null = null; private tray!: WebGLVertexArrayObject
  private tiles = new Map<string, Promise<void>>(); private spots = new Map<string, [number, number]>(); private ready!: () => void
  private started = new Promise<void>(r => { this.ready = r })

  /** Needs the card once, before anybody is drawn, and again after the card has lost everything. */
  start(r: THREE.WebGLRenderer) {
    const gl = (this.gl = r.getContext() as WebGL2RenderingContext)
    const mode = squeezes(gl), hasEtc = mode === 'etc' || !!gl.getExtension('WEBGL_compressed_texture_etc')
    const can3dCache = new Map<number, boolean>()
    const can3d = (fmt: number) => {
      if (can3dCache.has(fmt)) return can3dCache.get(fmt)!
      while (gl.getError() !== gl.NO_ERROR) {}
      const probe = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, probe)
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, fmt, 4, 4, 1)
      const ok = gl.getError() === gl.NO_ERROR
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); gl.deleteTexture(probe)
      while (gl.getError() !== gl.NO_ERROR) {}
      can3dCache.set(fmt, ok)
      return ok
    }
    const names = gl.getExtension('WEBGL_debug_renderer_info'), help = !SOUND.test(String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER)))
    const tight = r.capabilities.getMaxAnisotropy(), more = gl.getExtension('EXT_texture_filter_anisotropic')
    let anyCompressed = false
    for (const k of ['colour', 'slope', 'what'] as const) {
      const s = (this.spec[k] = pickSheetFormat(mode, k, hasEtc, can3d))
      if (!s.small) anyCompressed = true
      const t = gl.createTexture()!, size = (k === 'what' ? WIDE / 2 : WIDE) >> +s.small, levels = Math.log2(size) - 2
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t)
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, s.small ? (k === 'colour' ? gl.SRGB8_ALPHA8 : gl.RGBA8) : s.format!, size, size, LAYERS)
      if (!s.small && help) blank(gl, s.format!, size, levels)
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      if (more) gl.texParameterf(gl.TEXTURE_2D_ARRAY, more.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, tight))
      this[k].sourceTexture = t
      const enc =
        s.enc === 'plain'
          ? PLAIN.replace('read(', k === 'colour' ? 'seen(' : 'read(').replace('out vec4 o;', 'out vec4 o; vec4 seen( ivec2 p ) { vec4 c = read( p ); return vec4( whole( c.rgb ), 1.0 ); }')
          : s.enc === 'etc_pair' ? ETC_PAIR : s.enc === 'etc_line' ? ETC_LINE : s.enc === 'pair' ? PAIR : LINE
      this.programs[k] = build(gl, WHOLE + READ[k] + enc)
    }
    this.frame = gl.createFramebuffer()!; this.tray = gl.createVertexArray()!; this.bench = null; this.pipe = null
    if (anyCompressed) {
      this.bench = gl.createTexture()!; this.pipe = gl.createBuffer()!
      gl.bindTexture(gl.TEXTURE_2D, this.bench); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, TILE / 4, TILE / 4); gl.bindTexture(gl.TEXTURE_2D, null)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pipe); gl.bufferData(gl.PIXEL_PACK_BUFFER, (TILE / 4) ** 2 * 16, gl.STREAM_COPY); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    }
    r.resetState(); this.ready()
    this.tiles.clear(); for (const [name, at] of this.spots) void this.tile(name, ...at).catch(() => {})
  }
  /** One tile, in one quarter of one sheet: 0 top left, 1 top right, 2 below left, 3 below right. */
  tile(name: string, layer: number, quarter: number) {
    let p = this.tiles.get(name); this.spots.set(name, [layer, quarter])
    if (!p) this.tiles.set(name, (p = this.fetch(name, layer, quarter).catch(e => { this.tiles.delete(name); throw e })))
    return p
  }
  private async fetch(name: string, layer: number, quarter: number) {
    const get = async (k: Kind) => {
      const im = await pixels(`/soldiers/${name}_${k === 'colour' ? 'c' : k === 'slope' ? 'n' : 'm'}.webp`); await this.started; const way = await this.programs[k]
      try { await spread.run(this.squeeze(k, way, im, layer, quarter)) } finally { im.close() }
    }
    await Promise.all([get('colour'), get('slope'), get('what')])
  }
  private *squeeze(k: Kind, p: WebGLProgram, im: Loose, layer: number, quarter: number) {
    const gl = this.gl, from = gl.createTexture(), full = k === 'what' ? TILE / 2 : TILE
    const take = () => { gl.bindVertexArray(this.tray); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from) }
    take(); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(im.width, im.height))) + 1, gl.RGBA8, im.width, im.height)
    for (let y = 0; y < im.height; y += im.tall) { if (y) { yield; take() } im.put(gl, y) }
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST)
    yield; take()
    gl.useProgram(p); gl.uniform1i(gl.getUniformLocation(p, 'uTile'), 0); const at = gl.getUniformLocation(p, 'uLevel')
    for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.SCISSOR_TEST, gl.CULL_FACE, gl.STENCIL_TEST]) gl.disable(c)
    gl.colorMask(true, true, true, true); gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame)
    const t = this[k].sourceTexture as WebGLTexture, x = quarter & 1, y = quarter >> 1, spec = this.spec[k]
    if (spec.small) {
      const size = full / 2, shift = gl.getUniformLocation(p, 'uFrom')
      for (let l = 0; size >> l >= 4; l++) {
        const w = size >> l; gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, l, layer)
        gl.viewport(x * w, y * w, w, w); gl.uniform1i(at, l + 1); gl.uniform2i(shift, x * w, y * w); gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
    } else {
      const format = spec.format!
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bench!, 0); gl.readBuffer(gl.COLOR_ATTACHMENT0)
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t)
      for (let l = 0; full >> l >= 4; l++) {
        const w = full >> l, b = w >> 2; gl.viewport(0, 0, b, b); gl.uniform1i(at, l); gl.drawArrays(gl.TRIANGLES, 0, 3)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pipe!); gl.readPixels(0, 0, b, b, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
        gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, this.pipe!); gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, l, x * w, y * w, layer, w, w, 1, format, b * b * 16, 0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null)
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); gl.deleteTexture(from)
  }
}
export const sheets = new Sheets()

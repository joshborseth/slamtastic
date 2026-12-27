/** What runs in the page to look after its shaders: one part keeps every program the game builds, the other builds each again on its own and draws with it. */

export type Program = { vert: string; frag: string }
/** Before the page begins. Every program it links from then on is in `window.programs`, each once. */
export function keep() {
  const all = new Map<string, Program>(), texts = new WeakMap<WebGLShader, string>(), parts = new WeakMap<WebGLProgram, WebGLShader[]>(), P = WebGL2RenderingContext.prototype, { shaderSource, attachShader, linkProgram } = P
  P.shaderSource = function (s, text) { texts.set(s, text); shaderSource.call(this, s, text) }
  P.attachShader = function (p, s) { parts.set(p, [...(parts.get(p) ?? []), s]); attachShader.call(this, p, s) }
  P.linkProgram = function (p) { const [vert = '', frag = ''] = (parts.get(p) ?? []).map(s => texts.get(s) ?? ''); all.set(vert + frag, { vert, frag }); linkProgram.call(this, p) }
  // The game itself draws nothing here. Without a card that would take minutes for each map, and every program is drawn with on its own afterwards.
  for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'blitFramebuffer', 'generateMipmap'] as const) (P[k] as unknown) = () => {}
  Object.assign(window, { programs: () => [...all.values()] })
}

/** Builds each program and draws one triangle with it. Linking is not enough: on Windows the browser may leave Microsoft's compiler for the first drawing, and when that fails there all 3D of the page is gone.
 *  Says for each what is wrong with it, or ''. Pictures and blocks are there but empty: this is about whether it compiles, not what it looks like. */
export async function build(list: Program[]) {
  const said: string[] = []
  if (!String(WebGL2RenderingContext.prototype.drawArraysInstanced).includes('[native code]')) throw new Error('This page does not really draw, so nothing would be found here')
  for (const { vert, frag } of list) {
    // One context for each: what one program breaks must not be blamed on the next.
    const gl = new OffscreenCanvas(4, 4).getContext('webgl2', { antialias: false }), wrong: string[] = []
    if (!gl) { said.push('no 3D'); continue }
    for (const x of gl.getSupportedExtensions() ?? []) gl.getExtension(x)
    const p = gl.createProgram(), shaders = ([[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const).map(([kind, text]) => { const s = gl.createShader(kind)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); return s })
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) wrong.push(`does not link: ${gl.getProgramInfoLog(p)} ${shaders.map(s => gl.getShaderInfoLog(s) ?? '').join(' ')}`)
    else {
      gl.useProgram(p)
      // Two kinds of picture in one place are an error of their own, so each input gets a place and a picture of its kind.
      let unit = 0
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
        const u = gl.getActiveUniform(p, i)!, deep = u.type === gl.SAMPLER_2D_SHADOW || u.type === gl.SAMPLER_CUBE_SHADOW || u.type === gl.SAMPLER_2D_ARRAY_SHADOW
        const flat = [gl.SAMPLER_2D, gl.SAMPLER_2D_SHADOW, gl.INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_2D].includes(u.type as never), cube = [gl.SAMPLER_CUBE, gl.SAMPLER_CUBE_SHADOW, gl.INT_SAMPLER_CUBE, gl.UNSIGNED_INT_SAMPLER_CUBE].includes(u.type as never)
        const solid = [gl.SAMPLER_3D, gl.INT_SAMPLER_3D, gl.UNSIGNED_INT_SAMPLER_3D].includes(u.type as never), rows = [gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_ARRAY_SHADOW, gl.INT_SAMPLER_2D_ARRAY, gl.UNSIGNED_INT_SAMPLER_2D_ARRAY].includes(u.type as never)
        if (!flat && !cube && !solid && !rows) continue
        const whole = [gl.INT_SAMPLER_2D, gl.INT_SAMPLER_3D, gl.INT_SAMPLER_CUBE, gl.INT_SAMPLER_2D_ARRAY].includes(u.type as never), count = [gl.UNSIGNED_INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_3D, gl.UNSIGNED_INT_SAMPLER_CUBE, gl.UNSIGNED_INT_SAMPLER_2D_ARRAY].includes(u.type as never)
        const [inside, format, type] = deep ? [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT] : whole ? [gl.RGBA8I, gl.RGBA_INTEGER, gl.BYTE] : count ? [gl.RGBA8UI, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE]
        const to = cube ? gl.TEXTURE_CUBE_MAP : solid ? gl.TEXTURE_3D : rows ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, units = Int32Array.from({ length: u.size }, () => unit++)
        for (const at of units) {
          gl.activeTexture(gl.TEXTURE0 + at); gl.bindTexture(to, gl.createTexture())
          if (solid || rows) gl.texImage3D(to, 0, inside, 1, 1, 1, 0, format, type, null); else for (let k = 0; k < (cube ? 6 : 1); k++) gl.texImage2D(cube ? gl.TEXTURE_CUBE_MAP_POSITIVE_X + k : to, 0, inside, 1, 1, 0, format, type, null)
          gl.texParameteri(to, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(to, gl.TEXTURE_MAG_FILTER, gl.NEAREST); if (deep) gl.texParameteri(to, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
        }
        gl.uniform1iv(gl.getUniformLocation(p, u.name), units)
      }
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORM_BLOCKS); i < n; i++) { const b = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferData(gl.UNIFORM_BUFFER, gl.getActiveUniformBlockParameter(p, i, gl.UNIFORM_BLOCK_DATA_SIZE), gl.STATIC_DRAW); gl.uniformBlockBinding(p, i, i); gl.bindBufferBase(gl.UNIFORM_BUFFER, i, b) }
      // Numbers that are given to each instance alone would leave nothing to draw. A program that squeezes pictures writes whole numbers.
      const kind = /out\s+(?:highp\s+)?(uvec4|ivec4)/.exec(frag)?.[1], target = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, target)
      gl.texStorage2D(gl.TEXTURE_2D, 1, kind === 'uvec4' ? gl.RGBA32UI : kind === 'ivec4' ? gl.RGBA32I : gl.RGBA8, 4, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer()); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0); gl.viewport(0, 0, 4, 4)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, 1); gl.finish()
      const e = gl.getError(); if (e) wrong.push(e === gl.CONTEXT_LOST_WEBGL ? 'takes all 3D away when drawn' : `error ${e} when drawn: ${gl.getProgramInfoLog(p)}`)
    }
    await new Promise(r => setTimeout(r)); if (gl.isContextLost() && !wrong.length) wrong.push('takes all 3D away')
    said.push(wrong.join(' ')); gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
  return said
}
/** What draws 3D in this browser. */
export function card() { const gl = new OffscreenCanvas(1, 1).getContext('webgl2'), x = gl?.getExtension('WEBGL_debug_renderer_info'); return gl ? String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : 'no 3D' }

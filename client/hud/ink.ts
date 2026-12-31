/** Draws everything that lies over the picture, with the game's own renderer and in one go: the parts of the HUD say each frame what stands where, and the browser has nothing to paint. */
import * as THREE from 'three'
import { Sheet, type FaceName, type Piece } from './sheet.ts'

export const INK = 0xf7f8f8, WHITE = 0xffffff, SOFT = 0xccd0d3, ALARM = 0xff4a33, FIGHT = 0xffb02e, /** What is now, next or yours: the mint of the menus. */ HOT = 0x3ef2c8, NIGHT = 0x070708, /** Letters on something bright. */ DARK = 0x0b0f14, BLACK = 0
/** The two sides, as the player chose them, and both a little lighter for names over the picture. `sides` in settings.ts has the choice. */
export let OURS = 0x4db8ff, THEIRS = 0xff4a33, OUR_NAME = 0x9fdaff, THEIR_NAME = 0xff6652
export function dye(ours: string, theirs: string) {
  const light = (c: number, k: number) => [16, 8, 0].reduce((o, at) => o | (Math.round(((c >> at) & 255) * (1 - k) + 255 * k) << at), 0)
  OURS = parseInt(ours.slice(1), 16); THEIRS = parseInt(theirs.slice(1), 16); OUR_NAME = light(OURS, 0.44); THEIR_NAME = light(THEIRS, 0.16)
}
/** Slabs lean like the big letters do. */
export const LEAN = Math.tan((10 * Math.PI) / 180)
const MANY = 1500, WORDS = 16, KIND = { ink: 0, own: 1, slab: 2, arc: 3, plan: 4, lens: 5 } as const

const VERTEX = `
in vec2 position; in vec4 iAt, iUp, iMore, iTint; uniform vec2 uSize, uSheetSize;
out vec2 vAt, vUv; flat out vec4 vTint, vMore; flat out vec4 vBox;
void main() {
  vec2 p = position, ax = iAt.zw, ay = iUp.xy; float kind = mod( iUp.z, 16.0 ); vec2 size = vec2( length( ax ), length( ay ) );
  // Shapes get a pixel more on every side, for soft edges.
  if ( kind > 1.5 && kind < 3.5 ) p += ( p * 2.0 - 1.0 ) / max( size, vec2( 0.001 ) );
  vec2 at = iAt.xy + ax * p.x + ay * p.y;
  vAt = p * size; vBox = vec4( size, iUp.z, iUp.w ); vTint = iTint; vMore = iMore; vUv = mix( iMore.xy, iMore.zw, p ) / uSheetSize;
  gl_Position = vec4( at / uSize * vec2( 2.0, -2.0 ) + vec2( -1.0, 1.0 ), 0.0, 1.0 );
}`
const FRAGMENT = `
precision highp float;
in vec2 vAt, vUv; flat in vec4 vTint, vMore, vBox; uniform sampler2D uSheet, uPlan; uniform vec4 uClip, uTurn; uniform vec2 uPlanSize; uniform vec4 uMid; uniform float uCut;
out vec4 color;
float box( vec2 p, vec2 size ) { vec2 d = min( p, size - p ); return clamp( min( d.x, d.y ) + 0.5, 0.0, 1.0 ); }
void main() {
  float kind = mod( vBox.z, 16.0 ), more = vBox.w; vec4 o = vec4( 0.0 );
  if ( kind < 0.5 ) { vec4 t = textureLod( uSheet, vUv, 0.0 ); o = vec4( vTint.rgb * t.r, t.r + ( 1.0 - t.r ) * t.g * more ); }
  else if ( kind < 1.5 ) { o = textureLod( uSheet, vUv, 0.0 ); o.rgb = mix( o.rgb, o.aaa, more ); }
  else if ( kind < 2.5 ) {
    // more: over which part of its width it melts away towards both ends. vMore.x: how bright its rim is.
    float k = box( vAt, vBox.xy ); if ( more > 0.0 ) { float x = vAt.x / vBox.x; k *= smoothstep( 0.0, more, min( x, 1.0 - x ) ); }
    // vMore.yz: how much is cut off its left and right side towards the bottom, or below zero towards the top.
    float down = vAt.y / vBox.y; vec2 cut = mix( -vMore.yz * ( 1.0 - down ), vMore.yz * down, step( 0.0, vMore.yz ) ); if ( cut.x + cut.y > 0.0 ) k *= clamp( min( vAt.x - cut.x, vBox.x - cut.y - vAt.x ) + 0.5, 0.0, 1.0 );
    vec2 d = min( vAt, vBox.xy - vAt ); float in_ = min( d.x, d.y ); vec3 c = mix( vTint.rgb, vec3( 0.97 ), vMore.x * step( in_, 1.2 ) );
    // vMore.w: how thick its line is, and behind the point how solid the rest.
    if ( vMore.w > 0.0 ) k *= mix( fract( vMore.w ), 1.0, clamp( floor( vMore.w ) - in_ + 0.5, 0.0, 1.0 ) ); o = vec4( c * k, k );
  }
  else if ( kind < 3.5 ) {
    // An arc: from r0 to r1, about an angle, half as wide as it says. more: how soft its edge is in pixels, below zero it also fades outwards, like the cone of a lamp.
    vec2 p = vAt - vBox.xy * 0.5; float r = length( p ), soft = max( 1.0, abs( more ) ), a = abs( mod( atan( p.y, p.x ) - vMore.z + 9.42477796, 6.28318531 ) - 3.14159265 );
    float slim = vMore.w < 0.0 ? max( 0.0, 1.0 - pow( a / -vMore.w, 2.0 ) ) : 1.0, half_ = ( vMore.y - vMore.x ) * 0.5 * slim, mid = ( vMore.x + vMore.y ) * 0.5;
    float k = clamp( ( half_ - abs( r - mid ) ) / soft + 0.5, 0.0, 1.0 ); k *= clamp( ( abs( vMore.w ) - a ) * r / soft + 0.5, 0.0, 1.0 ); if ( slim <= 0.0 ) k = 0.0;
    if ( more < 0.0 ) k *= 1.0 - smoothstep( vMore.x, vMore.y, r ); o = vec4( vTint.rgb * k, k );
  }
  else if ( kind < 4.5 ) {
    // The place from above, turned with the player, on a dark ground with two corners cut off.
    vec2 d = min( vAt, vBox.xy - vAt ), p = vAt - uMid.xy; float cut = min( vBox.x - vAt.x + vAt.y, vAt.x + vBox.y - vAt.y ) - uCut, k = clamp( min( min( d.x, d.y ), cut * 0.7071 ) + 0.5, 0.0, 1.0 );
    vec2 uv = ( vec2( p.x * uTurn.x + p.y * uTurn.y, p.y * uTurn.x - p.x * uTurn.y ) * uTurn.z + uMid.zw ) / uPlanSize, on = step( vec2( 0.0 ), uv ) * step( uv, vec2( 1.0 ) ), s = uTurn.z / uPlanSize;
    // Four looks for each pixel, because the plan is finer than the small map.
    vec4 t = ( textureLod( uPlan, uv + s * vec2( 0.125, 0.375 ), 0.0 ) + textureLod( uPlan, uv + s * vec2( -0.375, 0.125 ), 0.0 ) + textureLod( uPlan, uv + s * vec2( 0.375, -0.125 ), 0.0 ) + textureLod( uPlan, uv - s * vec2( 0.125, 0.375 ), 0.0 ) ) * 0.25 * on.x * on.y;
    o = ( vec4( vTint.rgb, 1.0 ) * more * ( 1.0 - t.a ) + t ) * k;
  }
  else { float r = length( vAt - vBox.xy * 0.5 ) / vBox.y, k = mix( smoothstep( 0.385, 0.404, r ) * 0.5, 1.0, smoothstep( 0.404, 0.425, r ) ); o = vec4( vec3( 0.008, 0.012, 0.012 ) * k, k ); }
  if ( vBox.z > 15.5 ) { vec2 p = gl_FragCoord.xy, d = min( p - uClip.xy, uClip.zw - p ); o *= clamp( min( d.x, d.y ), 0.0, 1.0 ); }
  color = o * vTint.a;
}`

export class Ink {
  sheet: Sheet | null = null
  /** The canvas in pixels, one step of the HUD in pixels, and how thick the thinnest line is. */
  W = 1; H = 1; E = 16; px = 1
  /** How far things stay away from the sides, and from the upper and lower edge. On very wide screens the sides come closer together. */
  X = 0; Y = 0
  /** Everything drawn after this is set gets that much fainter. */
  fade = 1
  private all = new Float32Array(MANY * WORDS); private n = 0; private k = 1; private clip = 0
  private uniforms = { uSize: { value: new THREE.Vector2() }, uSheetSize: { value: new THREE.Vector2(1, 1) }, uSheet: { value: null as THREE.Texture | null }, uPlan: { value: null as THREE.Texture | null }, uPlanSize: { value: new THREE.Vector2(1, 1) }, uClip: { value: new THREE.Vector4() }, uTurn: { value: new THREE.Vector4(1, 0, 1, 0) }, uMid: { value: new THREE.Vector4() }, uCut: { value: 0 } }
  private list = new THREE.InstancedInterleavedBuffer(this.all, WORDS); private shape = new THREE.InstancedBufferGeometry(); private scene = new THREE.Scene(); private eye = new THREE.Camera(); private mesh: THREE.Mesh
  constructor() {
    this.shape.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2)); this.shape.setIndex([0, 2, 1, 1, 2, 3]); this.shape.boundingSphere = new THREE.Sphere(); this.list.setUsage(THREE.StreamDrawUsage)
    for (const [i, n] of ['iAt', 'iUp', 'iMore', 'iTint'].entries()) this.shape.setAttribute(n, new THREE.InterleavedBufferAttribute(this.list, 4, i * 4))
    this.mesh = new THREE.Mesh(this.shape, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.uniforms, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }))
    this.mesh.frustumCulled = false; this.scene.add(this.mesh)
  }
  /** Begins a new frame on a canvas of that size, and forgets the plan of the one before: a map that is over has let go of its own, and drawn once more it would be on the card for good. `em` is one step of the HUD in pixels, `edge` how much more room the player wants around it, as a part of the height. */
  begin(w: number, h: number, em: number, edge = 0) { this.X = Math.round(Math.max(0.017 * w, (w - 2 * h) / 2) + edge * h); this.Y = Math.round((0.02 + edge) * h); this.n = 0; this.W = w; this.H = h; this.E = em; this.px = Math.max(1, Math.round(em / 13)); this.k = this.sheet ? em / this.sheet.em : 1; this.fade = 1; this.clip = 0; this.uniforms.uPlan.value = null }
  get many() { return this.n }
  /** From now on everything is so much smaller, for what would not fit else. 1 / k takes it back. */
  shrink(k: number) { this.E *= k; this.k *= k }

  private put(x: number, y: number, ax: number, ay: number, bx: number, by: number, kind: number, more: number, u0: number, v0: number, u1: number, v1: number, c: number, a: number) {
    if (this.n >= MANY || a * this.fade < 0.004) return
    const d = this.all, i = this.n++ * WORDS
    d[i] = x; d[i + 1] = y; d[i + 2] = ax; d[i + 3] = ay; d[i + 4] = bx; d[i + 5] = by; d[i + 6] = kind + this.clip; d[i + 7] = more; d[i + 8] = u0; d[i + 9] = v0; d[i + 10] = u1; d[i + 11] = v1
    d[i + 12] = (c >> 16) / 255; d[i + 13] = ((c >> 8) & 255) / 255; d[i + 14] = (c & 255) / 255; d[i + 15] = a * this.fade
  }
  /** A filled box, from its upper left corner. `lean` is how far it leans to the right for each pixel of height, `melt` over which part of its width both ends melt away. */
  slab(x: number, y: number, w: number, h: number, c: number, a = 1, lean = 0, rim = 0, melt = 0) { if (w > 0) this.put(x + (lean * h) / 2, y, w, 0, -lean * h, h, KIND.slab, melt, rim, 0, 0, 0, c, a) }
  /** A box whose two sides lean by themselves: so much is cut off the left and the right one towards the bottom, or below zero towards the top. */
  plate(x: number, y: number, w: number, h: number, c: number, a = 1, left = LEAN * h, right = LEAN * h) { if (w > 0) this.put(x, y, w, 0, 0, h, KIND.slab, 0, 0, left, right, 0, c, a) }
  /** A box about its middle, turned clockwise, `hw` and `hd` half as wide and as high as it is. With `thick` it has a line of so many pixels, and `fill` says how solid the rest is. */
  quad(x: number, y: number, hw: number, hd: number, turn: number, c: number, a = 1, fill = 1, thick = 0) { const cos = Math.cos(turn), sin = Math.sin(turn); this.put(x - hw * cos + hd * sin, y - hw * sin - hd * cos, 2 * hw * cos, 2 * hw * sin, -2 * hd * sin, 2 * hd * cos, KIND.slab, 0, 0, 0, 0, thick && thick + Math.min(0.99, fill), c, a) }
  /** A straight line of some thickness. */
  line(x0: number, y0: number, x1: number, y1: number, thick: number, c: number, a = 1) { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * thick, ny = (dx / l) * thick; this.put(x0 - nx / 2, y0 - ny / 2, dx, dy, nx, ny, KIND.slab, 0, 0, 0, 0, 0, c, a) }
  /** Part of a ring about a place. Angles go clockwise from the right. With `slim` it runs out thinly to both sides. */
  arc(x: number, y: number, r0: number, r1: number, mid: number, half: number, c: number, a = 1, soft = 1, slim = false) { const r = r1 + Math.abs(soft) + 1; this.put(x - r, y - r, 2 * r, 0, 0, 2 * r, KIND.arc, soft, r0, r1, mid, slim ? -half : half, c, a) }
  /** Light that spreads from a place, strongest there. */
  cone(x: number, y: number, r: number, mid: number, half: number, c: number, a = 1) { this.put(x - r, y - r, 2 * r, 0, 0, 2 * r, KIND.arc, -1.5, 0, r, mid, half, c, a) }
  lens() { this.put(0, 0, this.W, 0, 0, this.H, KIND.lens, 0, 0, 0, 0, 0, BLACK, 1) }

  private piece(p: Piece, x: number, y: number, k: number, c: number, a: number, kind: number, more: number, flat = true, turn = 0) {
    let l = x + p.dx * k, t = y + p.dy * k; const w = p.w * k, h = p.h * k
    // At its own size a letter lies exactly on the pixels.
    if (flat && Math.abs(k - 1) < 0.02) { l = Math.round(l); t = Math.round(t); this.put(l, t, p.w, 0, 0, p.h, kind, more, p.x, p.y, p.x + p.w, p.y + p.h, c, a); return }
    if (!turn) { this.put(l, t, w, 0, 0, h, kind, more, p.x, p.y, p.x + p.w, p.y + p.h, c, a); return }
    const cos = Math.cos(turn), sin = Math.sin(turn), dx = p.dx * k, dy = p.dy * k; this.put(x + dx * cos - dy * sin, y + dx * sin + dy * cos, w * cos, w * sin, -h * sin, h * cos, kind, more, p.x, p.y, p.x + p.w, p.y + p.h, c, a)
  }
  wide(face: FaceName, s: string, scale = 1) { const f = this.sheet?.faces[face]; if (!f) return 0; return (this.sheet!.strange(s) ? (this.sheet!.word(face, s)?.go ?? 0) : f.wide(s)) * scale * this.k }
  cap(face: FaceName, scale = 1) { return (this.sheet?.faces[face].cap ?? 0) * scale * this.k }
  /** Writes. `y` is the middle of the capitals; `align` 0 begins at x, 0.5 stands in the middle of it, 1 ends there. Returns how wide it is. */
  text(face: FaceName, s: string, x: number, y: number, c: number, a = 1, align = 0, scale = 1, shade = 0.85) {
    const sheet = this.sheet, f = sheet?.faces[face]; if (!sheet || !f || !s) return 0
    const k = scale * this.k, w = this.wide(face, s, scale); let at = x - w * align; const base = y + (f.cap * k) / 2
    if (sheet.strange(s)) { const p = sheet.word(face, s); if (p) this.piece(p, at, base, k, c, a, KIND.ink, shade); return w }
    for (let i = 0; i < s.length; i++) { const q = s.charCodeAt(i), p = f.pieces[q]; if (!p) continue; if (i) at += f.kern(s.charCodeAt(i - 1), q) * k; if (p.w) this.piece(p, at, base, k, c, a, KIND.ink, shade); at += p.go * k }
    return w
  }
  /** A sign or shape about its middle, `size` pixels high. */
  sign(name: string, x: number, y: number, size: number, c: number, a = 1, shade = 0.85, turn = 0) { const p = this.sheet?.piece(name); if (p) this.piece(p, x, y, size / p.high, c, a, KIND.ink, shade, false, turn) }
  /** The same, seen in a mirror. */
  flipped(name: string, x: number, y: number, size: number, c: number, a = 1) { const p = this.sheet?.piece(name), k = p ? size / p.high : 0; if (p) this.put(x + p.w * k * 0.5, y + p.dy * k, -p.w * k, 0, 0, p.h * k, KIND.ink, 0.85, p.x, p.y, p.x + p.w, p.y + p.h, c, a) }
  /** Something with colours of its own. `glow` 0 to 1 turns it white. */
  own(name: string, x: number, y: number, size: number, a = 1, glow = 0) { const p = this.sheet?.piece(name); if (p) this.piece(p, x, y, size / p.high, WHITE, a, KIND.own, glow, false) }
  /** How wide a piece is when it is that high, without the rim. */
  across(name: string, size: number) { const p = this.sheet?.piece(name); return p ? ((p.w - (p.h - p.high)) * size) / p.high : 0 }

  /** Puts up the plan of a place inside a box: the middle of the turn on the screen, the same place on the plan, how far it is turned and how many pixels of the plan one pixel shows. */
  plan(t: THREE.Texture, x: number, y: number, w: number, h: number, cx: number, cy: number, u: number, v: number, turn: number, k: number, cut: number, ground: number) {
    const s = this.uniforms, i = t.image as { width: number; height: number }; s.uPlan.value = t; s.uPlanSize.value.set(i.width, i.height); s.uTurn.value.set(Math.cos(turn), Math.sin(turn), k, 0); s.uMid.value.set(cx - x, cy - y, u, v); s.uCut.value = cut; s.uClip.value.set(x, this.H - y - h, x + w, this.H - y)
    this.put(x, y, w, 0, 0, h, KIND.plan, ground, 0, 0, 0, 0, NIGHT, 1)
  }
  /** What is drawn from now on ends at the edges of the plan, or no longer does. */
  within(on: boolean) { this.clip = on ? 16 : 0 }

  /** Draws once what nobody can see, so the card has its program ready before the first fight. */
  warm(r: THREE.WebGLRenderer) { this.begin(1, 1, 1); this.slab(0, 0, 1, 1, BLACK, 0.005); this.draw(r); this.n = 0 }
  /** Everything goes to the screen, over what is there. */
  draw(r: THREE.WebGLRenderer) {
    const s = this.uniforms, sheet = this.sheet; if (!this.n || !sheet) return
    s.uSize.value.set(this.W, this.H); s.uSheet.value = sheet.texture; s.uSheetSize.value.set(sheet.canvas.width, sheet.canvas.height); s.uPlan.value ??= sheet.texture
    this.shape.instanceCount = this.n; this.list.clearUpdateRanges(); this.list.addUpdateRange(0, this.n * WORDS); this.list.needsUpdate = true
    r.setRenderTarget(null); r.render(this.scene, this.eye)
  }
}

/** Chooses a sensible quality, picture size and frame cap for this machine without asking, checks it once in the menu, and adjusts it once after the first match if it was wrong. A player's own choice is never overridden. */
import type { Quality } from './view.ts'

export type Tier = 'software' | 'low' | 'integrated' | 'apple' | 'mid' | 'high' | 'unknown'
export type Machine = {
  /** Unmasked or masked WebGL RENDERER string. */
  renderer: string
  /** Unmasked or masked WebGL VENDOR string. */
  vendor: string
  /** CSS viewport dimensions and devicePixelRatio. */
  width: number; height: number; dpr: number
  /** Screen refresh rate in Hz (0 if not yet measured). */
  hz: number
  /** navigator.hardwareConcurrency (0 if unknown). */
  cores: number
  /** navigator.deviceMemory in GB (0 if unavailable, as in Safari and Firefox). */
  memory: number
  /** Whether the card compresses textures natively (BC7/BC5, ASTC or ETC2). */
  compressed: boolean
  /** True for Safari (WebKit, not Chromium or Firefox). */
  safari: boolean
}
export type Choice = {
  quality: Quality
  /** Maximum 3D render DPR; the canvas and HUD still use the screen's own resolution. */
  maxDpr: number
  /** Maximum 3D pixel count (width * height) before quality scaling. */
  maxPixels: number
  /** Frame cap for even pacing on high-refresh screens (0 = uncapped). */
  cap: number
  /** Shared system memory (integrated or unified GPU): trims heavy VRAM extras. */
  sharedMemory: boolean
  tier: Tier
  /** Short plain-English reason shown in Settings. */
  why: string
}
export type SavedAuto = Choice & { renderer: string; probed: boolean; corrected: boolean }
export type Probe = { medianMs: number; p90Ms?: number; gpuMs: number | null; hz: number; frames: number }
export type MatchStats = { medianMs: number; p95Ms: number; gpuMs: number | null; avgPart: number; paceOn?: boolean; hz: number; seconds: number; frames: number }
export type Locks = { quality?: boolean; cap?: boolean }

export const DEFAULT_FIT = { maxDpr: 1.5, maxPixels: 2_350_000, sharedMemory: false } as const
const REFRESH = [60, 75, 90, 100, 120, 144, 165, 240] as const

/** Snaps a measured frame interval (ms) to a standard display refresh rate, or 0 when uncapped or too slow to hit vblank. */
export function snapHz(fastMs: number) {
  if (!(fastMs > 3.6 && fastMs < 19.5)) return 0
  const raw = 1000 / fastMs
  if (raw < 52) return 0
  let best = 0, near = Infinity
  for (const r of REFRESH) { const d = Math.abs(raw - r) / r; if (d < 0.06 && d < near) { near = d; best = r } }
  return best
}

/** Measures the display's refresh rate from a window of intervals so single-frame jitter or uncapped benchmarks never fake 240 Hz. */
export function stableHz(dts: readonly number[]) {
  if (dts.length < 16) return 0
  const a = snapHz(quantile(dts, 0.15)), b = snapHz(quantile(dts, 0.4))
  return a > 0 && a === b ? a : 0
}

/** An even half-rate frame cap for a high-refresh screen, chosen from CAPS so frames never judder at 70-90 fps on 120 Hz. */
export function evenCap(hz: number) {
  if (hz >= 220) return 120
  if (hz >= 135 && hz <= 155) return 72
  if (hz >= 100) return 60
  return 0
}

/** Classifies a graphics card from what the browser reports. */
export function classify(m: Pick<Machine, 'renderer' | 'vendor' | 'dpr' | 'cores' | 'memory' | 'safari'>): { tier: Tier; sharedMemory: boolean } {
  const r = m.renderer.trim(), v = m.vendor.trim(), both = `${r} ${v}`
  if (/swiftshader|llvmpipe|softpipe|lavapipe|basic render driver|software renderer|microsoft basic|svga3d|apple software/i.test(both)) return { tier: 'software', sharedMemory: true }
  if (/\bapple\s+m[1-9]\s*(max|ultra)\b/i.test(r)) return { tier: 'high', sharedMemory: true }
  if (/\bapple\s+m[1-9]\s*pro\b/i.test(r)) return { tier: 'mid', sharedMemory: true }
  if (/\bapple\s+m[1-9]\b/i.test(r) || /^apple\s+gpu$/i.test(r) || (/apple/i.test(both) && !/intel|amd|radeon|nvidia/i.test(both))) return { tier: 'apple', sharedMemory: true }
  if (/nvidia|geforce|gtx|rtx|quadro|titan/i.test(both)) {
    if (/\b(gt\s*\d{3,4}|gtx\s*[4-8]\d{2}|[6-9]\d{2}m|quadro\s*(k|nvs))\b/i.test(r)) return { tier: 'low', sharedMemory: false }
    if (/\b(mx\s*\d{3}|gtx\s*(950|960|1050)|rtx\s*2050)\b/i.test(r)) return { tier: 'integrated', sharedMemory: false }
    if (/\b(rtx\s*(20[789]0|30[6-9]0|40[6-9]0|50[6-9]0|a[4-6]000|\d{4}\s*ada)|gtx\s*1080\s*ti|titan)\b/i.test(r)) return { tier: 'high', sharedMemory: false }
    return { tier: 'mid', sharedMemory: false }
  }
  if (/amd|radeon|ati/i.test(both)) {
    if (/\brx\s*(6[789]\d0|7[789]\d0|90[78]0)\b|radeon\s+pro\s+w[67][789]00/i.test(r)) return { tier: 'high', sharedMemory: false }
    if (/\brx\s*(4[78]0|5[789]0|5[567]00|6[56]\d0|76\d0|vega\s*(56|64))\b|radeon\s+pro\s*(5[3567]00|w6[46]00|vega)/i.test(r)) return { tier: 'mid', sharedMemory: false }
    if (/\b(6[68]0m|7[468]0m|8[689]0m|rx\s*(5[56]0|6400)|vega\s*(8|9|10|11))\b|radeon\s*\(tm\)\s*graphics|\bamd\s+radeon\s+graphics\b/i.test(r)) return { tier: 'integrated', sharedMemory: !/\brx\s*(5[56]0|6400)\b/i.test(r) }
    return { tier: 'low', sharedMemory: true }
  }
  if (/intel|iris|uhd|hd\s*graphics|\barc\b/i.test(both)) {
    if (/\barc\s*[ab][57]\d0\b/i.test(r)) return { tier: 'mid', sharedMemory: false }
    if (/iris.*xe|\barc\b|intel.*graphics.*(1[2-4]0[vt]|mtl|arl|lnl)/i.test(r)) return { tier: 'integrated', sharedMemory: true }
    return { tier: 'low', sharedMemory: true }
  }
  if (/mali|adreno|powervr|immortalis|xclipse/i.test(both)) return { tier: 'low', sharedMemory: true }
  if ((m.memory > 0 && m.memory <= 4) || (m.cores > 0 && m.cores <= 4 && m.dpr > 1.25)) return { tier: 'low', sharedMemory: true }
  return { tier: 'unknown', sharedMemory: m.dpr >= 1.5 || m.safari }
}

/** First-start guess from browser and WebGL info alone, before measuring any frames. */
export function initialChoice(m: Machine): Choice {
  const { tier, sharedMemory } = classify(m), sharp = m.dpr >= 1.5
  let c: Choice
  switch (tier) {
    case 'high':
      c = { quality: 'balanced', maxDpr: 1.5, maxPixels: 3_700_000, cap: 0, sharedMemory, tier, why: sharedMemory && sharp ? 'Fast unified graphics, scaled for a sharp screen' : 'Fast graphics card' }
      break
    case 'mid':
      c = { quality: 'balanced', maxDpr: sharedMemory ? 1.35 : 1.5, maxPixels: sharedMemory ? 2_600_000 : 2_350_000, cap: 0, sharedMemory, tier, why: sharedMemory && sharp ? 'Balanced for laptop graphics on a sharp screen' : 'Balanced for this graphics card' }
      break
    case 'apple':
      c = { quality: 'balanced', maxDpr: 1.25, maxPixels: 2_080_000, cap: 0, sharedMemory: true, tier, why: sharp ? 'Balanced for Apple graphics, scaled for a sharp screen' : 'Balanced for Apple graphics' }
      break
    case 'integrated':
      c = { quality: 'competitive', maxDpr: 1, maxPixels: 1_550_000, cap: 0, sharedMemory, tier, why: sharp ? 'Competitive for integrated graphics, scaled for a sharp screen' : 'Competitive for integrated graphics' }
      break
    case 'low':
      c = { quality: 'competitive', maxDpr: 1, maxPixels: 1_150_000, cap: 0, sharedMemory, tier, why: 'Competitive at lower resolution for integrated graphics' }
      break
    case 'software':
      c = { quality: 'competitive', maxDpr: 1, maxPixels: 921_600, cap: 0, sharedMemory: true, tier, why: 'Competitive at 720p: drawing on the processor' }
      break
    default:
      c = { quality: 'balanced', maxDpr: 1.25, maxPixels: 2_080_000, cap: 0, sharedMemory, tier, why: sharp ? 'Balanced for a sharp screen, card name hidden' : 'Balanced while checking speed' }
  }
  if (!m.compressed && m.memory > 0 && m.memory <= 4 && c.quality === 'balanced') {
    c = { ...c, quality: 'competitive', maxDpr: 1, maxPixels: Math.min(c.maxPixels, 1_300_000), why: 'Competitive for limited memory without compressed textures' }
  }
  return c
}

/** Checks the initial guess once the menu is completely quiet (nothing loading or compiling, 1 s without a long frame).
 *  Judges by GPU time when available, else wall median — never by the worst tenth. When in doubt keeps the first guess and leaves finer changes to the post-match check. */
export function refineFromProbe(current: Choice, probe: Probe, locks: Locks = {}): Choice {
  if (probe.frames < 12) return current
  const out = { ...current }, hz = probe.hz, half = evenCap(hz)
  const slow = probe.gpuMs !== null ? probe.gpuMs > 15.5 : probe.medianMs > 24
  const verySlow = probe.gpuMs !== null ? probe.gpuMs > 25 : probe.medianMs > 36

  // Clearly unable to hold 60 fps even in the quiet gun room: step down before the first match.
  if (slow) {
    if (!locks.quality && out.quality !== 'competitive') {
      out.quality = 'competitive'; out.maxDpr = Math.min(out.maxDpr, 1); out.maxPixels = Math.min(out.maxPixels, verySlow ? 1_150_000 : 1_550_000)
      out.why = 'Lowered to Competitive after measuring quiet menu speed'
    } else {
      const nextPx = verySlow ? 921_600 : Math.min(out.maxPixels, 1_150_000)
      if (nextPx < out.maxPixels) { out.maxPixels = nextPx; out.maxDpr = Math.min(out.maxDpr, 1); out.why = 'Lowered picture size after measuring quiet menu speed' }
    }
    return out
  }

  // On a 120+ Hz sharp screen, try holding native refresh via picture size down to the sharp-screen floor (~0.7x) before ever considering a 60 fps cap.
  if (half > 0 && out.sharedMemory && out.quality === 'balanced') {
    const nativeMs = 1000 / hz
    const missesNative = probe.gpuMs !== null ? probe.gpuMs > nativeMs * 0.92 : probe.medianMs > nativeMs * 1.15
    if (missesNative && out.maxPixels > 1_550_000) {
      out.maxPixels = Math.max(1_550_000, Math.round(out.maxPixels * 0.72))
      out.maxDpr = Math.min(out.maxDpr, 1.15)
      out.why = `Balanced, scaled down to hold high frame rates on ${hz} Hz`
      return out
    }
  }

  // Masked Apple GPU or unknown card that turned out to be genuinely fast (e.g. M3/M4 Pro/Max).
  if ((out.tier === 'apple' || out.tier === 'unknown') && out.quality === 'balanced') {
    const fast = probe.gpuMs !== null ? probe.gpuMs < 4.5 : hz >= 100 && probe.medianMs <= (1000 / hz) * 1.08
    if (fast && out.maxPixels < 2_600_000) {
      out.maxDpr = Math.max(out.maxDpr, 1.35); out.maxPixels = 2_600_000
      out.why = hz >= 100 ? `Balanced, crisp scale for a fast ${hz} Hz display` : 'Balanced, raised picture size after checking speed'
    }
  }
  return out
}

/** Quiet one-time adjustment after the first real match if actual 4v4 load proved our choice wrong.
 *  Struggling means falling below 60 fps (or the player's lower limit) while dynamic resolution is already near its floor.
 *  On 120+ Hz screens, 60 fps lock is only the last resort: first trim picture size toward ~0.7x, allow 80-100 fps uncapped, and lock only when median stays above ~12 ms at the floor. */
export function refineAfterMatch(current: Choice, stats: MatchStats, locks: Locks = {}): Choice {
  if (stats.seconds < 15 || stats.frames < 240) return current
  const out = { ...current }, hz = stats.hz, half = evenCap(hz), paceOn = stats.paceOn ?? true
  const floorFps = out.cap > 0 && out.cap < 60 ? out.cap : 60
  const floorMs = 1000 / floorFps
  const belowFloor = stats.medianMs > floorMs * 1.05
  const atPaceFloor = !paceOn || stats.avgPart <= 0.62
  const struggling = belowFloor && atPaceFloor

  // Struggled below 60 fps (or player limit) even at the dynamic-resolution floor: step down once quietly.
  if (struggling) {
    if (!locks.quality && out.quality === 'cinematic') {
      out.quality = 'balanced'; out.why = 'Lowered to Balanced after the first match'
      return out
    }
    if (!locks.quality && out.quality === 'balanced') {
      out.quality = 'competitive'; out.maxDpr = Math.min(out.maxDpr, 1); out.maxPixels = Math.min(out.maxPixels, 1_550_000)
      out.why = 'Lowered to Competitive after the first match'
      return out
    }
    const nextPx = Math.max(921_600, Math.round(out.maxPixels * 0.78))
    if (nextPx < out.maxPixels) { out.maxPixels = nextPx; out.maxDpr = Math.min(out.maxDpr, 1); out.why = 'Lowered picture size after the first match' }
    if (half > 0 && !locks.cap && out.cap === 0) out.cap = half
    return out
  }

  // High-refresh screen (120/144/240 Hz): hold native by picture size down to ~0.7x, let 80-100+ fps run unlocked, and lock to half-rate only if median stays above 12 ms at the floor.
  if (half > 0 && out.cap === 0 && !locks.cap && stats.medianMs > 12.0) {
    const atHighFloor = !paceOn || stats.avgPart <= 0.75 || out.maxPixels <= 1_550_000
    if (!atHighFloor && out.sharedMemory) {
      out.maxPixels = Math.max(1_550_000, Math.round(out.maxPixels * 0.72))
      out.maxDpr = Math.min(out.maxDpr, 1.15)
      out.why = `Scaled picture down after the first match to hold higher frame rates on ${hz} Hz`
      return out
    }
    out.cap = half
    out.why = `Locked to ${half} fps on ${hz} Hz after staying below 83 fps at the picture-size floor`
    return out
  }

  // Started conservatively on Competitive, yet the real match had huge headroom: step up quietly to Balanced.
  const headroom = stats.avgPart > 0.96 && stats.p95Ms < 13 && (stats.gpuMs !== null ? stats.gpuMs < 6.5 : hz >= 90 && stats.medianMs <= (1000 / hz) * 1.08)
  if (!locks.quality && out.quality === 'competitive' && out.tier !== 'software' && headroom) {
    out.quality = 'balanced'; out.maxPixels = Math.max(out.maxPixels, 2_080_000)
    out.why = 'Raised to Balanced after the first match ran with room to spare'
  }
  return out
}

/** Separates the screen canvas size (always native DPR so HUD and menus stay crisp) from the 3D render size. */
export function renderDimensions(width: number, height: number, dpr: number, qualityScale: number, maxDpr: number, maxPixels: number, maxSide = 4096) {
  const safeDpr = Math.max(1, dpr || 1), screenDpr = Math.min(safeDpr, 2.5)
  const screenW = Math.min(maxSide, Math.max(16, Math.round(width * screenDpr)))
  const screenH = Math.min(maxSide, Math.max(16, Math.round(height * screenDpr)))
  const dpr3d = Math.min(safeDpr, maxDpr) * qualityScale
  let w = Math.max(16, Math.round(width * dpr3d)), h = Math.max(16, Math.round(height * dpr3d))
  const capPx = maxPixels * (qualityScale > 1 ? qualityScale * qualityScale : 1)
  if (w * h > capPx) { const k = Math.sqrt(capPx / (w * h)); w = Math.max(16, Math.round(w * k)); h = Math.max(16, Math.round(h * k)) }
  w = Math.min(maxSide, Math.max(16, w & ~1)); h = Math.min(maxSide, Math.max(16, h & ~1))
  return { screenW, screenH, renderW: w, renderH: h }
}

/** Baseline fit when a player manually picks a quality, so turning quality up on a sharp screen also gives a sharper picture. */
export function manualFit(quality: Quality, current: Choice) {
  if (quality === 'cinematic') return { maxDpr: Math.max(current.maxDpr, 1.5), maxPixels: Math.max(current.maxPixels, 3_700_000), sharedMemory: current.sharedMemory }
  if (quality === 'balanced') return { maxDpr: Math.max(current.maxDpr, current.sharedMemory ? 1.25 : 1.5), maxPixels: Math.max(current.maxPixels, current.sharedMemory ? 2_080_000 : 2_350_000), sharedMemory: current.sharedMemory }
  return { maxDpr: Math.min(current.maxDpr, 1.25), maxPixels: Math.min(current.maxPixels, 2_080_000), sharedMemory: current.sharedMemory }
}

const NAMES: Record<Quality, string> = { competitive: 'Competitive', balanced: 'Balanced', cinematic: 'Cinematic' }

/** Plain-English line for Settings explaining what was chosen and why. */
export function describeChoice(choice: Choice, actualQuality: Quality, actualCap: number, renderW: number, renderH: number, screenW: number, screenH: number, locks: Locks) {
  const scaled = renderW < screenW - 2 || renderH < screenH - 2
  const size = scaled ? `${renderW}×${renderH} (HUD ${screenW}×${screenH})` : `${renderW}×${renderH}`
  const capNote = actualCap ? `, ${actualCap} fps limit` : ''
  if (locks.quality || locks.cap) {
    return `Your setting: ${NAMES[actualQuality]} at ${size}${capNote}. Auto recommended ${NAMES[choice.quality]}${choice.cap ? ` at ${choice.cap} fps` : ''} (${choice.why.toLowerCase()}).`
  }
  return `Chosen automatically: ${NAMES[actualQuality]} at ${size}${capNote} — ${choice.why}.`
}

/** Reads what this browser and WebGL2 context reveal about the machine. Safe in Safari and Firefox where some hints do not exist. */
export function probeMachine(gl: WebGL2RenderingContext, compressed: boolean): Machine {
  const dbg = gl.getExtension('WEBGL_debug_renderer_info')
  const renderer = String((dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '')
  const vendor = String((dbg && gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL)) || gl.getParameter(gl.VENDOR) || '')
  const nav = navigator as Navigator & { deviceMemory?: number }
  return {
    renderer, vendor, width: innerWidth, height: innerHeight, dpr: devicePixelRatio || 1, hz: 0,
    cores: nav.hardwareConcurrency || 0, memory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 0, compressed,
    safari: /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent),
  }
}

/** Optional GPU frame timer using EXT_disjoint_timer_query_webgl2 where present (Chrome/Edge); silent no-op in Safari and Firefox.
 *  Only one such question can run at a time, so there is one timer for the page, and it is Pace's. Asking whether an answer is there costs nothing; nobody ever waits for one. */
export class GpuTimer {
  private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
  private pending: { q: WebGLQuery; tag: number }[] = []; private active: WebGLQuery | null = null; private tag = 0; private samples: number[] = []
  /** Hears each time in milliseconds, with what `begin` was told about that frame. */
  heard: ((ms: number, tag: number) => void) | null = null
  constructor(private gl: WebGL2RenderingContext) {
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
  }
  get available() { return !!this.ext }
  begin(tag = 0) {
    if (!this.ext || this.active || this.pending.length >= 16) return
    const q = this.gl.createQuery(); if (!q) return
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q); this.active = q; this.tag = tag
  }
  end() {
    if (!this.ext || !this.active) return
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.pending.push({ q: this.active, tag: this.tag }); this.active = null
  }
  poll() {
    if (!this.ext || !this.pending.length) return
    const gl = this.gl, disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT)
    while (this.pending.length) {
      const { q, tag } = this.pending[0]
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break
      this.pending.shift()
      if (!disjoint) {
        const ms = Number(gl.getQueryParameter(q, gl.QUERY_RESULT)) / 1e6
        if (ms > 0.1 && ms < 200) { this.samples.push(ms); if (this.samples.length > 64) this.samples.shift(); this.heard?.(ms, tag) }
      }
      gl.deleteQuery(q)
    }
  }
  medianMs() {
    this.poll(); if (this.samples.length < 4) return null
    const s = [...this.samples].sort((a, b) => a - b); return s[s.length >> 1]
  }
  reset() {
    if (this.active) { this.gl.deleteQuery(this.active); this.active = null }
    for (const { q } of this.pending) this.gl.deleteQuery(q)
    this.pending = []; this.samples = []
    this.ext = this.gl.isContextLost() ? null : (this.gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null)
  }
}

/** Computes a sorted percentile (0..1) of a non-empty list. */
export const quantile = (xs: readonly number[], q: number) => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.max(0, Math.floor((s.length - 1) * q)))]
}

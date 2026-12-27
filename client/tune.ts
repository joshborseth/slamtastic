/** How much picture this machine can draw. It is guessed from the graphics card on the first start, measured once in the menu, and once more over the first match. What a player has chosen is never changed. */
import { DEFAULT_FIT, describeChoice, initialChoice, manualFit, probeMachine, quantile, refineAfterMatch, refineFromProbe, stableHz, type Choice } from './gfx/auto.ts'
import { isCompiling } from './gfx/passes.ts'
import { press } from './gfx/squeeze.ts'
import type { Quality, View } from './gfx/view.ts'
import { save, settings } from './settings.ts'

type Pin = { quality: Quality; cap: number }
const known = (v: unknown): v is Quality => v === 'competitive' || v === 'balanced' || v === 'cinematic', rate = (v: unknown) => { const n = Number(v ?? 0); return Number.isFinite(n) ? Math.max(0, n) : 0 }
/** `?quality=balanced&cap=60` in the address, or `window.pin`, holds everything still: a measurement has to measure what it was asked for. */
function asked(): Pin | null {
  const url = new URLSearchParams(location.search), q = url.get('quality'), pin = (window as { pin?: Quality | Partial<Pin> }).pin, { quality, cap } = typeof pin === 'object' ? pin : { quality: pin, cap: 0 }
  return known(q) ? { quality: q, cap: rate(url.get('cap')) } : known(quality) ? { quality, cap: rate(cap) } : null
}
/** How long a picture took, in ms, if that says anything: not after a pause, nor for two that came at once. */
const fair = (ms: number) => ms > 2 && ms < 120

export class Tune {
  /** How often the screen shows a new picture in a second, once that is known. */
  hz = 0; private beats: number[] = []
  /** The menu still makes something. What is measured meanwhile says nothing. */
  busy = false
  private pin = asked()
  /** The short measurement in the menu: since when nothing has been going on there, for how many ms without a hitch, and what is measured since. */
  private menu: { still: number; calm: number; since: number; took: number[] } | null = null
  /** The one over the first match. Its first `warm` seconds do not count. */
  private match: { took: number[]; frames: number; seconds: number; parts: number; warm: number } | null = null

  constructor(private view: View) {
    const { pin } = this, machine = probeMachine(view.renderer.getContext() as WebGL2RenderingContext, press.compressed)
    if (pin) {
      settings.quality = pin.quality; settings.cap = pin.cap; settings.pickedQuality = settings.pickedCap = true; if (settings.auto) settings.auto = { ...settings.auto, probed: true, corrected: true }
      view.configure(pin.quality, manualFit(pin.quality, { ...DEFAULT_FIT, ...pin, tier: 'mid', why: 'Pinned for test' })); return
    }
    if (settings.auto?.renderer === machine.renderer) this.apply(); else this.take(initialChoice(machine), { renderer: machine.renderer, probed: false, corrected: false })
  }
  private take(c: Choice, more: { renderer: string; probed: boolean; corrected: boolean }) {
    settings.auto = { ...c, ...more }; if (!settings.pickedQuality) settings.quality = c.quality; if (!settings.pickedCap) settings.cap = c.cap
    save(); this.apply()
  }
  private get picked() { return { quality: settings.pickedQuality, cap: settings.pickedCap } }
  /** The picture as it is chosen now. */
  apply() { const { auto, quality } = settings; if (this.pin) return; if (auto) this.view.configure(quality, settings.pickedQuality ? manualFit(quality, auto) : auto); else this.view.setQuality(quality) }
  /** What was chosen for this machine and why, for the settings. */
  get note() {
    const { auto, quality, cap } = settings, c = this.view.renderer.domElement, r = this.view.renderSize
    return this.pin ? `Pinned for testing: ${quality} at ${r.width}×${r.height}.` : auto ? describeChoice(auto, quality, cap, r.width, r.height, c.width, c.height, this.picked) : ''
  }

  /** Every picture the screen shows, drawn by us or left out, `ms` after the one before. Hitches and pages without a limit say nothing. */
  beat(ms: number) {
    if (ms <= 3.6 || ms >= 19.5) return
    this.beats.push(ms); if (this.beats.length > 30) this.beats.shift()
    if (this.beats.length >= 20) this.hz = stableHz(this.beats) || this.hz
  }
  /** The menu is up. */
  ready() { if (!this.pin && settings.auto && !settings.auto.probed) { this.view.pace.forget(); this.menu = { still: 0, calm: 0, since: 0, took: [] } } }
  /** Whether the menu is still to be measured, and whether that goes on right now: then no picture is left out. */
  get waits() { return !!this.menu }
  get measures() { return !!this.menu && !this.loaded }
  private get loaded() { return this.busy || press.busy || isCompiling() }
  /** With every picture, `here` in the menu or not. True when the choice has changed. */
  inMenu(now: number, dt: number, here: boolean) {
    const m = this.menu, ms = dt * 1000, { pace } = this.view; if (!m) return false
    if (!here || document.hidden) { this.menu = null; return false }
    if (this.loaded) { if (m.since) pace.forget(); m.still = m.calm = m.since = 0; m.took = []; return false }
    if (!m.since) {
      // One picture left out at 60 Hz (33 ms) is no hitch. It begins after a second without a longer one, or after 3.5 s on a machine that is always that slow.
      m.still ||= now; m.calm = ms > 55 ? 0 : m.calm + ms
      if (m.calm >= 1000 || now - m.still >= 3500) { m.since = now; pace.forget() }
      return false
    }
    if (fair(ms)) m.took.push(ms)
    if (m.took.length < 28 && now - m.since < 2000) return false
    const { auto } = settings, gpuMs = pace.medianMs(); this.menu = null; pace.forget(); if (!auto || auto.probed) return false
    this.hz = stableHz(m.took) || this.hz
    this.take(refineFromProbe(auto, { medianMs: quantile(m.took, 0.5), gpuMs, hz: this.hz, frames: m.took.length }, this.picked), { renderer: auto.renderer, probed: true, corrected: auto.corrected }); return true
  }
  /** We are in a match, or back in it. */
  played() { this.menu = null; if (!this.pin && !this.match && settings.auto && !settings.auto.corrected) { this.view.pace.forget(); this.match = { took: [], frames: 0, seconds: 0, parts: 0, warm: 3 } } }
  /** With every picture of it. */
  inMatch(dt: number) {
    const m = this.match, ms = dt * 1000; if (!m || document.hidden) return
    if (m.warm > 0) { m.warm -= dt; return }
    m.seconds += dt; m.parts += this.view.pace.part; m.frames++; if (fair(ms)) { if (m.took.length < 1800) m.took.push(ms); else m.took[m.frames % 1800] = ms }
  }
  /** It is over. Whoever has seen enough of it gets the picture set right once more, without a word. */
  over() {
    const m = this.match, { auto } = settings; this.match = null; if (!m || !auto || auto.corrected || m.seconds < 15 || m.frames < 240) return
    this.take(refineAfterMatch(auto, { medianMs: quantile(m.took, 0.5), p95Ms: quantile(m.took, 0.95), gpuMs: null, avgPart: m.parts / m.frames, paceOn: settings.smooth, hz: this.hz, seconds: m.seconds, frames: m.frames }, this.picked), { renderer: auto.renderer, probed: true, corrected: true })
  }
}

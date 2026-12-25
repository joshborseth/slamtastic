import { describe, expect, test } from 'bun:test'
import { classify, describeChoice, evenCap, initialChoice, manualFit, refineAfterMatch, refineFromProbe, renderDimensions, snapHz, stableHz, type Machine } from '../client/gfx/auto.ts'

const machine = (o: Partial<Machine> = {}): Machine => ({
  renderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 3GB Direct3D11 vs_5_0 ps_5_0)',
  vendor: 'Google Inc. (NVIDIA)',
  width: 1920, height: 1080, dpr: 1, hz: 0, cores: 12, memory: 8, compressed: true, safari: false,
  ...o,
})

describe('machine classification and first-start choice', () => {
  test('desktop GTX 1060 at 1080p stays Balanced at full native 1920x1080 with zero softening', () => {
    const m = machine()
    const c = initialChoice(m)
    expect(c.tier).toBe('mid')
    expect(c.quality).toBe('balanced')
    expect(c.sharedMemory).toBe(false)
    expect(c.cap).toBe(0)
    const d = renderDimensions(m.width, m.height, m.dpr, 1, c.maxDpr, c.maxPixels)
    expect(d).toEqual({ screenW: 1920, screenH: 1080, renderW: 1920, renderH: 1080 })
  })

  test('fast desktop RTX 4080 at 1440p gets Balanced at full native 2560x1440', () => {
    const m = machine({ renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4080)', width: 2560, height: 1440, dpr: 1 })
    const c = initialChoice(m)
    expect(c.tier).toBe('high')
    expect(c.quality).toBe('balanced')
    expect(c.sharedMemory).toBe(false)
    const d = renderDimensions(m.width, m.height, m.dpr, 1, c.maxDpr, c.maxPixels)
    expect(d).toEqual({ screenW: 2560, screenH: 1440, renderW: 2560, renderH: 1440 })
  })

  test('Safari masked Apple GPU on MacBook Pro 14 (dpr 2) draws HUD at 3024x1964 and scales 3D to ~1080p pixel count', () => {
    const m = machine({ renderer: 'Apple GPU', vendor: 'Apple Inc.', width: 1512, height: 982, dpr: 2, cores: 10, memory: 0, safari: true })
    const c = initialChoice(m)
    expect(c.tier).toBe('apple')
    expect(c.quality).toBe('balanced')
    expect(c.sharedMemory).toBe(true)
    expect(c.cap).toBe(0)
    const d = renderDimensions(m.width, m.height, m.dpr, 1, c.maxDpr, c.maxPixels)
    expect(d.screenW).toBe(3024)
    expect(d.screenH).toBe(1964)
    expect(d.renderW * d.renderH).toBeLessThanOrEqual(2_100_000)
    expect(d.renderW).toBeGreaterThanOrEqual(1700)
  })

  test('Apple M3 Max in Chrome/Firefox gets high tier with unified memory flag', () => {
    const m = machine({ renderer: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified Version)', vendor: 'Apple', width: 1728, height: 1117, dpr: 2 })
    const c = initialChoice(m)
    expect(c.tier).toBe('high')
    expect(c.quality).toBe('balanced')
    expect(c.sharedMemory).toBe(true)
    expect(c.cap).toBe(0)
    const d = renderDimensions(m.width, m.height, m.dpr, 1, c.maxDpr, c.maxPixels)
    expect(d.screenW).toBe(3456)
    expect(d.screenH).toBe(2234)
    expect(d.renderW).toBeGreaterThan(2200)
  })

  test('Intel Iris Xe and Intel UHD laptops start on Competitive uncapped with shared-memory budget', () => {
    const xe = initialChoice(machine({ renderer: 'Mesa Intel(R) Iris(R) Xe Graphics (ADL GT2)', vendor: 'Intel', width: 1440, height: 900, dpr: 2, hz: 120 }))
    expect(xe.tier).toBe('integrated')
    expect(xe.quality).toBe('competitive')
    expect(xe.sharedMemory).toBe(true)
    expect(xe.cap).toBe(0)
    const dXe = renderDimensions(1440, 900, 2, 1, xe.maxDpr, xe.maxPixels)
    expect(dXe).toEqual({ screenW: 2880, screenH: 1800, renderW: 1440, renderH: 900 })

    const uhd = initialChoice(machine({ renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', vendor: 'Intel', width: 1920, height: 1080, dpr: 1 }))
    expect(uhd.tier).toBe('low')
    expect(uhd.quality).toBe('competitive')
    expect(uhd.sharedMemory).toBe(true)
    expect(uhd.cap).toBe(0)
    expect(uhd.maxPixels).toBeLessThanOrEqual(1_200_000)
  })

  test('AMD Radeon 780M integrated vs RX 7800 XT discrete are separated cleanly', () => {
    expect(classify(machine({ renderer: 'AMD Radeon 780M Graphics', vendor: 'AMD' }))).toEqual({ tier: 'integrated', sharedMemory: true })
    expect(classify(machine({ renderer: 'AMD Radeon RX 7800 XT', vendor: 'AMD' }))).toEqual({ tier: 'high', sharedMemory: false })
  })

  test('software renderers and hidden low-RAM devices fall back cleanly', () => {
    const sw = initialChoice(machine({ renderer: 'Google SwiftShader', vendor: 'Google Inc.', compressed: false }))
    expect(sw.tier).toBe('software')
    expect(sw.quality).toBe('competitive')
    expect(sw.maxPixels).toBe(921_600)

    const lowRam = initialChoice(machine({ renderer: 'Masked WebGL', vendor: 'Masked', memory: 4, compressed: false }))
    expect(lowRam.quality).toBe('competitive')
    expect(lowRam.sharedMemory).toBe(true)
  })
})

describe('refresh rate snapping and even frame pacing', () => {
  test('snaps common screen rates and rejects slow, erratic, or uncapped GPU intervals', () => {
    expect(snapHz(16.67)).toBe(60)
    expect(snapHz(8.33)).toBe(120)
    expect(snapHz(6.94)).toBe(144)
    expect(snapHz(24)).toBe(0)
    // Uncapped benchmark rates (e.g. 185 fps = 5.4 ms, 290 fps = 3.4 ms) must NOT snap to 240 Hz!
    expect(snapHz(5.4)).toBe(0)
    expect(snapHz(3.4)).toBe(0)
    // Single-frame 4.1 ms glitch inside a 60 Hz stream must stay 60 Hz, never 240 Hz.
    expect(stableHz([4.1, ...Array(25).fill(16.67)])).toBe(60)
    // Erratic uncapped intervals (4..7 ms) must return 0.
    expect(stableHz(Array.from({ length: 24 }, (_, i) => 4.0 + (i % 7) * 0.6))).toBe(0)
    // Steady 120 Hz stream resolves cleanly to 120.
    expect(stableHz(Array(24).fill(8.33))).toBe(120)
  })

  test('picks exact half-rate caps for 120 Hz, 144 Hz and 240 Hz', () => {
    expect(evenCap(60)).toBe(0)
    expect(evenCap(120)).toBe(60)
    expect(evenCap(144)).toBe(72)
    expect(evenCap(240)).toBe(120)
  })
})

describe('menu probe and quiet post-match correction across real laptop and desktop profiles', () => {
  test('GTX 1060 at 60 Hz and 144 Hz (150 fps with Pace at 0.74) never drops quality or locks cap', () => {
    const start = initialChoice(machine())
    // Quiet menu with GPU timer at 5.5 ms (even with a noisy p90Ms spike) stays Balanced at full 1080p.
    const probed60 = refineFromProbe(start, { medianMs: 16.67, p90Ms: 42, gpuMs: 5.5, hz: 60, frames: 28 })
    expect(probed60).toEqual(start)

    // 60 Hz match holding 60 fps stays Balanced uncapped.
    const match60 = refineAfterMatch(probed60, { medianMs: 16.67, p95Ms: 17.4, gpuMs: 7.2, avgPart: 1.0, paceOn: true, hz: 60, seconds: 120, frames: 7200 })
    expect(match60.quality).toBe('balanced')
    expect(match60.cap).toBe(0)
    expect(match60.maxPixels).toBe(start.maxPixels)

    // 144 Hz match where Pace runs at 0.74 to hold 150 fps (6.7 ms) is NOT struggling: stays Balanced uncapped.
    const match144 = refineAfterMatch(probed60, { medianMs: 6.7, p95Ms: 9.2, gpuMs: 6.2, avgPart: 0.74, paceOn: true, hz: 144, seconds: 120, frames: 18000 })
    expect(match144.quality).toBe('balanced')
    expect(match144.cap).toBe(0)
    expect(match144.maxPixels).toBe(start.maxPixels)

    // 144 Hz match running at 100 fps (10 ms) with Pace at 0.74 stays Balanced uncapped.
    const match100 = refineAfterMatch(probed60, { medianMs: 10.0, p95Ms: 12.8, gpuMs: 9.1, avgPart: 0.74, paceOn: true, hz: 144, seconds: 120, frames: 12000 })
    expect(match100.quality).toBe('balanced')
    expect(match100.cap).toBe(0)
  })

  test('M1 Air at 60 Hz keeps Balanced when holding 60, drops to Competitive only when below 60 at Pace floor', () => {
    const start = initialChoice(machine({ renderer: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', vendor: 'Apple', width: 1440, height: 900, dpr: 2 }))
    expect(start.quality).toBe('balanced')
    expect(start.sharedMemory).toBe(true)

    // Noisy worst-tenth p90Ms in the menu never brands M1 Air slow when median is 16.7 ms.
    const probed = refineFromProbe(start, { medianMs: 16.7, p90Ms: 44, gpuMs: null, hz: 60, frames: 28 })
    expect(probed.quality).toBe('balanced')

    // Match holding 60 fps with Pace at 0.78 stays Balanced.
    const smooth = refineAfterMatch(probed, { medianMs: 16.7, p95Ms: 19.5, gpuMs: null, avgPart: 0.78, paceOn: true, hz: 60, seconds: 90, frames: 5400 })
    expect(smooth.quality).toBe('balanced')

    // Match falling below 60 fps (49 fps = 20.5 ms) while Pace is already near its 0.5 floor (0.56) quietly drops to Competitive.
    const slow = refineAfterMatch(probed, { medianMs: 20.5, p95Ms: 26, gpuMs: null, avgPart: 0.56, paceOn: true, hz: 60, seconds: 90, frames: 4300 })
    expect(slow.quality).toBe('competitive')
    expect(slow.cap).toBe(0)
  })

  test('M3 Pro at 120 Hz: scales picture first, allows 80-100 fps uncapped, locks to 60 only as last resort (>12 ms at floor)', () => {
    const start = initialChoice(machine({ renderer: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro, Unspecified Version)', vendor: 'Apple', width: 1512, height: 982, dpr: 2 }))
    expect(start.tier).toBe('mid')
    expect(start.quality).toBe('balanced')
    expect(start.cap).toBe(0)
    expect(start.maxPixels).toBe(2_600_000)

    // Step 1 in quiet menu: misses 120 Hz (10.2 ms) -> trims picture size toward sharp-screen floor, stays uncapped (NOT 60!).
    const probed = refineFromProbe(start, { medianMs: 10.2, gpuMs: null, hz: 120, frames: 28 })
    expect(probed.quality).toBe('balanced')
    expect(probed.cap).toBe(0)
    expect(probed.maxPixels).toBeLessThan(start.maxPixels)
    expect(probed.maxPixels).toBeGreaterThanOrEqual(1_550_000)

    // Step 2 in match: runs 95 fps (10.5 ms) at Pace 0.74 -> stays Balanced, uncapped!
    const fast80to100 = refineAfterMatch(probed, { medianMs: 10.5, p95Ms: 13.5, gpuMs: null, avgPart: 0.74, paceOn: true, hz: 120, seconds: 90, frames: 8500 })
    expect(fast80to100.quality).toBe('balanced')
    expect(fast80to100.cap).toBe(0)

    // Step 3 (last resort): stays above 12 ms (~74 fps = 13.5 ms) even at the 0.7 picture-size floor -> locks to even 60 fps.
    const stuckSlow = refineAfterMatch(probed, { medianMs: 13.5, p95Ms: 16.5, gpuMs: null, avgPart: 0.71, paceOn: true, hz: 120, seconds: 90, frames: 6600 })
    expect(stuckSlow.quality).toBe('balanced')
    expect(stuckSlow.cap).toBe(60)
  })

  test('fast 120 Hz MacBook (M3/M4 Max masked as Apple GPU) holding 8.3 ms stays uncapped and sharpens', () => {
    const start = initialChoice(machine({ renderer: 'Apple GPU', vendor: 'Apple Inc.', width: 1512, height: 982, dpr: 2, safari: true }))
    const after = refineFromProbe(start, { medianMs: 8.35, gpuMs: null, hz: 120, frames: 28 })
    expect(after.quality).toBe('balanced')
    expect(after.cap).toBe(0)
    expect(after.maxPixels).toBeGreaterThan(start.maxPixels)
  })

  test('Intel UHD starts Competitive, trims toward 720p if still below 60 at Pace floor', () => {
    const start = initialChoice(machine({ renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', vendor: 'Intel', width: 1920, height: 1080, dpr: 1 }))
    expect(start.quality).toBe('competitive')
    expect(start.cap).toBe(0)

    // Menu probe prefers GPU time when available: 18 ms GPU time trims picture size.
    const probed = refineFromProbe(start, { medianMs: 19, gpuMs: 18, hz: 60, frames: 28 })
    expect(probed.quality).toBe('competitive')

    // Match struggling at 42 fps (24 ms) near Pace floor trims picture size down toward 720p.
    const matched = refineAfterMatch(start, { medianMs: 24, p95Ms: 31, gpuMs: 22, avgPart: 0.54, paceOn: true, hz: 60, seconds: 90, frames: 3700 })
    expect(matched.quality).toBe('competitive')
    expect(matched.maxPixels).toBeLessThan(start.maxPixels)
    expect(matched.maxPixels).toBeGreaterThanOrEqual(921_600)
  })

  test('menu probe prefers GPU time over wall median and never triggers on p90 alone', () => {
    const start = initialChoice(machine({ renderer: 'Apple GPU', vendor: 'Apple Inc.', width: 1440, height: 900, dpr: 2 }))
    // Wall median high due to browser throttle (30 ms) while actual GPU time is fast (6 ms) -> keeps Balanced!
    const kept = refineFromProbe(start, { medianMs: 30, p90Ms: 50, gpuMs: 6.0, hz: 60, frames: 28 })
    expect(kept.quality).toBe('balanced')

    // No GPU timer and wall median clearly slow (28 ms) -> drops to Competitive.
    const dropped = refineFromProbe(start, { medianMs: 28, gpuMs: null, hz: 60, frames: 24 })
    expect(dropped.quality).toBe('competitive')
    expect(dropped.maxDpr).toBe(1)
  })

  test('player manual choice of quality or cap is never overridden by probe or post-match check', () => {
    const start = initialChoice(machine({ renderer: 'Apple GPU', vendor: 'Apple Inc.', width: 1440, height: 900, dpr: 2, safari: true }))
    const probed = refineFromProbe(start, { medianMs: 30, gpuMs: 18, hz: 120, frames: 28 }, { quality: true, cap: true })
    expect(probed.quality).toBe('balanced')
    expect(probed.cap).toBe(0)

    const matched = refineAfterMatch(probed, { medianMs: 26, p95Ms: 34, gpuMs: 19, avgPart: 0.52, paceOn: true, hz: 120, seconds: 60, frames: 2200 }, { quality: true, cap: true })
    expect(matched.quality).toBe('balanced')
    expect(matched.cap).toBe(0)
  })

  test('short aborted match does not trigger post-match correction', () => {
    const start = initialChoice(machine())
    const after = refineAfterMatch(start, { medianMs: 30, p95Ms: 40, gpuMs: null, avgPart: 0.5, paceOn: true, hz: 60, seconds: 5, frames: 150 })
    expect(after).toEqual(start)
  })

  test('settings summary and manualFit describe choices in plain words', () => {
    const c = initialChoice(machine({ renderer: 'Apple GPU', vendor: 'Apple Inc.', width: 1512, height: 982, dpr: 2, safari: true }))
    const d = renderDimensions(1512, 982, 2, 1, c.maxDpr, c.maxPixels)
    const line = describeChoice(c, c.quality, 60, d.renderW, d.renderH, d.screenW, d.screenH, {})
    expect(line).toContain('Chosen automatically: Balanced')
    expect(line).toContain('HUD 3024×1964')
    expect(line).toContain('60 fps limit')

    const custom = describeChoice(c, 'cinematic', 0, 2268, 1472, 3024, 1964, { quality: true })
    expect(custom).toContain('Your setting: Cinematic')
    expect(manualFit('cinematic', c).maxPixels).toBeGreaterThanOrEqual(3_700_000)
  })
})

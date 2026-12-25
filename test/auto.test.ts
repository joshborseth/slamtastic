import { describe, expect, test } from 'bun:test'
import { classify, describeChoice, evenCap, initialChoice, manualFit, refineAfterMatch, refineFromProbe, renderDimensions, snapHz, type Machine } from '../client/gfx/auto.ts'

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
    const d = renderDimensions(m.width, m.height, m.dpr, 1, c.maxDpr, c.maxPixels)
    expect(d.screenW).toBe(3456)
    expect(d.screenH).toBe(2234)
    expect(d.renderW).toBeGreaterThan(2200)
  })

  test('Intel Iris Xe and Intel UHD laptops start on Competitive with shared-memory budget', () => {
    const xe = initialChoice(machine({ renderer: 'Mesa Intel(R) Iris(R) Xe Graphics (ADL GT2)', vendor: 'Intel', width: 1440, height: 900, dpr: 2, hz: 120 }))
    expect(xe.tier).toBe('integrated')
    expect(xe.quality).toBe('competitive')
    expect(xe.sharedMemory).toBe(true)
    expect(xe.cap).toBe(60)
    const dXe = renderDimensions(1440, 900, 2, 1, xe.maxDpr, xe.maxPixels)
    expect(dXe).toEqual({ screenW: 2880, screenH: 1800, renderW: 1440, renderH: 900 })

    const uhd = initialChoice(machine({ renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', vendor: 'Intel', width: 1920, height: 1080, dpr: 1 }))
    expect(uhd.tier).toBe('low')
    expect(uhd.quality).toBe('competitive')
    expect(uhd.sharedMemory).toBe(true)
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
  test('snaps common screen rates and rejects slow GPU intervals', () => {
    expect(snapHz(16.67)).toBe(60)
    expect(snapHz(8.33)).toBe(120)
    expect(snapHz(6.94)).toBe(144)
    expect(snapHz(24)).toBe(0)
  })

  test('picks exact half-rate caps for 120 Hz, 144 Hz and 240 Hz', () => {
    expect(evenCap(60)).toBe(0)
    expect(evenCap(120)).toBe(60)
    expect(evenCap(144)).toBe(72)
    expect(evenCap(240)).toBe(120)
  })
})

describe('menu probe and quiet post-match correction', () => {
  test('120 Hz MacBook running at ~80 fps (12.5 ms) in the menu gets locked to even 60 fps', () => {
    const start = initialChoice(machine({ renderer: 'Apple GPU', vendor: 'Apple Inc.', width: 1512, height: 982, dpr: 2, safari: true }))
    const after = refineFromProbe(start, { medianMs: 12.5, p90Ms: 15.2, gpuMs: null, hz: 120, frames: 28 })
    expect(after.quality).toBe('balanced')
    expect(after.cap).toBe(60)
    expect(after.why).toContain('60 fps')
  })

  test('fast 120 Hz MacBook (M3/M4 Max masked as Apple GPU) holding 8.3 ms stays uncapped and sharpens', () => {
    const start = initialChoice(machine({ renderer: 'Apple GPU', vendor: 'Apple Inc.', width: 1512, height: 982, dpr: 2, safari: true }))
    const after = refineFromProbe(start, { medianMs: 8.35, p90Ms: 9.2, gpuMs: null, hz: 120, frames: 28 })
    expect(after.quality).toBe('balanced')
    expect(after.cap).toBe(0)
    expect(after.maxPixels).toBeGreaterThan(start.maxPixels)
  })

  test('slow laptop in the menu steps down to Competitive before the first match', () => {
    const start = initialChoice(machine({ renderer: 'Apple GPU', vendor: 'Apple Inc.', width: 1440, height: 900, dpr: 2, safari: true }))
    const after = refineFromProbe(start, { medianMs: 28, p90Ms: 36, gpuMs: null, hz: 60, frames: 24 })
    expect(after.quality).toBe('competitive')
    expect(after.maxDpr).toBe(1)
  })

  test('first match with heavy dynamic resolution shrinkage quietly drops Balanced to Competitive', () => {
    const start = initialChoice(machine({ renderer: 'Apple GPU', vendor: 'Apple Inc.', width: 1440, height: 900, dpr: 2, safari: true }))
    const after = refineAfterMatch(start, { medianMs: 18, p95Ms: 24, gpuMs: null, avgPart: 0.72, hz: 60, seconds: 60, frames: 3200 })
    expect(after.quality).toBe('competitive')
    expect(after.maxPixels).toBeLessThanOrEqual(1_550_000)
  })

  test('first match landing at 75-90 uneven fps on 120 Hz quietly locks to 60 fps', () => {
    const start = initialChoice(machine({ renderer: 'Apple M2 Pro', vendor: 'Apple', width: 1512, height: 982, dpr: 2 }))
    const after = refineAfterMatch(start, { medianMs: 12.2, p95Ms: 16.5, gpuMs: null, avgPart: 0.88, hz: 120, seconds: 45, frames: 3500 })
    expect(after.quality).toBe('balanced')
    expect(after.cap).toBe(60)
  })

  test('player manual choice of quality or cap is never overridden by probe or post-match check', () => {
    const start = initialChoice(machine({ renderer: 'Apple GPU', vendor: 'Apple Inc.', width: 1440, height: 900, dpr: 2, safari: true }))
    const probed = refineFromProbe(start, { medianMs: 30, p90Ms: 40, gpuMs: 18, hz: 120, frames: 28 }, { quality: true, cap: true })
    expect(probed.quality).toBe('balanced')
    expect(probed.cap).toBe(0)

    const matched = refineAfterMatch(probed, { medianMs: 26, p95Ms: 34, gpuMs: 19, avgPart: 0.65, hz: 120, seconds: 60, frames: 2200 }, { quality: true, cap: true })
    expect(matched.quality).toBe('balanced')
    expect(matched.cap).toBe(0)
  })

  test('short aborted match does not trigger post-match correction', () => {
    const start = initialChoice(machine())
    const after = refineAfterMatch(start, { medianMs: 30, p95Ms: 40, gpuMs: null, avgPart: 0.6, hz: 60, seconds: 5, frames: 150 })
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

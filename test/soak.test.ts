/** Regression tests for long-session resource leaks: WebAudio graphs, sound packs, shared geometries, map textures, depth caches and context-loss recovery. */
import { afterAll, expect, test } from 'bun:test'
import * as THREE from 'three'
import { GpuTimer } from '../client/gfx/auto.ts'
import { free, keep, kept } from '../client/gfx/free.ts'
import { newRound, sweep, texture } from '../client/gfx/materials.ts'
import { model, Props } from '../client/gfx/props.ts'
import { spread } from '../client/gfx/spread.ts'
import { press } from '../client/gfx/squeeze.ts'
import { swayDepth } from '../client/gfx/wind.ts'
import { samples } from '../client/gfx/world.ts'
import { Player } from '../client/sound/long.ts'
import { Bank } from '../client/sound/pack.ts'
import { slopes } from '../shared/mesh.ts'

type EdgeNode = {
  id: number
  out: Set<EdgeNode>
  connect(to: EdgeNode): EdgeNode
  disconnect(to?: EdgeNode): void
}

/** Minimal WebAudio context that tracks every live directed edge to `destination`. */
function makeAudioGraph() {
  let nextId = 0
  const nodes = new Set<EdgeNode>()
  const sources: { onended?: () => void; stopped?: boolean; started?: boolean; stop(t?: number): void }[] = []
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} })
  const base = (): EdgeNode => {
    const n: EdgeNode = {
      id: ++nextId,
      out: new Set(),
      connect(to: EdgeNode) { n.out.add(to); return to },
      disconnect(to?: EdgeNode) { if (to) n.out.delete(to); else n.out.clear() },
    }
    nodes.add(n)
    return n
  }
  const destination = base()
  const ctx: any = {
    currentTime: 0,
    state: 'running',
    destination,
    listener: { positionX: param(), positionY: param(), positionZ: param(), forwardX: param(), forwardY: param(), forwardZ: param() },
    resume: () => Promise.resolve(),
    suspend: () => Promise.resolve(),
    createGain: () => Object.assign(base(), { gain: param() }),
    createBiquadFilter: () => Object.assign(base(), { type: 'lowpass', frequency: param(), Q: param() }),
    createDynamicsCompressor: () => Object.assign(base(), { threshold: param(), ratio: param(), knee: param(), attack: param(), release: param() }),
    createWaveShaper: () => Object.assign(base(), { curve: null }),
    createConvolver: () => Object.assign(base(), { normalize: true, buffer: null }),
    createPanner: () => Object.assign(base(), { panningModel: 'equalpower', rolloffFactor: 0, positionX: param(), positionY: param(), positionZ: param(), setPosition() {} }),
    createBufferSource: () => {
      const s: any = Object.assign(base(), {
        buffer: null,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        playbackRate: param(),
        started: false,
        stopped: false,
        start() { s.started = true },
        stop() { s.stopped = true },
      })
      sources.push(s)
      return s
    },
  }
  /** Nodes with a directed path to `destination` (mirrors how browsers keep WebAudio graphs alive). */
  const reachable = () => {
    const rev = new Map<EdgeNode, EdgeNode[]>()
    for (const n of nodes) for (const t of n.out) { const l = rev.get(t) ?? []; l.push(n); rev.set(t, l) }
    const seen = new Set<EdgeNode>([destination]), q = [destination]
    while (q.length) for (const prev of rev.get(q.pop()!) ?? []) if (!seen.has(prev)) { seen.add(prev); q.push(prev) }
    return seen.size
  }
  return { ctx, sources, reachable }
}

const saved = {
  fetch: globalThis.fetch,
  Request: globalThis.Request,
  ProgressEvent: globalThis.ProgressEvent,
  Off: globalThis.OfflineAudioContext,
  AudioContext: globalThis.AudioContext,
  Worker: globalThis.Worker,
  addEventListener: globalThis.addEventListener,
  document: globalThis.document,
  window: globalThis.window,
}
afterAll(() => {
  globalThis.fetch = saved.fetch
  globalThis.Request = saved.Request
  globalThis.ProgressEvent = saved.ProgressEvent
  globalThis.OfflineAudioContext = saved.Off
  globalThis.AudioContext = saved.AudioContext
  globalThis.Worker = saved.Worker
  globalThis.addEventListener = saved.addEventListener
  globalThis.document = saved.document
  globalThis.window = saved.window
})

test('Player disconnects gain and piece nodes on natural end and early stop', async () => {
  const { ctx, sources, reachable } = makeAudioGraph()
  const base = reachable()

  // Single-piece non-looping stinger: must not disconnect before piece 0 finishes decoding, and must disconnect after it ends.
  let resolvePiece!: (b: AudioBuffer) => void
  const one = { loud: -16, secs: 2, many: 1, lead: 0.1, at: (i: number) => i * 2, piece: () => new Promise<AudioBuffer>(r => { resolvePiece = r }) }
  new Player(ctx, one, ctx.destination, false, 0, 1)
  expect(reachable()).toBe(base + 1)
  resolvePiece({ duration: 2 } as AudioBuffer)
  await Bun.sleep(1)
  expect(sources.length).toBe(1)
  expect(reachable()).toBe(base + 3)
  sources[0].onended?.()
  await Bun.sleep(1)
  expect(reachable()).toBe(base)

  // Two-piece non-looping stinger finishing naturally.
  const two = { loud: -16, secs: 4, many: 2, lead: 0.1, at: (i: number) => i * 2, piece: async () => ({ duration: 2 } as AudioBuffer) }
  new Player(ctx, two, ctx.destination, false, 0, 1)
  await Bun.sleep(1)
  expect(sources.length).toBe(3)
  sources[1].onended?.()
  await Bun.sleep(1)
  expect(reachable()).toBeGreaterThan(base)
  sources[2].onended?.()
  await Bun.sleep(1)
  expect(reachable()).toBe(base)

  // Stopped before piece 0 finishes decoding: gain disconnects immediately, late decode creates no nodes.
  let resolveLate!: (b: AudioBuffer) => void
  const late = { loud: -16, secs: 4, many: 2, lead: 0.1, at: (i: number) => i * 2, piece: () => new Promise<AudioBuffer>(r => { resolveLate = r }) }
  const p = new Player(ctx, late, ctx.destination, true, 0, 1)
  expect(reachable()).toBe(base + 1)
  p.stop(0.2)
  expect(reachable()).toBe(base)
  resolveLate({ duration: 2 } as AudioBuffer)
  await Bun.sleep(1)
  expect(sources.length).toBe(3)
  expect(reachable()).toBe(base)
})

test('a long sound whose pieces cannot be unpacked waits for the next one instead of asking for all of them at once', async () => {
  const { ctx } = makeAudioGraph(); let asked = 0
  const broken = { loud: -16, secs: 4, many: 2, lead: 0.1, at: (i: number) => i * 2, piece: async () => { if (++asked > 50) p.stop(0); throw new Error('no') } }, p = new Player(ctx, broken as never, ctx.destination, true, 0, 1)
  await Bun.sleep(30); p.stop(0); expect(asked).toBe(2)
})

/** The game's sound on a card that is only written down. */
async function silent(ctx: AudioContext) {
  globalThis.addEventListener = (() => {}) as unknown as typeof addEventListener
  globalThis.document = { hidden: false, addEventListener() {} } as unknown as Document
  globalThis.window = { setTimeout: globalThis.setTimeout.bind(globalThis) } as unknown as Window & typeof globalThis
  globalThis.AudioContext = function () { return ctx } as unknown as typeof AudioContext
  globalThis.fetch = (async (url: string) => {
    if (typeof url === 'string' && url.includes('/soldiers/')) return new Response(Bun.file(new URL(`../public${url.split('?')[0]}`, import.meta.url)))
    return new Response(new ArrayBuffer(0), { status: 404 })
  }) as unknown as typeof fetch

  const { Sound } = await import('../client/audio.ts')
  return new Sound()
}

test('Sound disconnects UI/hitmarker (told), hum, and announcer nodes once ended', async () => {
  const { ctx, sources, reachable } = makeAudioGraph()
  const sound = await silent(ctx)

  // Before AudioContext starts, repeated say() calls must not accumulate entries.
  for (let i = 0; i < 30; i++) sound.say(`line_${i}`)
  expect((sound as unknown as { words: unknown[] }).words.length).toBe(0)

  sound.start()
  const base = reachable()

  // Seed bank entries directly so no pack fetch/decode is needed.
  const bank = (sound as unknown as { bank: { has(n: string): boolean; next(n: string): unknown } }).bank
  const fakeTake = { buffer: { duration: 0.25 } as AudioBuffer, loud: -16, secs: 0.25, lead: 0 }
  bank.has = () => true
  bank.next = () => fakeTake

  // 15 told sounds (UI hover/select + hitmarkers).
  for (let i = 0; i < 15; i++) {
    ctx.currentTime += 0.1
    sound.play(i % 2 ? 'hover' : 'hit')
  }
  expect(reachable()).toBeGreaterThan(base)

  // 6 hums started and stopped.
  for (let i = 0; i < 6; i++) {
    const h = sound.hum('furnace')
    h.set(1, { x: 0, y: 0, z: 0 })
    h.stop()
  }

  // 4 announcer utterances.
  for (let i = 0; i < 4; i++) {
    ;(sound as unknown as { utter(t: typeof fakeTake): void }).utter(fakeTake)
  }

  expect(sources.length).toBeGreaterThanOrEqual(25)
  for (const s of sources) s.onended?.()
  expect(reachable()).toBe(base)
})

test('the first shot after a pause is not faded out in place of the ringing before it, which is over', async () => {
  const { ctx, sources } = makeAudioGraph(), faded = new Set<unknown>(), plain = ctx.createGain
  ctx.createGain = () => { const n = plain(); n.gain.setTargetAtTime = (to: number) => { if (!to) faded.add(n) }; n.gain.setValueAtTime = () => { faded.delete(n) }; return n }
  const sound = await silent(ctx); sound.start(); Object.assign((sound as unknown as { bank: object }).bank, { has: () => true, next: () => ({ buffer: { duration: 0.25 }, loud: -16, secs: 0.25, lead: 0 }) })
  const shoot = () => { const from = sources.length; sound.shot(0); return sources[from] as unknown as { out: Set<unknown>; onended(): void } }, silenced = (s: { out: Set<unknown> }) => [...s.out].some(n => faded.has(n))
  // Shots in a row: the ringing of the last one makes way, no shot does.
  shoot(); ctx.currentTime += 0.1; const ringing = sources.at(-1) as never, second = shoot(); expect([silenced(ringing), silenced(second)]).toEqual([true, false])
  // A second later all of that is over, and what it was played through is free for something else.
  ctx.currentTime += 1; for (const s of sources) s.onended?.()
  expect(silenced(shoot())).toBe(false)
})

test('while the match is gone through behind the loading screen nothing is heard, and nothing of it goes on afterwards', async () => {
  const { ctx, sources, reachable } = makeAudioGraph(), bent: string[] = [], filter = ctx.createBiquadFilter, plain = ctx.createGain
  ctx.createBiquadFilter = () => { const n = Object.assign(filter(), { gain: { value: 0 } }); n.frequency.setValueAtTime = n.frequency.exponentialRampToValueAtTime = n.frequency.setTargetAtTime = () => { bent.push('dull') }; return n }
  ctx.createGain = () => { const n = plain(); n.gain.setTargetAtTime = n.gain.setValueAtTime = () => { bent.push('gain') }; return n }
  const sound = await silent(ctx), at = { x: 1, y: 0, z: 1 }; sound.start(); Object.assign((sound as unknown as { bank: object }).bank, { has: () => true, next: () => ({ buffer: { duration: 0.25 }, loud: -16, secs: 0.25, lead: 0 }) })
  const hum = sound.hum('furnace'), all = () => { sound.shot(0); sound.shot(0, { at, foe: true }); sound.step('stone', { at, foe: true }); sound.blast(at, true); sound.pop(at); sound.daze(1); sound.stun(2); sound.fall('stone', at); sound.play('hit'); hum.set(1, at) }, base = reachable()
  bent.length = 0; sound.quiet = true; all(); expect([sources.length, reachable(), bent]).toEqual([0, base, []])
  // The same things out loud.
  sound.quiet = false; all(); expect(sources.length).toBeGreaterThan(8); expect(bent).toContain('dull'); expect(bent).toContain('gain'); hum.stop(); sound.stun(0)
})

test('Bank.keep drops evicted packs from spare and bags', async () => {
  const buf = (len: number) => ({ length: len, numberOfChannels: 1, getChannelData: () => new Float32Array(len), copyToChannel() {} })
  globalThis.OfflineAudioContext = class {
    sampleRate = 48000
    createBuffer(_: number, length: number) { return buf(length) }
    async decodeAudioData(b: ArrayBuffer) { return buf(b.byteLength < 400 ? 960 : 4800) }
  } as unknown as typeof OfflineAudioContext
  globalThis.fetch = (async (url: string) => {
    const names = url.includes('coast') ? ['gull', 'mast'] : ['clang']
    const index: Record<string, [number, number, number, number][]> = {}
    for (const n of names) index[n] = [[0, 480, -20, 0.1], [0, 480, -20, 0.1]]
    const head = new TextEncoder().encode(JSON.stringify(index)), len = new Uint8Array(4)
    new DataView(len.buffer).setUint32(0, head.length, true)
    return new Response(new Blob([len, head, new Uint8Array(512)]))
  }) as unknown as typeof fetch

  const bank = new Bank()
  await Promise.all([bank.load('coast'), bank.load('forge')])
  await bank.next('gull')
  await bank.next('clang')
  const internals = bank as unknown as { spare: { name: string; take?: unknown }[]; bags: Map<string, number[]> }
  expect(internals.spare.some(r => r.name === 'gull')).toBe(true)
  expect(internals.bags.has('gull')).toBe(true)

  bank.keep(['forge'])
  expect(bank.has('gull')).toBe(false)
  expect(bank.has('clang')).toBe(true)
  expect(internals.spare.some(r => r.name === 'gull')).toBe(false)
  expect(internals.bags.has('gull')).toBe(false)
  expect(internals.spare.some(r => r.name === 'clang')).toBe(true)
})

test('free disposes uncached geometries while preserving kept and keep geometries', () => {
  let sharedDisposed = 0, manualKeptDisposed = 0, plainDisposed = 0
  const a = kept('soak-test-shared', () => new THREE.BoxGeometry(1, 1, 1))
  a.addEventListener('dispose', () => { sharedDisposed++ })
  const b = keep(new THREE.BoxGeometry(1, 1, 1))
  b.addEventListener('dispose', () => { manualKeptDisposed++ })
  const c = new THREE.BoxGeometry(1, 1, 1)
  c.addEventListener('dispose', () => { plainDisposed++ })

  const group = new THREE.Group()
  group.add(new THREE.Mesh(a), new THREE.Mesh(b), new THREE.Mesh(c))
  free(group)

  expect(sharedDisposed).toBe(0)
  expect(manualKeptDisposed).toBe(0)
  expect(plainDisposed).toBe(1)
})

test('swayDepth disposes and evicts cached depth material when its leaf texture disposes', () => {
  const leaf = new THREE.Texture()
  const first = swayDepth('tree', leaf)
  let disposed = 0
  first.addEventListener('dispose', () => { disposed++ })

  expect(swayDepth('tree', leaf)).toBe(first)
  leaf.dispose()
  expect(disposed).toBe(1)

  const second = swayDepth('tree', leaf)
  expect(second).not.toBe(first)
  leaf.dispose()
})

test('spread.drop resolves queued jobs and clears stale sync fences after context loss', async () => {
  let lost = false
  const deleted: unknown[] = []
  let fenceId = 0
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 0x9117,
    SYNC_STATUS: 0x9114,
    UNSIGNALED: 0x9118,
    SIGNALED: 0x9119,
    isContextLost: () => lost,
    // Returning null simulates a post-context-restore stale sync handle.
    getSyncParameter: () => null,
    fenceSync: () => ({ id: ++fenceId }),
    deleteSync: (s: unknown) => { deleted.push(s) },
    flush() {},
  }
  const renderer = { getContext: () => gl, resetState() {} } as unknown as THREE.WebGLRenderer
  spread.start(renderer)

  // Seed a stale sync and queue a job, then simulate context loss via drop().
  const priv = spread as unknown as { mark: unknown }
  priv.mark = { stale: 1 }
  let steps = 0
  const first = spread.run((function* () { steps++; yield; steps++ })())
  spread.drop()
  await first
  expect(priv.mark).toBe(null)

  // After restore, even if a stale sync yields null from getSyncParameter, spread evicts it and finishes work without stalling.
  lost = false
  priv.mark = { stale: 2 }
  let doneSteps = 0
  await spread.run((function* () { doneSteps++; yield; doneSteps++ })())
  expect(doneSteps).toBe(2)
  expect(deleted).toContainEqual({ stale: 2 })
  expect(priv.mark).toBe(null)
  await Bun.sleep(10)
})

test('press removes disposed clones and materials.sweep drops unused map /tex/ while keeping shared ones', () => {
  // Stub Worker without replying so carrier.pixels stays pending with no console noise or threads.
  globalThis.Worker = class {
    onmessage: ((e: { data: unknown }) => void) | null = null
    onerror: ((e: { preventDefault(): void }) => void) | null = null
    postMessage() {}
  } as unknown as typeof Worker

  const deleted: unknown[] = []
  const fakeGl = { deleteTexture: (t: unknown) => deleted.push(t) }
  ;(press as unknown as { gl: unknown }).gl = fakeGl

  // Clone disposal removes clone from p.shown without dropping the base texture.
  const base = press.take('/props/t/soak_clone_test.webp', 'colour')
  const clone = base.clone()
  const pics = (press as unknown as { pics: Map<THREE.Texture, { shown: THREE.Texture[]; on: unknown }> }).pics
  expect(pics.get(base)?.shown.length).toBe(2)
  clone.dispose()
  expect(pics.get(base)?.shown.length).toBe(1)
  pics.get(base)!.on = { fake: 1 }
  press.drop(base)
  expect(deleted.length).toBe(1)
  expect(pics.has(base)).toBe(false)

  // Map surface /tex/ textures are swept when unused in the next round, while shared /tex/ and keep:true stay.
  newRound()
  const mapTex = texture('/tex/soak_brick_diff.webp', true)
  const propTex = texture('/props/t/soak_crate.webp', true)
  const keepTex = texture('/tex/soak_keep_diff.webp', true, true, { keep: true })
  const clouds = texture('/tex/clouds.webp')
  const noise = texture('/tex/noise.webp')
  const clothNor = texture(slopes('cloth'))
  const camoTex = texture('/tex/camo/woodland.webp')
  expect(pics.has(mapTex)).toBe(true)
  expect(pics.has(propTex)).toBe(true)

  newRound()
  sweep()
  expect(pics.has(mapTex)).toBe(false)
  expect(pics.has(propTex)).toBe(false)
  expect(pics.has(keepTex)).toBe(true)
  expect(pics.has(clouds)).toBe(true)
  expect(pics.has(noise)).toBe(true)
  expect(pics.has(clothNor)).toBe(true)
  expect(pics.has(camoTex)).toBe(true)
})

test('GpuTimer.reset clears active and pending queries and refreshes extension across context loss', () => {
  const deleted: unknown[] = []
  let lost = false, extCalls = 0, qid = 0
  const ext = { TIME_ELAPSED_EXT: 0x88bf, GPU_DISJOINT_EXT: 0x8fbb }
  const gl = {
    QUERY_RESULT_AVAILABLE: 0x8867,
    QUERY_RESULT: 0x8866,
    isContextLost: () => lost,
    getExtension: () => { extCalls++; return lost ? null : ext },
    createQuery: () => ({ id: ++qid }),
    beginQuery() {},
    endQuery() {},
    deleteQuery: (q: unknown) => deleted.push(q),
    getParameter: () => false,
    getQueryParameter: () => false,
  } as unknown as WebGL2RenderingContext

  const timer = new GpuTimer(gl)
  timer.begin()
  // Context lost mid-frame before end(): reset must delete the active query and drop ext.
  lost = true
  timer.reset()
  expect(deleted.length).toBe(1)
  expect(timer.available).toBe(false)

  // Context restored: reset re-acquires ext and begin() works again.
  lost = false
  timer.reset()
  expect(timer.available).toBe(true)
  expect(extCalls).toBe(2)
  timer.begin()
  timer.end()
  timer.reset()
  expect(deleted.length).toBe(2)
})

test('model geometries stay pinned across map Props.load while evicted map prop shapes dispose', async () => {
  globalThis.Worker = class {
    onmessage: ((e: { data: unknown }) => void) | null = null
    onerror: ((e: { preventDefault(): void }) => void) | null = null
    postMessage() {}
  } as unknown as typeof Worker
  globalThis.ProgressEvent = Event as unknown as typeof ProgressEvent
  globalThis.Request = class extends saved.Request {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(typeof input === 'string' && input.startsWith('/') ? `http://localhost${input}` : input, init)
    }
  }
  const fetches = new Map<string, number>()
  globalThis.fetch = (async (input: string | URL | Request) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url
    const path = raw.replace(/^https?:\/\/[^/]+/, '').split('?')[0]
    fetches.set(path, (fetches.get(path) ?? 0) + 1)
    if (path.startsWith('/props/')) return new Response(Bun.file(new URL(`../public${path}`, import.meta.url)))
    return new Response(new ArrayBuffer(0), { status: 404 })
  }) as unknown as typeof fetch

  const geosOf = (root: THREE.Object3D) => {
    const out: THREE.BufferGeometry[] = []
    root.traverse(o => { const g = (o as THREE.Mesh).geometry; if (g) out.push(g) })
    return out
  }

  // Home stage calls model('front_rope') + model('front_lantern') and calls free() on Stage.close().
  const rope1 = await model('front_rope')
  const lamp1 = await model('front_lantern')
  const geos1 = [...geosOf(rope1), ...geosOf(lamp1)]
  expect(geos1.length).toBe(3)
  let pinnedDisposed = 0
  for (const g of geos1) g.addEventListener('dispose', () => { pinnedDisposed++ })
  free(rope1, lamp1)
  expect(pinnedDisposed).toBe(0)

  // A match map loads another prop ('blades') and runs Props.load() without front_rope / front_lantern.
  const emptyPatches = { width: 1, height: 1, groups: new Map(), props: new Map() } as unknown as Parameters<typeof Props.samples>[1]
  const mapA = { id: 'a', bounds: [-50, -50, 50, 50], props: [{ name: 'blades', at: [0, 0, 0], yaw: 0, size: 1 }] } as unknown as Parameters<typeof Props.fetch>[0]
  const mapB = { id: 'b', bounds: [-50, -50, 50, 50], props: [] } as unknown as Parameters<typeof Props.fetch>[0]
  const [bladesShape] = await Props.fetch(mapA)
  let evictedDisposed = 0
  for (const part of [...bladesShape.near, ...bladesShape.far]) part.geo.addEventListener('dispose', () => { evictedDisposed++ })

  const pB = new Props(mapB, emptyPatches, null, () => new Float32Array(12), () => 1)
  await pB.load(new AbortController().signal, '')
  pB.dispose()
  await Bun.sleep(5)

  // Unpinned prop shape ('blades') is disposed on eviction; pinned model() shapes stay intact and are reused without refetching.
  expect(evictedDisposed).toBe(bladesShape.near.length + bladesShape.far.length)
  expect(pinnedDisposed).toBe(0)

  const rope2 = await model('front_rope')
  const lamp2 = await model('front_lantern')
  const geos2 = [...geosOf(rope2), ...geosOf(lamp2)]
  expect(geos2).toEqual(geos1)
  expect(fetches.get('/props/front_rope.glb')).toBe(1)
  expect(fetches.get('/props/front_lantern.glb')).toBe(1)
})

test('world.samples and Props.samples dispose temporary geometry and light texture on finish and early break', async () => {
  const emptyPatches = { width: 1, height: 1, groups: new Map([['concrete', {}], ['metal', {}]]), props: new Map() } as unknown as Parameters<typeof Props.samples>[1]
  const plan = { map: { id: 'sample_test', weather: 'clear', bounds: [-10, -10, 10, 10], props: [] }, mesh: emptyPatches } as unknown as Parameters<typeof samples>[0]

  // Track BufferGeometry & DataTexture disposals inside samples().
  const origGeoDispose = THREE.BufferGeometry.prototype.dispose
  const origTexDispose = THREE.DataTexture.prototype.dispose
  let geoDisposed = 0, texDisposed = 0
  THREE.BufferGeometry.prototype.dispose = function () { geoDisposed++; return origGeoDispose.call(this) }
  THREE.DataTexture.prototype.dispose = function () { texDisposed++; return origTexDispose.call(this) }
  try {
    // 1) Consume samples() to completion: disposes world dot + Props dot + Props Heap.geo (3 geos) and 1 light DataTexture.
    for await (const _ of samples(plan)) { /* consume all */ }
    expect(geoDisposed).toBe(3)
    expect(texDisposed).toBe(1)

    // 2) Break out of samples() early (simulating aborted warm-up): still disposes world dot + light DataTexture.
    geoDisposed = 0; texDisposed = 0
    for await (const _ of samples(plan)) { break }
    expect(geoDisposed).toBe(1)
    expect(texDisposed).toBe(1)
  } finally {
    THREE.BufferGeometry.prototype.dispose = origGeoDispose
    THREE.DataTexture.prototype.dispose = origTexDispose
  }
})
test('a gun that was being put together when the card lost everything is finished all the same', async () => {
  let steps = 0; const job = () => (function* () { for (let i = 0; i < 5; i++) { steps++; yield } })(), was = spread.gentle
  spread.gentle = true; const half = spread.whole(job()); spread.drop(); await half; expect(steps).toBe(5)
  // Behind a loading screen nobody waits for a picture between two steps.
  spread.gentle = false; const all = spread.whole(job()); expect(steps).toBe(10); await all; spread.gentle = was
})

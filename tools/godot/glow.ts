/** The light that hangs in the air of a map, for Godot: `bun tools/godot/glow.ts foundry`. Writes godot/maps/<map>/props/glow.png, and says the numbers that belong into props.gd beside it.
 *  Around lamps and the furnace the browser lets the air itself shine a little (client/gfx/shade.ts, `uMean`): it follows each pixel's way through the baked probes and adds what is brighter there than in
 *  most places. That is the warm veil in the hall, and most of what one sees of dark iron. Here the probes go into one small box that godot/maps/foundry/props/glow.gdshader reads the same way. */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { MAPS } from '../../shared/maps/index.ts'
import { unpackLight } from '../../shared/light.ts'
import type { GameMap } from '../../shared/map.ts'
import { probeGrid } from '../../shared/mesh.ts'

const id = process.argv[2] ?? 'foundry', ROOT = new URL('../../', import.meta.url).pathname, map = (MAPS as Record<string, GameMap>)[id], grid = probeGrid(map)
const RAW = `${process.env.XDG_CACHE_HOME ?? `${homedir()}/.cache`}/slamtastic-godot/look-${id}/`; mkdirSync(RAW, { recursive: true })
const got = unpackLight(Bun.gunzipSync(await Bun.file(`${ROOT}public/maps/${id}.light`).bytes()))!, [, , w, h] = new Uint32Array(got.buffer, 0, 8), cells = grid.n[0] * grid.n[1] * grid.n[2], from = new Float32Array(got.buffer, 32 + w * h * 8, cells * 12)
// What the open sky gives is haze already. Only what is brighter than most places glows: the same one in seven are asked as there.
const some: number[] = []; for (let i = 0; i < cells; i += 7) some.push(from[i * 12] * 0.3 + from[i * 12 + 4] * 0.6 + from[i * 12 + 8] * 0.1)
some.sort((a, b) => a - b); const most = some[Math.floor(some.length * 0.85)], out = new Float32Array(cells * 3); let lit = 0
for (let i = 0; i < cells; i++) { for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.max(0, from[i * 12 + c * 4] - most); if (out[i * 3] > 0) lit++ }
// Godot takes a box of colours from a picture with its slices side by side. Eight bits are enough for the root of it.
const top = out.reduce((a, b) => Math.max(a, b), 0), file = `${ROOT}godot/maps/${id}/props/glow.png`, [nx, ny, nz] = grid.n, flat = new Uint8Array(cells * 3)
for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (let c = 0; c < 3; c++) flat[(y * nx * nz + z * nx + x) * 3 + c] = Math.round(Math.sqrt(out[((z * ny + y) * nx + x) * 3 + c] / top) * 255)
writeFileSync(`${RAW}glow.bin`, flat)
const r = Bun.spawnSync(['uv', 'run', '-q', '--with', 'pillow', 'python3', '-c', 'import sys; from PIL import Image; Image.frombytes("RGB", (int(sys.argv[2]), int(sys.argv[3])), open(sys.argv[1], "rb").read()).save(sys.argv[4], optimize=True)', `${RAW}glow.bin`, `${nx * nz}`, `${ny}`, file], { stderr: 'inherit' }); if (r.exitCode) process.exit(1)
if (!existsSync(`${file}.import`)) writeFileSync(`${file}.import`, `[remap]\n\nimporter="3d_texture"\ntype="CompressedTexture3D"\n\n[params]\n\ncompress/mode=0\nmipmaps/generate=false\nslices/horizontal=${nz}\nslices/vertical=1\n`)
console.log(`glow: ${grid.n.join(' x ')} places from ${grid.o.join(', ')}, ${grid.step.join(', ')} apart; ${lit} of ${cells} brighter than ${most.toFixed(3)}; the brightest ${top.toFixed(3)}; lamps ${map.air?.lamps ?? 1}`)

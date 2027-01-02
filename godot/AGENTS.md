# Slamtastic in Godot: how this folder works

Read this before you change anything under `godot/`. It is the agreement between everybody who works here at the same time.

## What we are building

Slamtastic is a 4v4 military shooter in the spirit of competitive Call of Duty. It exists as a browser game in the rest of this repository. This folder is the same game moved to Godot 4.7.2 for Windows, cut down to what a competitive match needs:

- One map, **Foundry**. Four guns: Ripsaw (rifle, 0), Hornet (submachine gun, 1), Verdict (bolt-action sniper, 2), Sidekick (pistol, 4). One frag and one stun each.
- Boots on the ground: sprint, slide, slide cancel (slide, crouch, jump), jump, mantle, crouch. No tactical sprint, no settings for the cancel.
- Hardpoint, Search and Destroy, Control, and Team Deathmatch to warm up. Best-of-five series: Hardpoint, Search and Destroy, Control, Hardpoint, Search and Destroy.
- 4v4 over the network with a server that decides everything, and bots for empty seats.
- Mouse and keyboard, and controller with aim assist. Both matter.
- Left out on purpose: attachments, perks, wildcards, scorestreaks, stims, semtex, Overload, the practice range, accounts, ranks, films, casters, camouflage, weather, water.

The browser game stays as it is. Do not change files outside `godot/` and `tools/godot/`, except where your task says so.

## The one big idea

**The rules are not rewritten, they are translated.** Movement, guns, hits, grenades, spawns and modes are the Blood files in `core/*.blood`, and the match around them is `shared/sim.ts`. The owner has tuned those numbers for weeks. `godot/sim/` is the same code in GDScript, line for line, and `godot/match/` is the same host. Godot's physics engine is not used for anything that decides the game: no `CharacterBody3D`, no physics ray casts for bullets. The rules have their own world of solids and their own rays.

Godot does what an engine is for: the picture, sound, input, menus, the network and the Windows build.

The server and every client run the same `godot/sim/` code. A client plays its own moves at once (`Slam.predict`) and the server comes to the same answer (`Slam.drive`).

## Layout and who owns what

Only the owner of a path writes there. If you need something in somebody else's path, write it in your report (or, when it is one line and obviously right, change it and say so in your commit message).

| Path | What | Owner |
|---|---|---|
| `project.godot`, `AGENTS.md`, `sim/k.gd`, `sim/types/`, `sim/guns.gd`, `game/match_view.gd`, `game/demo_view.gd`, `ui/kit.gd`, `tests/run.*`, `tests/slam_test.gd`, `tools/gen_types.py`, `tools/test.sh`, `tools/shot.*` | the shared skeleton | lead |
| `sim/world.gd`, `sim/move.gd`, `sim/map_data.gd`, `maps/*/*.sim.json`, `tools/godot/sim_map.ts`, `tools/godot/oracle*`, `tests/oracle/` | the world of the rules, movement, the referee | rules-world |
| `sim/fight.gd`, `sim/spawns.gd`, `sim/team.gd` | hands, shots, wounds, grenades, spawns | rules-fight |
| `sim/modes.gd`, `sim/slam.gd` | modes, and what the host calls | rules-modes |
| `match/` | one match as the server runs it (`shared/sim.ts`), and the bytes on the wire (`shared/net.ts`) | host |
| `net/` | connections, the lobby, the server, a series | lobby |
| `input/`, `game/eyes.*` | keys, mouse, controller, aim assist, the camera | input |
| `game/` (the rest) | the client's side of a match: playing ahead, smoothing the others, the scene that holds it all | client (second wave) |
| `maps/foundry/` (except `*.sim.json` and `props/`) , `shaders/`, `tools/godot/look*` | how the map looks: brushes, light, surfaces, sky | map-look |
| `maps/foundry/props/`, `props/`, `tools/godot/props*` | props, decals, signs, cloths, lamps, things that move | map-props |
| `actors/hands/`, `tools/godot/hands*` | arms and gun in first person | hands |
| `actors/soldier/`, `actors/soldiers.*`, `tools/godot/soldier*` | soldiers in third person | soldiers |
| `audio/`, `tools/godot/sound*` | every sound | sound |
| `fx/` | flashes, tracers, impacts, blood, blasts | fx (second wave) |
| `ui/hud/` | the HUD | hud |
| `app/`, `ui/menu/`, `ui/theme/` | menus, settings, the flow between screens, the theme | menus |
| `bots/` | bots | bots (second wave) |
| `export_presets.cfg`, `tools/godot/build*`, `.github/workflows/godot.yml`, `godot/README.md` | the Windows build and CI | build |

`tools/godot/` (at the top of the repository, next to the other tools) holds the bun and python scripts that read the browser game's files and write files for Godot. Things made by them go where the table says.

## How the rules are translated

These rules make three people's files fit together without talking. Follow them exactly.

1. **One Blood file, one GDScript file, same names.** `core/x.blood` becomes `sim/x.gd` with `class_name SlamX extends SlamK` (`world` → `SlamWorld`, `move` → `SlamMove`, `fight` → `SlamFight`, `spawns` → `SlamSpawns`, `team` → `SlamTeam`, `modes` → `SlamModes`, `guns` → `SlamGuns`, and `slam.blood` → `Slam`). Every Blood function becomes a `static func` of the same name with the same parameters in the same order. Keep the doc comments.
2. **Constants**: those of `core/types.blood` are in `SlamK`, and you read them bare (`DT`, `RUN`). A `const` of another file lives in that file's class; from elsewhere write `SlamWorld.WIDE`.
3. **Calls across files are written with the class**: `SlamWorld.fits(w, x, y, z, h)`, `SlamFight.hurt(...)`. Within a file, bare.
4. **`ev` and `log` are one thing**: wherever Blood passes `mut ev: [Event], mut log: [u32]`, pass one `log: SlamLog` in their place. `say(log, at(E_JUMP, ...))` works as in Blood. `log[0]` is `log.n()`, `ev[i]` is `log.list[i]`.
5. **The world**: Blood's packed `world: [u32]` and `open(world)` are gone. A `SlamWorld` is an object that is built once from the solids, the ground and the area. Blood's methods on it stay methods: `w.solid(i)`, `w.near(x, z)` (returns a `PackedInt32Array` of solid numbers), `w.land_at(x, z)`, `w.lean_at(x, z)`, and its fields stay fields (`w.water`, `w.bottom`). Blood's plain functions that take `w` stay static functions that take `w` first: `SlamWorld.cast(w, ox, oy, oz, dx, dy, dz, most, skip)`, `SlamWorld.fits(w, ...)`, `SlamWorld.sees(w, ...)`. So do those that take a solid: `SlamWorld.top_at(b, x, z)`, `SlamWorld.over(b, x, z)`, `SlamWorld.side_of(b, x, z)`.
6. **Methods on a player** are already on `SlamPlayer`: `p.gun()`, `p.gun_id()`, `p.ammo()`, `p.set_ammo(n)`. `p.has(perk)`, `p.big()` and `p.takes()` are gone: no perk is ever had, nobody is big, every shot takes one round.
7. **Several results**: two floats come back as a `Vector2`, three as a `Vector3`, anything else as an `Array`. (`side_of` → `Vector3(gap, ox, oz)`, `lean_at` → `Vector2`, `toss` → `Vector3`.)
8. **`mut` numbers**: `bounce(w, mut x, mut y, mut z, mut vx, mut vy, mut vz, r, keep)` is `SlamWorld.bounce(w, f: SlamFlight, r, keep) -> float`. The caller copies the six numbers in and out.
9. **Copies.** Blood records are values: `let p = ps[i]` is a copy and only `ps[i] = p` writes it back, and `let d = c` leaves `c` alone. GDScript objects are references. Where the copy is always written back, working on the original is the same. Where it is not (an early `return` before the write, a changed copy that is thrown away, `let q = pr[k]` that is only sometimes stored), use `.clone()` and `.copy_from()`. Every record has both. Read each function for this; it is the one way this translation goes wrong silently.
10. **Whole numbers** are u32 in Blood. Where it matters (`scramble`, anything marked `@overflow(wrap)`, `seq * 2 + 1`), mask with `& 0xFFFFFFFF`. `x.to_u32()` is `whole(x)`. `u64` indices are plain `int`.
11. **Names Godot owns**: a function or variable called `pass`, `match`, `floor`, `min`, `max`, `range`, `sign`, `load` and the like gets an underscore or a better name (`pass` → `pass_to`). Say so in a comment at the function.
12. **What is left out**: see the top of `sim/k.gd`. Where the original branches on something that is gone (`p.has(PK_...)`, `kit`, `p.carry`, `BENNY`, semtex, stim, `M_DUNK`, `M_RANGE`, `dummy`), take the branch that is true for somebody without it and delete the other. Keep the stun and the smoke in the rules even though only the stun is handed out.
13. **Records** are made by `tools/gen_types.py`. If a field is missing, tell the lead; do not edit `sim/types/*.gd` by hand.
14. Do not "improve" the rules while translating. If you think the original has a bug, translate it faithfully and put it in your report.

The referee: `tools/godot/oracle*` runs the original compiled rules (`public/slam.wasm`, through `shared/core.ts`) and writes down what they did, and tests under `tests/oracle/` make the GDScript rules do the same and compare. Numbers may differ in the last bits (Blood computes in 32-bit floats, GDScript in 64), so compare one step at a time from the original's state, within about 1e-4.

## How the parts of the picture fit together

Everything that shows or sounds a match reads one object, `MatchView` (`game/match_view.gd`), and never the network or the rules directly. The client fills it before each drawn frame: `view.seats[i]` is a `SlamPlayer` as it should be drawn now (my own played ahead, the others smoothed), `view.m` the match, `view.projs` what flies, `view.me` my seat, `view.eyes` whose eyes the camera has. `view.happened(e)` fires once for every event at the moment it should be seen and heard.

Each part is one scene whose root script has `func attach(view: MatchView) -> void`. It connects to `view.happened` there and does the rest in `_process`.

| Scene | Root class | Shows |
|---|---|---|
| `res://maps/foundry/foundry.tscn` | `Node3D` | the whole look of the map: brushes, props, light, sky, environment. No `attach`. No physics bodies. |
| `res://game/eyes.tscn` | `Eyes` (`Camera3D`) | the camera: at the eyes of `view.eyes`, field of view, zoom on the sights, kick |
| `res://actors/hands/hands.tscn` | `Hands` (`Node3D`) | arms and gun of `view.eyes`. Added as a child of the camera. |
| `res://actors/soldiers.tscn` | `Soldiers` (`Node3D`) | everybody else, and third-person guns |
| `res://fx/fx.tscn` | `Fx` (`Node3D`) | flashes, tracers, impacts, blood, blasts, stuns |
| `res://audio/match_sound.tscn` | `MatchSound` (`Node`) | everything heard in a match |
| `res://ui/hud/hud.tscn` | `Hud` (`CanvasLayer`) | the HUD |

Until the real client exists, use `DemoView.make()` for a match that nobody plays, and build a small demo scene of your own next to your part (`<part>/demo.tscn`) that moves things about and fires events, so your part can be looked at alone.

Places and angles are the rules' own and need no conversion: metres, y up, yaw 0 looks along -z (`rotation.y = yaw`), pitch above 0 looks up (`rotation.x = pitch`). A player's `x, y, z` is the middle of the feet; the eyes are at `p.eye()`.

Autoloads are named in `project.godot`: `Settings` (`app/settings.gd`), `App` (`app/app.gd`), `Net` (`net/net.gd`), `Sfx` (`audio/sfx.gd`). Their owners fill them in.

## Running things

- Godot is `godot` (4.7.2). GDScript only, no C#, no GDExtension, no addons. If you believe an addon is the right answer, say so in your report instead of adding it.
- Your knowledge of Godot may be older than 4.7. When an API does not behave as you expect, look it up (`godot --doctool <dir>` writes the class reference as XML, or read docs.godotengine.org) rather than guessing.
- **After adding a script with `class_name`, or any new asset, run `godot --headless --path godot --import`**. Until then Godot does not know the class, and scripts that use it fail to parse.
- **Godot hangs silently on a script that does not parse.** Never run it without `timeout`, and look for `SCRIPT ERROR` in the output. `godot/tools/test.sh` does both.
- Tests: `godot/tools/test.sh` runs everything under `godot/tests/`; `godot/tools/test.sh move` only files with `move` in the name. A test file is `tests/<area>/test_<name>.gd` that `extends SlamTest` with methods `test_*`. Write tests for what you build; they must pass before you land.
- Pictures: `godot/tools/shot.sh res://your/demo.tscn /abs/path/out.png [frames]` renders on the processor. **Do not use the graphics card** (no `godot` with a window on the NVIDIA card, no browsers with GPU): the machine has one old card that other work depends on. Look at your pictures with the Read tool. If something is meant to be seen, you have not finished until you have looked at it.
- The machine is shared by many agents: 20 cores, 32 GB. Stop every process you start. Give long commands a time limit. Write scratch files to `~/.cache/slamtastic-godot/<your-name>/`, not `/tmp`.
- `python` is `python3`. For a missing package: `uv run --with pillow python3 script.py`. The browser game's tools run with `bun` from the repository root (`bun install` once if `node_modules` is missing).
- Background reading, written for this port: `~/.cache/slamtastic-godot/notes/assets.md` (every file format of the browser game and how to get it into Godot, with working scripts in `notes/scratch/`) and `~/.cache/slamtastic-godot/notes/comp-cod.md` (what competitive players expect).

## Files and git

- Commit `*.import` and `*.uid` files next to what they belong to. Never commit `.godot/`.
- Big source files that Godot only needs in converted form are not copied in: convert them into `godot/`, and keep the script that did it in `tools/godot/`.
- **Sounds**: the licence of most sound effects forbids passing them on as loose files, so unpacked `.wav` and `.ogg` files are never committed. They are git-ignored and made from `public/sound/*.pack` by a script (owner: sound).
- The browser game's CI type-checks everything under `tools/`, so after changing a `.ts` file in `tools/godot/` run `bun run check` from the repository root: unused names and imports are errors there.
- Anything CC BY must keep its credit: if you bring in a file, check `CREDITS.md` says where it is from.
- Never write the name of the machine you run on in anything that is committed.

### Landing your work

Everybody lands on the shared branch `godot-port`, early and often: a finished file that others wait for is worth landing before the rest of your task is done.

```sh
git add -A godot tools/godot && git commit -m "..."     # your own paths only
git merge godot-port                                     # take in what the others landed
godot/tools/test.sh                                      # everything still passes
git push . HEAD:godot-port                               # fast-forward only; if refused, merge again
```

If the merge conflicts in a file you do not own, keep theirs. If `godot/tools/test.sh` fails in somebody else's part after a merge, do not fix their part: land anyway if your own tests pass, and say what fails in your report. Never rewrite history, never force.

## When you finish

Your last message is your report to the lead, who has not seen your work. Say: what exists now and where, how you checked it (commands, and what you looked at), what is not done or not checked, what you need from other owners, and anything in the original game that looked wrong. Say plainly what failed.

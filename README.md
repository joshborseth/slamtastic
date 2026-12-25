<img src="assets/icon.svg" width="64" height="64" alt="">

# Slamtastic

A 4v4 military shooter that runs in the browser. Jetpacks, wall runs, slides, four modes, ranked play. Mouse and keyboard or controller.

The rules of the game (movement, guns, hits, modes) are written in [Blood](https://github.com/anomalyco/blood) and compiled to one small WebAssembly file. The server runs it to decide what happens. The page runs the same file to play your own moves at once, so both always agree.

![Stormbreak, late sun](assets/stormbreak.jpg)

| | | |
|---|---|---|
| ![Drydock](assets/drydock.jpg) | ![Foundry](assets/foundry.jpg) | ![Stormbreak in the storm](assets/night.jpg) |

Three maps, each at two hours: **Stormbreak**, an island fort with a harbour and a wreck, **Drydock**, a working shipyard, and **Foundry**, a steelworks. Seven guns, five classes you build from them with sights, muzzles, grips and magazines, twenty camouflages, soldiers you put together yourself, killcams, medals, and a practice range with a timed course.

## Play it

```sh
bun install
bun run build page
bun run start        # http://localhost:5190
```

The compiled rules are in the repository, so you do not need Blood just to run the game.

To play with others, open the same address from another computer. Controllers, full screen and the keyboard lock only work on `localhost` or over HTTPS, so put it behind something that gives you HTTPS before you share it.

| Setting | Default | |
|---|---|---|
| `PORT` | `5190` | |
| `HOST` | `0.0.0.0` | |
| `PROXIES` | `1` | How many proxies stand in front of the server and add to `X-Forwarded-For`. `0` when players connect straight to it, or they could make up where they come from. The limits for each address (32 open connections, 25 tries to log in in ten minutes) go by it. Only believed when the connection comes from a private address. |
| `SLAM_DB` | `data/slam.db` | Accounts, ratings and match history. `:memory:` forgets everything. |

One processor core holds about 50 full matches, 400 players, at 0.3 Mbit/s each. Matches live in memory: they end when the server stops, an unfinished ranked match changes nobody's rating, and open pages connect again by themselves. The database is one file, so run one server for each database.

## Modes

- **Team Deathmatch**: every enemy who goes down is a point. First to 50, or whoever is ahead after ten minutes.
- **Lockdown**: hold the zone. It moves every minute.
- **Fuse**: one life. Plant the bomb, or stop them.
- **Dunk**: take the core through their ring. Two points if you fly through with it, one for a throw.
- **Range**: alone, with steel targets, a drill, a timed course and every gun on a table.

Guests can play quick and private matches at once. Ranked needs an account and has separate queues for mouse and controller. An account is a name and a password, no email: a recovery code, shown once at sign-up, sets a new password if the old one is lost.

## Where things are

| | |
|---|---|
| `core/` | The rules, in Blood |
| `shared/` | Maps, the network format, and one match as both sides run it |
| `server/` | Matches, lobbies, ranked queues, accounts |
| `client/` | The page: picture, sound, input, menus |
| `tools/` | Builds, the light baker, and the scripts that made the art and sound |
| `public/` | Everything the page loads |
| `test/` | Tests of whole matches and of the server |

## Work on it

```sh
bun run build            # rules and page, needs Blood 0.0.21, clang and wasm-ld
bun run check            # types
bun test                 # whole matches, prediction, the server
cd core && blood test    # the rules on their own
bun run bake [map]       # after moving walls or lights in shared/maps
```

`tools/build.ts` reads `BLOOD_CC` and `BLOOD_WASM_LD` if clang and wasm-ld are not where it looks.

Five more tools help while changing things. `bun tools/crowd.ts 7 0 120` sends seven test players into Lockdown for two minutes, `bun tools/lag.ts 80 10` offers the game on port 5191 through a slow line, and `bun tools/line.ts` plays whole matches over lines of 20 to 150 ms and prints what that does to a fight. `bun tools/spawns.ts 4 8` plays eight matches of Team Deathmatch on every map and says how often somebody was down again within three seconds of coming back: run it after moving a wall or a spawn. `bun tools/kits.ts 400 -1 all` lets every gun fight with every set of parts against the same gun as issued, to see that no set is the one right answer: run it after changing a gun. None of them is part of the game: there are no bots in it.

## Credits

See [CREDITS.md](CREDITS.md).

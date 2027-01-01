<img src="assets/icon.svg" width="64" height="64" alt="">

# Slamtastic

A 4v4 military shooter that runs in the browser. Boots on the ground, slide cancels, a class editor with ten points to spend, and ranked play at the centre. Mouse and keyboard or controller.

The rules of the game (movement, guns, hits, modes) are written in [Blood](https://github.com/anomalyco/blood) and compiled to one small WebAssembly file. The server runs it to decide what happens. The page runs the same file to play your own moves at once, so both always agree.

![Stormbreak, late sun](assets/stormbreak.jpg)

| | | | |
|---|---|---|---|
| ![Halden](assets/halden.jpg) | ![Medina](assets/medina.jpg) | ![Lowtown, a rainy night](assets/lowtown.jpg) | ![Crosswind](assets/crosswind.jpg) |

Seven maps, the first six at two hours each: **Stormbreak**, an island fort with a harbour and a wreck, **Drydock**, a working shipyard, **Foundry**, a steelworks, **Medina**, an old desert town by the sea, **Halden**, a mountain station in deep snow, **Lowtown**, a few streets under a railway in a big city, in the rain at night, and **Crosswind**, an airfield with a long runway for long guns, the largest of them. Classes are built from ten points: guns, attachments, perks, equipment and wildcards. Twenty-eight camouflages, soldiers you put together yourself, killcams, medals, and a practice range with a timed course.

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
| `SLAM_FILMS` | `data/films` | Where the films of played matches lie. |
| `SLAM_FILMS_MB` | `2000` | How much room they may take. The oldest go first. |

One processor core holds about 35 full matches, 280 players, at 8 KB/s each and 25 for whoever watches. Matches live in memory and are written down when the server stops, and every 15 seconds in case it cannot. If it is back within five minutes they go on where they stood, and open pages find their seats by themselves. A ranked match that cannot go on changes nobody's rating. The database is one file, so run one server for each database.

## Modes

Ranked draws from the first four. A private series goes Hardpoint, Search and Destroy, Overload, Hardpoint, Search and Destroy:

- **Hardpoint**: hold the hill. It moves every minute. First to 250.
- **Search and Destroy**: one life a round. Plant the bomb, or stop them. First to six rounds.
- **Control**: attack or defend two zones, with a shared number of lives. First to three rounds.
- **Overload**: carry the core into their goal. First to eight.
- **Team Deathmatch**: every enemy who goes down is a point. First to 50, or whoever is ahead after ten minutes.
- **Range**: alone, with steel targets, aim drills, a trainer for slide cancels, a lap and a course against the clock, and every gun on a table. Every map can be walked alone, too.

A private match can be a whole scrim. League rules in one press set a best of five in which captains ban and pick the maps. The host names both sides, leaves out guns and equipment they agreed on, and can pause, or go on from any score after a stop. Casters watch from seats of their own, on a delay if the host wants one, with everybody's health, guns and equipment on the screen, an overhead map and a free camera. Each side can have one coach, who looks through the eyes of its four players, live, and is told no more than that side knows. Every ranked and private match is kept as a film: watch it from any angle at any speed, jump from one of your deaths to the next, draw on it, and copy the numbers of the whole series.

Open seats of a private match can be filled with bots, one by one or all at once, in four strengths from Recruit to Veteran. They play every mode with whoever is on their side, and make room for people: whoever joins takes the place of one, also in the middle of a match. There are none in quick and ranked matches, and nothing done against them counts toward a record or a rating. They think on a thread of their own, so that nobody in another match notices them. The first time they play on a map they need a second or two to get to know it, which is then kept in `data/ground`.

Guests can play quick and private matches at once. Ranked needs an account and has separate queues for mouse and controller, each with a rank of its own. A party is in the controller queue if everybody in it plays with a controller, and in the mouse queue if not. An account is a name and a password, no email: a recovery code, shown once at sign-up, sets a new password if the old one is lost.

No two accounts have the same name, so a name is all it takes to add a friend. They are looked up by any part of it, or picked from the people one has just played with, in private matches too. The Friends page shows who is online and what they are doing, and one press goes there: into their party, private match or open match, unless its host has switched that off. Everybody in a party can write to the others, the leaderboard can show friends only, and whoever is blocked cannot ask, invite, join or be heard.

## Where things are

| | |
|---|---|
| `core/` | The rules, in Blood |
| `shared/` | Maps, the network format, and one match as both sides run it |
| `server/` | Matches, lobbies, ranked queues, accounts |
| `server/bots/` | How bots and test players think |
| `client/` | The page: picture, sound, input, menus |
| `tools/` | Builds, the light baker, and the scripts that made the art and sound |
| `public/` | Everything the page loads |
| `test/` | Tests of whole matches and of the server |

## Work on it

```sh
bun run build            # rules and page, needs Blood 0.0.21, clang and wasm-ld
bun run check            # types
bun test                 # whole matches, prediction, the server
bun run browser --project chromium   # every map and every shader in a real browser, after `bun run build page` (once: `bun x playwright install chromium`)
cd core && blood test    # the rules on their own
bun run bake [map]       # after moving walls or lights in shared/maps
```

GitHub checks every pull request and `main` the same way (`.github/workflows/ci.yml`), each test file in a process of its own. It also opens every map in Chrome on Windows and Linux, and one in Firefox and WebKit, and builds and draws with every shader the game uses. Windows has a shader compiler of its own that refuses things all others take, and whoever plays there then sees nothing but white.

When something breaks in the page of a player, the page tells the server: what broke and where in the code, the release, the map, the browser and the graphics card, and nothing about who it was. `bun tools/oops.ts` lists it, the latest first (`SLAM_DB` as for the server).

`tools/build.ts` reads `BLOOD_CC` and `BLOOD_WASM_LD` if clang and wasm-ld are not where it looks. The light baker takes another compiler from `CC`.

More tools help while changing things. `bun tools/plays.ts` lets test players play every mode on every map for two minutes and writes a page and a heat map for each into `plays/`: who wins, where people fall, how long hills hold, what becomes of the sites, and which ways nobody takes. Run it after changing a map, a mode or a gun; `bun tools/plays.ts medina 1` looks at one map and one mode, with surer numbers. `bun tools/ladder.ts 300 30` plays a ranked month of 300 people through the real matchmaker and ladder. `bun tools/crowd.ts 7 0 120` sends seven test players into Hardpoint for two minutes, `bun tools/lag.ts 80 10` offers the game on port 5191 through a slow line, and `bun tools/line.ts` plays whole matches over lines of 20 to 150 ms and prints what that does to a fight. `bun tools/spawns.ts 4 8` plays eight matches of Team Deathmatch on every map and says how often somebody was down again within three seconds of coming back: run it after moving a wall or a spawn. `bun tools/kits.ts 400 -1 all` lets every gun fight with every set of parts against the same gun as issued, to see that no set is the one right answer: run it after changing a gun. `bun tools/marks.ts` lets hands of four skills do the aim drills of the Range, to see what the medals ask for, and `bun tools/lineups.ts` looks for the throws the game teaches on a map: run it after moving a wall. `bun tools/holes.ts <map>` looks around from everywhere one can stand and lists where one sees into a wall, out of the map or a missing floor, and `bun tools/ways.ts <map>` lists where the ways people take get narrow and what stands in them: run both after moving anything. `bun tools/lined.ts` finds the cloths and sheets that have a back of their own, which are then drawn from one side only: run it after adding a prop. None of them is part of the game, but the test players are the same bots that private matches have.

## Release it

1. **Merge to `main`.** The dev server follows `main`, with accounts of its own. Its credits page says which build it runs.
2. **Promote a build you like.** On GitHub: Actions, *Promote to production*, *Run workflow*. Leave the build empty for the newest on `main`, or name one. From a shell: `gh workflow run promote.yml -f build=95b2065e`.

Promoting only takes a commit of `main` that has passed CI. It points the branch `production` at it, gives it the next number (`v1`, `v2`, ...) and a release with what changed, and tells the production server, which goes live with it once nobody is in a match. Nothing else moves `production`.

If a release turns out bad, promote the one before it with *Go back* ticked. The database stays as it is.

## Credits

See [CREDITS.md](CREDITS.md).

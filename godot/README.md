# Slamtastic for Windows

The same game as in the browser, in Godot: 4v4 on Foundry, with a server that decides and bots for empty seats.

## Play

1. Get `Slamtastic.zip` from the newest entry on the [Releases](https://github.com/joshborseth/slamtastic/releases) page.
2. Unzip the whole folder somewhere.
3. Start `Slamtastic.exe`. Nobody has signed it, so Windows may say that it protected your computer: "More info", then "Run anyway".

It needs Windows 10 or 11, 64 bit. If no picture comes, update the driver of the graphics card, or start it with one of the two files named `If it does not start`. Tell us what happened, with `version.txt` and the newest file in `%APPDATA%\Godot\app_userdata\Slamtastic\logs`.

**Host**: "Host a match" in the menu, and say yes when Windows asks whether the game may use the network. The lobby shows the address your friends need.
**Join**: "Join a match", and type the address of whoever hosts.

The game uses port **5290**, over UDP; over TCP as well for those who join by a `ws://` address. In one house nothing has to be set up. Over the internet whoever hosts passes port 5290 on to their computer in their router.

**A server without a window**: `Dedicated server.bat` in the folder, or `slamtastic-server -- --server` on Linux (`Slamtastic-Server-Linux.tar` of the same release). Options: `--port 5290`, `--mode hp|snd|ctrl|tdm`, `--best 1|3|5`, `--bots 0-8`, `--skill 0-3`, `--auto`.

## Hosting

A match can be hosted from the menu ("Host a match") or by a server without a window, which goes on when whoever started it leaves the game. Both use port **5290**, UDP and TCP. Everybody needs the same version: whoever has another one is told "This server runs another version of the game", with both versions.

**On Windows**

1. Unzip `Slamtastic.zip` and start `Dedicated server.bat` in the folder. A black window says `Slamtastic server on port 5290, UDP and WebSocket.` and then who comes and goes. It serves as long as that window is open; Ctrl+C ends it.
2. When Windows asks whether the program may use the network, allow private networks, and public ones too if yours counts as one. If it never asked, and nobody gets in: Windows Security → Firewall → Allow an app, and add `Slamtastic.console.exe`.
3. Options go after the name, in a command prompt in that folder: `"Dedicated server.bat" --mode hp --best 5 --ready all`.

**On Linux** (64 bit; no screen, no graphics card, no Godot needed)

```sh
tar -xf Slamtastic-Server-Linux.tar                          # from the same release as the game: the server only lets in its own build
./slamtastic-server --headless -- --server --ready all       # the lone -- belongs there: what follows it is for the game and not for the engine
sudo ufw allow 5290                                          # only if there is a firewall, here ufw: UDP and TCP
```

From source it is `godot --headless --path godot -- --server`. Ctrl+C ends it. It needs about 250 MB of memory and a part of one core.

**Options**

| Option | |
|---|---|
| `--port 5290` | another port, for both UDP and TCP |
| `--mode hp`, `snd`, `ctrl`, `tdm` | Hardpoint, Search and Destroy, Control, Team Deathmatch; a series begins with this one |
| `--best 1`, `3`, `5` | games in a series. Best of five from `hp`: Hardpoint, Search and Destroy, Control, Hardpoint, Search and Destroy |
| `--ready all` | begins when everybody in the lobby is ready; without it as soon as one is |
| `--bots 0` to `8` | at most so many bots, for seats that nobody has; `--bots 0` for none |
| `--skill 0` to `3` | how good the bots are |
| `--limit`, `--minutes` | points or rounds to win, and the clock |

The first who joins is the host of the lobby and can change all of this there, and start. When the host leaves it is the next one, and the match goes on. There is no password: whoever knows the address can join.

**The router.** In one house nothing has to be set up. For friends over the internet the router has to pass the port on (it calls this port forwarding, or virtual server):

- port **5290**, **UDP and TCP**, to the address of the computer that hosts, in the house (`ipconfig` on Windows, `ip addr` on Linux: something like 192.168.1.20). UDP is what the game uses; TCP is only for those who join with `ws://`.
- Friends need the address of the house from outside, which any "what is my IP" page shows. If the router shows another one for itself, the provider shares one address among many customers, and forwarding cannot work: use a VPN such as Tailscale or ZeroTier, and join by the address it gives the host.

**Joining.** "Join a match", and one of these:

| Address | |
|---|---|
| `192.168.1.20` | in the same house |
| `203.0.113.7` or `play.example.com` | over the internet |
| `203.0.113.7:6000` | when the server has another port |
| `ws://203.0.113.7` | over TCP, for a network that lets no UDP through |
| `wss://something.example.com` | through a tunnel (such as Cloudflare's) that leads to TCP port 5290 |

Whoever loses the connection is back in the menu within ten seconds and can join again: a bot holds the seat meanwhile, and they come back to the side they were on, with the score of the match but not with their own kills.

"Could not reach ..." means that nobody answered: the server is not running, the port is not passed on, or a firewall is in the way. Try `127.0.0.1` on the computer that hosts, then its address from another one in the house, and only then from outside: where it stops working is where to look.

## Work on it

Read [AGENTS.md](AGENTS.md) first: how this folder is laid out, who owns what, how the rules are translated. You need Godot 4.7.2.

```sh
godot --headless --path godot --import   # once, and after new files
godot --path godot                       # play from source
godot/tools/test.sh                      # the tests
tools/godot/check.sh draw ~/pictures     # draw everything without a screen, and look at ~/pictures/sheet_0.png
tools/godot/build.sh                     # the build: godot/build/windows/Slamtastic.zip and godot/build/server/
```

- `build.sh` also needs Godot's export templates, python3, and bun and ffmpeg for the sounds, which are unpacked from `public/sound` and never committed.
- A file that is no Godot resource (json, gz ...) is only in the build if `include_filter` in `export_presets.cfg` names its kind. `build.sh` stops when one is missing.
- The build is made with Godot's release templates. There a script that reaches into `null` takes the game down without a word, where the same from source prints an error and goes on. `TEMPLATE=debug tools/godot/build.sh` makes one that does the same.
- An exported game refuses a scene on its command line. `tools/godot/check.sh` and `check.ps1` therefore lay an `override.cfg` with another main scene next to it.
- The `Slamtastic.zip` to give to people is the one CI makes on Windows (`tools/godot/export.ps1`): only there can Godot put Direct3D 12's compiled shaders into it. The one from `build.sh` is the same game, but compiles them at its first start: on GitHub's Windows, without a graphics card, the first match then took 116 seconds to load and not 78, and 65 from the second start on.
- `.github/workflows/godot.yml` builds all of it, then starts, tests and draws the game on real Windows, and says at each step what that proves.
- A release: push a tag `windows-<version>`, such as `windows-0.1.0`. The workflow builds and checks that commit, and puts `Slamtastic.zip` and the Linux server on the Releases page. The build calls itself by the tag, and a server only lets in players with the same build, so whoever runs a server updates it with every release.
- Windows begins with Direct3D 12, then tries Vulkan, OpenGL 3.3 and Direct3D 11 (ANGLE) by itself. The last two use Godot's plainer Compatibility renderer: a shader has to work there too.

## Quality levels

"Quality" in the settings under Video has four levels. They change how the fight looks and never what there is to see of an opponent: how far away things are drawn, what stands about, how far shadows reach and who throws them, the soldiers themselves, smoke and flashes are the same on all of them.

| | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Edges | FXAA | MSAA 2x | MSAA 4x | MSAA 4x |
| Shadow picture of the sun | 2048, in one piece, hard | 2048, in two steps | 4096, in two steps | 8192, in four steps |
| Darker corners (SSAO) | no | no | yes | yes |
| Glow around bright things | no | yes | yes | yes |
| Looks into the lit air of the hall | 5 | 6 | 9 | 9 |
| Textures at a slant | 2x | 4x | 8x | 16x |
| Steel that shows the hall around it | people and guns | people and guns | everything | everything |
| Fine shapes of props | half as far | 0.7 as far | as made | 1.5 as far |
| Shadows of weeds | no | no | yes | yes |

Medium is what a new player has. It is meant for a card like the GTX 1060 with 3 GB at 1920×1080. Whoever needs more frames than Low gives turns down "Resolution of the world" as well. What decides it stands at `set_quality` in `maps/foundry/foundry.gd`.

To measure a level: `godot --path godot -- --bench --bench-quality 1 --bench-size 1920x1080` (or `Slamtastic.exe -- --bench ...`). It plays the same minute every time and prints where it put its report.

`godot/bench/strict.sh` plays its fight and its bomb without a screen or a graphics card and fails if anything is made for the card, or any pipeline compiled, after the loading screen.

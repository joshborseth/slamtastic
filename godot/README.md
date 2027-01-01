# Slamtastic for Windows

The same game as in the browser, in Godot: 4v4 on Foundry, with a server that decides and bots for empty seats.

## Play

1. Get `Slamtastic.zip`. Until there are releases it is at the bottom of a run of the workflow [Godot](https://github.com/joshborseth/slamtastic/actions/workflows/godot.yml), under "Artifacts" (this needs a GitHub account).
2. Unzip the whole folder somewhere.
3. Start `Slamtastic.exe`. Nobody has signed it, so Windows may say that it protected your computer: "More info", then "Run anyway".

It needs Windows 10 or 11, 64 bit. If no picture comes, update the driver of the graphics card, or start it with one of the two files named `If it does not start`. Tell us what happened, with `version.txt` and the newest file in `%APPDATA%\Godot\app_userdata\Slamtastic\logs`.

**Host**: "Host a match" in the menu, and say yes when Windows asks whether the game may use the network. The lobby shows the address your friends need.
**Join**: "Join a match", and type the address of whoever hosts.

The game uses port **5290**, over UDP; over TCP as well for those who join by a `ws://` address. In one house nothing has to be set up. Over the internet whoever hosts passes port 5290 on to their computer in their router.

**A server without a window**: `Dedicated server.bat` in the folder, or `slamtastic-server -- --server` on Linux (the artifact `Slamtastic-Server-Linux`). Options: `--port 5290`, `--mode hp|snd|ctrl|tdm`, `--best 1|3|5`, `--bots 0-8`, `--skill 0-3`, `--auto`.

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
- `.github/workflows/godot.yml` builds all of it, then starts, tests and draws the game on real Windows, and says at each step what that proves.
- Windows begins with Direct3D 12, then tries Vulkan, OpenGL 3.3 and Direct3D 11 (ANGLE) by itself. The last two use Godot's plainer Compatibility renderer: a shader has to work there too.

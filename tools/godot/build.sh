#!/bin/bash
# From a clean checkout to the game for Windows and the server for Linux, in one command:
#   tools/godot/build.sh                      -> godot/build/windows/Slamtastic.zip and godot/build/server/
#   SKIP_TESTS=1 tools/godot/build.sh         the same without running the tests first
#   TEMPLATE=debug tools/godot/build.sh       with Godot's debug program: slower, but a script error is written down and the game goes on,
#                                             where the release program is simply gone. For trying things out with others.
#   PROJECT=/abs/p.tgz tools/godot/build.sh    also packs the imported project, to export it on Windows
# The game for Windows that is made here compiles its shaders when it is first started. Godot can only ship them compiled for Direct3D 12 when
# it exports on Windows itself and with a window; CI does that, see tools/godot/export.ps1.
# Needs: Godot 4.7.2 as `godot` (or GODOT=...) with its export templates, python3, git; bun and ffmpeg for the sounds.
set -euo pipefail
cd "$(dirname "$0")/../.."
GODOT=${GODOT:-godot}
out=godot/build
log=$(mktemp)
kept=
trap 'if [ -n "$kept" ]; then mv "$kept" godot/project.godot; fi; rm -f "$log"' EXIT
step() { printf '\n== %s\n' "$*"; }

version=$(git describe --tags --always --dirty --abbrev=8 2>/dev/null || echo unknown)
case "$("$GODOT" --version)" in 4.7.2.*) ;; *) echo "this needs Godot 4.7.2, and $GODOT is $("$GODOT" --version)"; exit 2 ;; esac
step "Slamtastic $version"
rm -rf "$out/windows" "$out/server"
mkdir -p "$out/windows/Slamtastic" "$out/server"

step "Sounds"
if [ -x tools/godot/sounds.sh ]; then
  tools/godot/sounds.sh
else
  echo "MISSING: there is no tools/godot/sounds.sh yet, so this build has no sounds"
fi

step "Import"
import_all() { timeout 1800 "$GODOT" --headless --path godot --import >"$log" 2>&1 || { tail -40 "$log"; echo "import failed"; exit 1; }; }
wrong() { grep -E -A3 "SCRIPT ERROR|Parse Error|SHADER ERROR|^ERROR" "$log"; }
import_all
# From a clean checkout scripts can be read before the classes and pictures they name are known, and say so. That is gone the second time.
if wrong >/dev/null; then import_all; fi
if wrong; then echo "errors on import"; exit 1; fi

step "Tests"
if [ "${SKIP_TESTS:-}" = 1 ]; then echo "skipped, as asked"; else godot/tools/test.sh; fi

# Godot can leave with 0 although something is missing from what it exported, so the words count too.
export_as() {
  step "$1"
  timeout 1800 "$GODOT" --headless --path godot "--export-${TEMPLATE:-release}" "$1" "$PWD/$2" >"$log" 2>&1 || { tail -40 "$log"; echo "export failed"; exit 1; }
  if grep -E -A3 "ERROR" "$log"; then echo "errors on export"; exit 1; fi
  [ -s "$2" ] || { tail -40 "$log"; echo "no $2"; exit 1; }
}
# The build carries its own version while it is exported: the menu shows it, and a server turns away whoever has another build.
kept=$(mktemp "$PWD/$out/project.XXXXXX")
cp -p godot/project.godot "$kept"
sed -i "s|^config/version=.*|config/version=\"$version\"|" godot/project.godot
grep -qF "config/version=\"$version\"" godot/project.godot || { echo "no config/version in project.godot"; exit 1; }
# What Godot keeps of earlier exports it uses again even when the settings of the export have changed.
rm -rf godot/.godot/exported
export_as Windows "$out/windows/Slamtastic/Slamtastic.exe"
export_as Server "$out/server/slamtastic-server"
# The project as it was exported, for tools/godot/export.ps1, which does it once more on Windows.
if [ -n "${PROJECT:-}" ]; then
  templates=$HOME/.local/share/godot/export_templates/4.7.2.stable
  tar -czf "$PROJECT" --exclude=godot/build --exclude=godot/.godot/exported --exclude=godot/.godot/shader_cache godot \
    -C "$templates" version.txt windows_release_x86_64.exe windows_release_x86_64_console.exe
fi
mv "$kept" godot/project.godot
kept=

step "Anything left out?"
# Godot takes along what it knows as a resource or has imported. Any other file is there when the game runs from source and gone in the
# build, without a word, unless the include_filter of export_presets.cfg names its kind.
python3 - <<'PY'
import fnmatch, re, subprocess, sys
text = open("godot/export_presets.cfg").read()
known = "gd tscn scn tres res material gdshader gdshaderinc".split()
never = ["*.import", "*.uid", "*.md", "*.py", "*.sh", "*.ps1", "*/.gitignore", "*/.gdignore", "*/project.godot", "*/export_presets.cfg"]
files = subprocess.run(["git", "ls-files", "-co", "--exclude-standard", "godot"], capture_output=True, text=True, check=True).stdout.split("\n")
there = set(files)
for filters in re.findall(r'^include_filter="(.*)"', text, re.M):
    lost = [f for f in files if f and f.rsplit(".", 1)[-1] not in known and f + ".import" not in there
            and not any(fnmatch.fnmatch(f, n) for n in never + filters.split(","))]
    if lost:
        print("not in the build, add their kind to include_filter in godot/export_presets.cfg:", *lost[:20], sep="\n  ")
        sys.exit(1)
PY

step "Papers"
timeout 120 "$GODOT" --headless --path godot --script "$PWD/tools/godot/build_licences.gd" -- "$PWD/$out/godot-licence.txt" >"$log" 2>&1 || { cat "$log"; exit 1; }
[ -s "$out/godot-licence.txt" ] || { cat "$log"; echo "no licence text"; exit 1; }
for dir in "$out/windows/Slamtastic" "$out/server"; do
  mkdir -p "$dir/licences"
  cp "$out/godot-licence.txt" "$dir/licences/Godot.txt"
  cp public/font/OFL.txt "$dir/licences/Fonts-OFL.txt"
  cp CREDITS.md "$dir/CREDITS.md"
  printf '%s\n' "$version" >"$dir/version.txt"
done
rm "$out/godot-licence.txt"
# What the engine cannot do by itself is to start anew after a driver has taken it down. These two are for that.
win=$out/windows/Slamtastic
bat() { printf '@echo off\r\nrem %s\r\nstart "" "%%~dp0Slamtastic.exe" %s %%*\r\n' "$2" "$3" >"$win/$1.bat"; }
bat "If it does not start - Vulkan" "The game with Vulkan instead of Direct3D 12." "--rendering-driver vulkan"
bat "If it does not start - OpenGL" "The game with OpenGL, for old graphics cards. It looks plainer." "--rendering-driver opengl3"
printf '@echo off\r\nrem A server without a window. More options after it: --port 5290 --mode hp --best 5 --bots 8 --skill 1\r\n"%%~dp0Slamtastic.console.exe" --headless -- --server %%*\r\npause\r\n' >"$win/Dedicated server.bat"
# The part of the README for players.
sed -n '/^## Play/,/^## Work/p' godot/README.md | sed '1d;$d' | sed -E 's/\[[^]]*\]\(([^)]*)\)/\1/g; s/\*\*//g; s/`//g; s/$/\r/' >"$win/README.txt"

step "Zip"
python3 - "$out/windows" <<'PY'
import os, sys, zipfile
root = sys.argv[1]
with zipfile.ZipFile(os.path.join(root, "Slamtastic.zip"), "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for at, _, files in sorted(os.walk(os.path.join(root, "Slamtastic"))):
        for f in sorted(files):
            p = os.path.join(at, f)
            z.write(p, os.path.relpath(p, root))
PY

step "Done: Slamtastic $version"
ls -lh "$win" "$out/windows/Slamtastic.zip" "$out/server"

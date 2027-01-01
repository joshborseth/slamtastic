#!/bin/bash
# Checks the game, or a build of it, without a screen and without the graphics card.
#   tools/godot/check.sh tests <program>        the project's tests inside an exported Linux program, such as the server
#   tools/godot/check.sh tests <file.exe|pck>   the same with the files of a Windows build, run by Godot's release program for Linux, which
#                                               like the one for Windows dies without a word where the editor's prints an error and goes on
#   tools/godot/check.sh draw <folder> [source|file.exe|pck] [part of a path ...]
#                                               draws everything there is to draw (godot/tests/draw/draw.gd) on the processor, Forward+ through
#                                               Mesa's Vulkan. DRIVER=opengl3 draws with the renderer old machines fall back to.
# What only Windows can tell, check.ps1 checks there.
set -u
here=$(cd "$(dirname "$0")/../.." && pwd)
GODOT=${GODOT:-godot}
what=${1:-}
shift || true
log=$(mktemp)
side=
trap 'rm -rf "$log" "$side"' EXIT

# Godot's release program with somebody else's files next to it. Without export templates on this machine the editor's has to do.
template=$HOME/.local/share/godot/export_templates/4.7.2.stable/linux_release.x86_64
with_files() {
  ln -s "$(realpath "$1")" "$side/game.pck"
  if [ -e "$template" ]; then
    cp "$template" "$side/game" && chmod +x "$side/game"; run=("$side/game")
  else
    echo "no export templates here: drawn and tested with the editor's Godot instead"; run=("$GODOT" --main-pack "$side/game.pck")
  fi
}

# Exported programs refuse a scene on the command line, so another main scene is laid next to them, in a file Godot reads for that purpose.
other_scene() { printf '[application]\n\nrun/main_scene="%s"\nrun/flush_stdout_on_print=true\n' "$1"; }

case "$what" in
tests)
  prog=$(realpath "$1"); shift
  side=$(mktemp -d)
  other_scene res://tests/run.tscn >"$side/override.cfg"
  case "$prog" in
  *.exe|*.pck) with_files "$prog"; run+=(--headless) ;;
  *) ln "$prog" "$side/game" 2>/dev/null || cp "$prog" "$side/game"; run=("$side/game" --headless) ;;
  esac
  (cd "$side" && timeout "${TEST_TIMEOUT:-900}" "${run[@]}" -- "$@") 2>&1 | tee "$log"
  code=${PIPESTATUS[0]}
  grep -qE "SCRIPT ERROR|Parse Error" "$log" && { echo "script errors"; exit 2; }
  grep -qE "^[1-9][0-9]* tests, 0 failed" "$log" || { echo "the tests did not come to a good end"; exit 2; }
  ;;
draw)
  mkdir -p "$1"; to=$(realpath "$1"); shift
  from=${1:-source}; shift || true
  if [ "$from" = source ]; then
    run=("$GODOT" --path "$here/godot" res://tests/draw/draw.tscn)
  else
    side=$(mktemp -d)
    other_scene res://tests/draw/draw.tscn >"$side/override.cfg"
    with_files "$from"
  fi
  # Pictures on the processor take turns on a shared machine, see godot/tools/shot.sh.
  locks=${SHOT_LOCKS:-$HOME/.cache/slamtastic-godot/locks}
  mkdir -p "$locks"
  waited=0
  while :; do
    for n in 1 2 3 4; do
      exec 9>"$locks/shot.$n"
      if flock -n 9; then break 2; fi
      exec 9>&-
    done
    sleep 2; waited=$((waited + 2))
    [ "$waited" -ge "${SHOT_WAIT:-1800}" ] && { echo "no free place after $waited s"; exit 3; }
  done
  for lvp in /usr/share/vulkan/icd.d/lvp_icd.json /usr/share/vulkan/icd.d/lvp_icd.x86_64.json; do [ -e "$lvp" ] && break; done
  xvfb-run -a -s "-screen 0 1920x1080x24" env VK_ICD_FILENAMES="$lvp" VK_DRIVER_FILES="$lvp" \
    __EGL_VENDOR_LIBRARY_FILENAMES=/usr/share/glvnd/egl_vendor.d/50_mesa.json __GLX_VENDOR_LIBRARY_NAME=mesa LIBGL_ALWAYS_SOFTWARE=1 LP_NUM_THREADS=4 \
    timeout "${DRAW_TIMEOUT:-1500}" "${run[@]}" --rendering-driver "${DRIVER:-vulkan}" --audio-driver Dummy -- "$to" "$@" 2>&1 | tee "$log"
  code=${PIPESTATUS[0]}
  grep -q "^draw: finished with 0" "$log" || { echo "the drawing did not come to a good end"; exit 2; }
  ;;
*)
  sed -n '2,8s/^# \{0,1\}//p' "$0"; exit 2 ;;
esac
[ "$code" = 124 ] && { echo "timed out"; exit 2; }
exit "$code"

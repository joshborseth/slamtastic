#!/bin/bash
# Takes a picture of a scene on the processor, without the graphics card and without a screen:
#   godot/tools/shot.sh res://maps/foundry/look.tscn /path/out.png [frames=30] [width=1280] [height=720]
# Slow (a frame can take a second) but the same renderer the game uses on Windows, Forward+, here through Mesa's llvmpipe.
# At most three pictures are taken at once on the whole machine, each on four cores: one of the whole game takes 6 GB, and more than that runs the machine out of memory.
# The others wait their turn, so do not start several and do not give up early.
cd "$(dirname "$0")/.." || exit 2
# A picture run that was killed leaves its screen (Xvfb) running for ever: xvfb-run only clears up when it ends by itself.
# So every run first stops the screens nobody owns any more and nobody draws on.
for x in $(pgrep -u "$(id -u)" -x Xvfb); do
  parent=$(ps -o ppid= -p "$x" | tr -d ' ')
  [ "$parent" = 1 ] || [ "$(ps -o comm= -p "$parent")" = systemd ] || continue
  line=$(tr '\0' ' ' < "/proc/$x/cmdline" 2>/dev/null)
  auth=$(echo "$line" | grep -o '/tmp/xvfb-run\.[A-Za-z0-9]*') || continue
  screen=$(echo "$line" | grep -o '^Xvfb :[0-9]*' | cut -d' ' -f2)
  grep -qsz "^DISPLAY=$screen\$" /proc/[0-9]*/environ 2>/dev/null && continue
  kill "$x" 2>/dev/null && rm -rf "$auth"
done
locks=${SHOT_LOCKS:-$HOME/.cache/slamtastic-godot/locks}
mkdir -p "$locks"
waited=0
while :; do
  for n in 1 2 3; do
    exec 9>"$locks/shot.$n"
    if flock -n 9; then break 2; fi
    exec 9>&-
  done
  sleep 2; waited=$((waited + 2))
  [ "$waited" -ge "${SHOT_WAIT:-1800}" ] && { echo "shot: no free place after $waited s"; exit 3; }
done
xvfb-run -a env VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.json __EGL_VENDOR_LIBRARY_FILENAMES=/usr/share/glvnd/egl_vendor.d/50_mesa.json LP_NUM_THREADS=4 \
  timeout "${SHOT_TIMEOUT:-600}" "${GODOT:-godot}" --path . --rendering-driver vulkan --audio-driver Dummy res://tools/shot.tscn -- "$@" 9>&-

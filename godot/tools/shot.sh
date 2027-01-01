#!/bin/bash
# Takes a picture of a scene on the processor, without the graphics card and without a screen:
#   godot/tools/shot.sh res://maps/foundry/look.tscn /path/out.png [frames=30] [width=1280] [height=720]
# Slow (a frame can take a second) but the same renderer the game uses on Windows, Forward+, here through Mesa's llvmpipe.
# At most four pictures are taken at once on the whole machine, each on four cores: more than that and it runs out of memory.
# The others wait their turn, so do not start several and do not give up early.
cd "$(dirname "$0")/.." || exit 2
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
  [ "$waited" -ge "${SHOT_WAIT:-1800}" ] && { echo "shot: no free place after $waited s"; exit 3; }
done
xvfb-run -a env VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.json __EGL_VENDOR_LIBRARY_FILENAMES=/usr/share/glvnd/egl_vendor.d/50_mesa.json LP_NUM_THREADS=4 \
  timeout "${SHOT_TIMEOUT:-600}" "${GODOT:-godot}" --path . --rendering-driver vulkan --audio-driver Dummy res://tools/shot.tscn -- "$@" 9>&-

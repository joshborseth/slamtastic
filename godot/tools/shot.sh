#!/bin/bash
# Takes a picture of a scene on the processor, without the graphics card and without a screen:
#   godot/tools/shot.sh res://maps/foundry/look.tscn /path/out.png [frames=30] [width=1280] [height=720]
# Slow (a frame can take a second) but the same renderer the game uses on Windows, Forward+, here through Mesa's llvmpipe.
cd "$(dirname "$0")/.." || exit 2
exec xvfb-run -a env VK_ICD_FILENAMES=/usr/share/vulkan/icd.d/lvp_icd.json __EGL_VENDOR_LIBRARY_FILENAMES=/usr/share/glvnd/egl_vendor.d/50_mesa.json \
  timeout "${SHOT_TIMEOUT:-600}" "${GODOT:-godot}" --path . --rendering-driver vulkan --audio-driver Dummy res://tools/shot.tscn -- "$@"

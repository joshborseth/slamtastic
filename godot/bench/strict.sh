#!/bin/bash
# Plays the fight and the bomb of the benchmark with the game's own renderer, drawn by the processor and without a screen, and fails if in the middle of them anything is made for the card
# or any pipeline is compiled: whatever that is stops the picture of whoever sees it first, and belongs behind the loading screen (game/warm.gd).
#   godot/bench/strict.sh [seconds=30] [more options of the benchmark]      needs xvfb and Mesa's lavapipe; some minutes and up to 5 GB
# 0 if nothing was made, 3 if something was. The report says at which second. The counts do not depend on how fast the machine is: each picture is a twentieth of a second of the fight.
# What the game itself makes, shapes of the HUD, letters, nodes and files, is looked at much faster by tests/game/test_nothing_new.gd, which also says what caused it.
cd "$(dirname "$0")/.." || exit 2
into=${INTO:-$(mktemp -d)}
# The places of tools/shot.sh: no more than three such things at once on one machine.
locks=${SHOT_LOCKS:-$HOME/.cache/slamtastic-godot/locks}
mkdir -p "$locks"
while :; do
  for n in 1 2 3; do
    exec 9>"$locks/shot.$n"
    flock -n 9 && break 2
    exec 9>&-
  done
  sleep 2
done
seconds=${1:-30}; shift
xvfb-run -a -s "-screen 0 640x480x24" env GALLIVM_PERF=nopt VK_ICD_FILENAMES="${VK_ICD_FILENAMES:-/usr/share/vulkan/icd.d/lvp_icd.json}" LP_NUM_THREADS=4 \
  timeout "${STRICT_TIMEOUT:-1500}" "${GODOT:-godot}" --path . --rendering-driver vulkan --audio-driver Dummy --fixed-fps 20 -- \
  --bench --bench-strict --bench-quality 1 --bench-size 192x108 --bench-only fight,bomb --bench-seconds "$seconds" --bench-no-window --bench-into "$into" "$@" > "$into/log" 2>&1 9>&-
was=$?
grep -E "^bench: made|  (fight|bomb): something|SCRIPT ERROR" "$into/log"
echo "strict: $([ $was = 0 ] && echo "nothing was made in the middle of play" || echo "failed with $was"), see $into/log"
exit $was

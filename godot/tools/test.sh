#!/bin/bash
# Runs the tests of the Godot project without a screen:  godot/tools/test.sh [part of a file name ...]
# Scans for new scripts first (a new `class_name` is unknown until then), stops after ten minutes, and fails on any script error:
# a script that does not parse would otherwise leave Godot waiting for ever without a word.
cd "$(dirname "$0")/.." || exit 2
GODOT=${GODOT:-godot}
log=$(mktemp)
trap 'rm -f "$log"' EXIT
timeout 600 "$GODOT" --headless --path . --import >"$log" 2>&1 || { tail -40 "$log"; echo "import failed"; exit 2; }
grep -E "SCRIPT ERROR|Parse Error" "$log" && { echo "script errors on import"; exit 2; }
timeout "${TEST_TIMEOUT:-600}" "$GODOT" --headless --path . res://tests/run.tscn -- "$@" 2>&1 | tee "$log"
code=${PIPESTATUS[0]}
grep -qE "SCRIPT ERROR|Parse Error" "$log" && { echo "script errors"; exit 2; }
[ "$code" = 124 ] && { echo "timed out"; exit 2; }
exit "$code"

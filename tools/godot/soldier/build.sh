#!/bin/bash
# Makes everything of the soldiers that Godot needs out of the browser game: outfits, pictures, clips and the four guns as others see them.
#   tools/godot/soldier/build.sh [clips]        # with `clips`, only the movement and the guns: a few seconds
# The soldiers come from commit 697c3641, the head of pull request 22 ("Soldiers look like operators"): their heads and trunks fit what a bullet meets better than those of main.
# Once that is merged, FROM=HEAD takes them from here. Scratch files go to $WORK.
set -e
cd "$(dirname "$0")/../../.."
here=tools/godot/soldier to=godot/actors/soldier
FROM=${FROM:-697c3641} WORK=${WORK:-$HOME/.cache/slamtastic-godot/soldiers/work}; export WORK ROOT=$WORK/src-$FROM
[ -d node_modules ] || bun install --frozen-lockfile
mkdir -p "$WORK/out" "$to/clips"
if [ ! -d "$ROOT" ]; then mkdir -p "$ROOT"; git archive "$FROM" client shared package.json tsconfig.json public/soldiers public/guns | tar -x -C "$ROOT"; fi
# Always the packages of this checkout: with two copies of three the loaders never find a file, and ask for it without end.
ln -sfn "$PWD/node_modules" "$ROOT/node_modules"
for p in legs ripsaw hornet verdict sidekick fall; do bun $here/clips.ts $p > "$WORK/$p.log" 2>&1 || touch "$WORK/failed" & done; wait
if [ "$1" != clips ]; then
  uv run --with pillow --with numpy python3 $here/pictures.py in "$ROOT/public" "$WORK"
  for m in Nightjar Grim Vapor Ronin; do bun $here/outfits.ts $m > "$WORK/$m.log" 2>&1 || touch "$WORK/failed" & done; wait
  uv run --with pillow --with numpy python3 $here/pictures.py out "$WORK" $to
fi
[ -e "$WORK/failed" ] && { rm "$WORK/failed"; tail -n 5 "$WORK"/*.log; exit 1; }
cp "$WORK"/out/*.glb $to/
timeout 300 godot --headless --path godot --import > "$WORK/import.log" 2>&1
timeout 100 godot --headless --path godot --script res://actors/soldier/make_clips.gd -- "$WORK/out" "res://actors/soldier/clips"

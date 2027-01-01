#!/bin/bash
# Makes every packed file in public/soldiers and client/gfx/soldier/bones.ts from the sources, in the right order, a few steps at a time.
#   tools/soldiers/build.sh <assets folder> <scratch folder> [kit.glb]
# The scratch folder holds what raw.py, backs.py and armour.py took out of the sources, and <assets folder>/operators holds swat-operator/ and fsb-operator/, <assets folder>/masks the four models of fierce.py; with kit.glb the vests, pouches and helmets are baked anew first (some minutes). motion.py and moves.bin are not part of this.
set -e
cd "$(dirname "$0")/../.."
A=$1 S=$2 KIT=$3
py() { uv run -q --with numpy,scipy,pillow python3 -I "tools/soldiers/$1.py" "$A" "$S" "${@:2}"; }
all() { local bad=0; for p in "${jobs[@]}"; do wait "$p" || bad=1; done; jobs=(); [ $bad = 0 ]; }
jobs=()
if [ -n "$KIT" ]; then
  py kits shirt
  blender -b --factory-startup -t 8 -P tools/soldiers/armour.py -- "$A" "$S" "$KIT"
fi
# People and the pictures of their clothes.
for part in "0 1 2 3 4" "5 6 7 8 9" "10 11 12 13"; do py heads $part & jobs+=($!); done
for part in k0 k1 k3 armour; do py kits $part & jobs+=($!); done
all
# Outfits, and the light between their pieces.
for i in 1 3; do (py kits $i; blender -b --factory-startup -t 4 --python-exit-code 1 -P tools/soldiers/shadows.py -- "$S" $i) & jobs+=($!); done
all
# The outfit from the free operator, on our skeleton, and the light between its pieces.
blender -b --factory-startup --python-exit-code 1 -P tools/soldiers/operators_raw.py -- "$A/operators" "$S"
py operators
blender -b --factory-startup -t 4 --python-exit-code 1 -P tools/soldiers/shadows.py -- "$S" 4
# Four more bodies and the free carrier, in the clothes of that operator: first their pictures, then each of them.
for part in arms plates rags; do py bodies $part & jobs+=($!); done
all
for i in 0 2 5 6 7; do (py bodies $i; blender -b --factory-startup -t 4 --python-exit-code 1 -P tools/soldiers/shadows.py -- "$S" $i) & jobs+=($!); done
all
# What is fitted to all of the heads.
for part in helmets assault visor soft hood headset; do py gear $part & jobs+=($!); done
py packs & jobs+=($!)
all
for part in m0 m1; do py masks $part & jobs+=($!); done
all
# Quad goggles, gas mask, steel face, demon and skull, and the hood with strips on it.
for part in n0 n1; do py fierce $part & jobs+=($!); done
py bodies hood & jobs+=($!)
all
py pack
bun tools/soldiers/pack.ts "$S/../made"
# Shade for every part, and worn colours: it works on what was just packed.
bun tools/soldiers/shade.ts

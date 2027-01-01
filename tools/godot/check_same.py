#!/usr/bin/env python3
"""Holds the pictures of two renderers against each other: what is drawn on Linux and looks otherwise on Windows is broken there, even if
it is not one flat colour.

  python3 tools/godot/check_same.py <folder> <other folder> [sheet.png]

Folders are searched below, and pictures of the same name belong together. A picture is cut into 16 x 9 fields and the worst field counts, as
the distance of its mean colour, 0 to 1 in red, green or blue. What draw.gd saw moving is caught at different moments, so that has more room:
molten metal alone, orange in one picture and white in the other, comes to 0.35.
Needs pillow."""
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw

STILL, MOVES = 0.05, 0.45

def pictures(folder):
    return {p.name: p for p in sorted(Path(folder).rglob("*.png")) if not p.name.startswith("sheet_")}

def moving(folder):
    lines = [l for r in Path(folder).rglob("report.txt") for l in r.read_text().splitlines()]
    return {l.split(" ", 1)[1].strip() for l in lines if l.startswith("moves ")}

def distance(a, b):
    small = [Image.open(p).convert("RGB").resize((16, 9), Image.Resampling.BOX) for p in (a, b)]
    return max(ImageChops.difference(*small).tobytes()) / 255

one, two = pictures(sys.argv[1]), pictures(sys.argv[2])
both = sorted(one.keys() & two.keys())
if not both:
    sys.exit("there are no pictures to compare")
moves = moving(sys.argv[1]) | moving(sys.argv[2])
wrong = lambda d, n: d > (MOVES if n in moves else STILL)
rows = sorted(((distance(one[n], two[n]), n) for n in both), reverse=True)
for d, n in [r for r in rows if wrong(*r)] + [r for r in rows if not wrong(*r)][:12]:
    print(f"{'FAIL' if wrong(d, n) else 'ok  '}  {d:.3f}  {n}{'  (moves)' if n in moves else ''}")
for n in sorted(one.keys() ^ two.keys()):
    print(f"note  only one of the two has {n}")
if len(sys.argv) > 3:
    shown = rows[:12]
    sheet = Image.new("RGB", (1290, 380 * len(shown)))
    draw = ImageDraw.Draw(sheet)
    for i, (d, n) in enumerate(shown):
        draw.text((4, 380 * i + 4), f"{d:.3f}  {n}", fill="white")
        for k, p in enumerate((one[n], two[n])):
            sheet.paste(Image.open(p).convert("RGB").resize((640, 360)), (650 * k, 380 * i + 20))
    sheet.save(sys.argv[3])
bad = sum(wrong(d, n) for d, n in rows)
print(f"{len(both)} pictures compared, {bad} are not the same")
sys.exit(1 if bad else 0)

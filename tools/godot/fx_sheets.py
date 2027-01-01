"""The sheets of the effects, from the browser game's `public/fx` to `godot/fx/sheets`:

    uv run --with 'pillow>=11.3' python3 tools/godot/fx_sheets.py

Godot reads no AVIF, so the books of pictures become WebP. All but the marks are numbers, not colours, and are squeezed for the graphics card.
The marks are cut into cells by godot/fx/fx_marks.gd when a match begins, so they stay as they are."""
import pathlib
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
FROM, TO = ROOT / "public/fx", ROOT / "godot/fx/sheets"
TO.mkdir(parents=True, exist_ok=True)

IMPORT = """[remap]

importer="texture"
type="CompressedTexture2D"

[params]

compress/mode={mode}
compress/high_quality=false
compress/normal_map=2
mipmaps/generate={mips}
process/fix_alpha_border=false
detect_3d/compress_to=0
"""

def put(name, im, squeeze):
    to = TO / f"{name}.webp"
    im.save(to, quality=93, method=6, exact=True)
    settings = TO / f"{name}.webp.import"
    if not settings.exists():
        settings.write_text(IMPORT.format(mode=2 if squeeze else 0, mips="true" if squeeze else "false"))
    print(to.relative_to(ROOT), to.stat().st_size // 1024, "KB")

for name in ["blast_a.avif", "blast_b.avif", "smoke_a.avif", "smoke_b.avif", "spark.webp", "wet.webp"]:
    put(name.split(".")[0], Image.open(FROM / name).convert("RGB"), True)
# The last two rows of the marks are empty.
for name in ["marks_a.webp", "marks_b.webp"]:
    im = Image.open(FROM / name)
    put(name.split(".")[0], im.crop((0, 0, 2048, 1792)), False)

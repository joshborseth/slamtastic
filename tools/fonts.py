"""Cuts the few weights we use out of the open variable fonts, for public/font.
   uv run --with fonttools --with brotli python3 -I tools/fonts.py <folder with Archivo[wdth,wght].ttf and Anybody-Italic[wdth,wght].ttf>"""
import sys
from pathlib import Path
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

src, out = Path(sys.argv[1]), Path(__file__).resolve().parent.parent / 'public/font'
CUTS = [  # file, source, width, weight
    ('slam', 'Anybody-Italic', 62, 900), ('cond-600', 'Archivo', 70, 600), ('cond-800', 'Archivo', 70, 800),
    ('text-450', 'Archivo', 95, 450), ('text-650', 'Archivo', 95, 650), ('wide-750', 'Archivo', 118, 750),
]
o = Options(); o.layout_features = ['kern', 'liga', 'tnum', 'lnum', 'ccmp', 'mark']; o.flavor = 'woff2'; o.hinting = False
for name, font, width, weight in CUTS:
    f = instantiateVariableFont(TTFont(src / f'{font}[wdth,wght].ttf'), {'wdth': width, 'wght': weight})
    s = Subsetter(o); s.populate(unicodes=[*range(0x20, 0x17F), *range(0x2010, 0x2027), 0x2039, 0x203A, 0x20AC, 0x2212, 0x2190, 0x2191, 0x2192, 0x2193]); s.subset(f)
    f.flavor = 'woff2'; f.save(out / f'{name}.woff2'); print(name, (out / f'{name}.woff2').stat().st_size)

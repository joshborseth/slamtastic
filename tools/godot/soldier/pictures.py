"""The pictures of the soldiers, in and out of what bun can read: `in <public folder> <work>` unpacks them, `out <work> <godot folder>` packs what was made."""
import glob
import os
import sys

import numpy as np
from PIL import Image

what, a, b = sys.argv[1:4]


def painted(base, arm):
    """The browser mixes the paint in while it draws: the sheet only holds light and dark (0.2159 is as it is) and in its alpha where paint goes. Here it is mixed in
    once, SURFACE of client/gfx/gunskin.ts without the grain, which nobody sees in somebody else's hands. All of ours wear the same paint, as in hands/shaders/gun.gdshader."""
    ramp = lambda lo, hi, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - lo) / (hi - lo), 0, 1))
    mix = lambda p, q, t: p + (q - p) * t
    sheet, arm = (np.asarray(i.convert('RGBA'), np.float64) / 255 for i in (base, arm))
    light = np.where(sheet[..., :3] <= 0.04045, sheet[..., :3] / 12.92, ((sheet[..., :3] + 0.055) / 1.055) ** 2.4)
    open_, rough, metal, rubbed = (arm[..., i:i + 1] for i in range(4))
    steel, paint = metal > 0.5, sheet[..., 3:]
    worn = ramp(0.35, 1.1, rubbed)
    color = light * (1.02, 1.0, 0.97)
    color = mix(color, np.where(steel, (0.3, 0.295, 0.285), color * 1.7 + 0.008), worn * np.where(steel, 0.75, 0.5))
    rough = np.clip(rough - worn * 0.14, 0.12, 1)
    own = np.array((0.0437, 0.0529, 0.0666))  # #3b4149
    tone = mix(own @ (0.3, 0.6, 0.1), own, 0.8) * (1.35, 1.29, 1.2) + 0.006
    c = tone * np.clip(light / 0.2159, 0.3, 2.2)
    chip = rubbed * 0.95
    bare = ramp(0.62, 0.74, chip)
    c = mix(c * (1 - (ramp(0.45, 0.62, chip) - bare) * 0.4), np.where(steel, (0.34, 0.33, 0.315), c * 1.5 + 0.02), bare)
    color = mix(color, c, paint) * mix(0.72, 1.0, open_)
    metal = mix(metal, np.where(steel, bare, 0.0), paint)
    rough = mix(rough, mix(0.42, 0.32, bare), paint)
    dark = np.where(color <= 0.0031308, color * 12.92, 1.055 * np.maximum(color, 1e-9) ** (1 / 2.4) - 0.055)
    flat = lambda x: Image.fromarray((np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB')
    return {'base': flat(dark), 'arm': flat(np.concatenate([open_, rough, metal], -1))}


if what == 'in':
    os.makedirs(f'{b}/raw', exist_ok=True)
    for f in glob.glob(f'{a}/soldiers/*.webp'):
        im = Image.open(f).convert('RGB')
        n = f'{b}/raw/{os.path.basename(f)[:-5]}'
        open(f'{n}.rgb', 'wb').write(im.tobytes())
        open(f'{n}.size', 'w').write(f'{im.width} {im.height}')
    # The four guns share one picture, a quarter each. The pistol's leaves room for a dark spot that whatever is plain steel looks at.
    for kind, far in (('base', 'colour'), ('nor', 'slope'), ('arm', 'stuff')):
        sheet = Image.new('RGBA', (1024, 1024), {'base': (26, 28, 30, 0), 'nor': (128, 128, 255, 255), 'arm': (255, 120, 190, 255)}[kind])
        for i, g in enumerate(('ripsaw', 'hornet', 'verdict', 'sidekick')):
            own = {k: Image.open(f'{a}/guns/{g}_far_{k}.webp') for k in ('base', 'nor', 'arm')}
            im = (own['nor'] if kind == 'nor' else painted(own['base'], own['arm'])[kind]).convert('RGBA')
            sheet.paste(im, (i % 2 * 512, i // 2 * 512))
        os.makedirs(f'{b}/out', exist_ok=True)
        sheet.save(f'{b}/out/guns_{far}.png')
else:
    for f in sorted(glob.glob(f'{a}/out/*.rgba')):
        d = open(f, 'rb').read()
        size = int((len(d) / 4) ** .5)
        im = Image.frombytes('RGBA', (size, size), d)
        n = os.path.basename(f)[:-5]
        if n.endswith('_slope'):
            im = im.convert('RGB')
        im.save(f'{b}/{n}.webp', quality=90, method=4, exact=True)
        print(n, os.path.getsize(f'{b}/{n}.webp') // 1024, 'KB')
    for f in sorted(glob.glob(f'{a}/out/guns_*.png')):
        im = Image.open(f)
        im = im if 'colour' not in f else im
        im.convert('RGB').save(f'{b}/{os.path.basename(f)[:-4]}.webp', quality=92, method=4)

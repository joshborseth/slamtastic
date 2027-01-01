"""The pictures of the soldiers, in and out of what bun can read: `in <public folder> <work>` unpacks them, `out <work> <godot folder>` packs what was made."""
import glob
import os
import sys

from PIL import Image

what, a, b = sys.argv[1:4]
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
            im = Image.open(f'{a}/guns/{g}_far_{kind}.webp').convert('RGBA')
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

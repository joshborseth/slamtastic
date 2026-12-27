"""Turns Poly Haven materials into the small files the game loads, and fetches those that are missing.

uv run --with pillow --with numpy python3 tools/textures.py [name ...]      only those named, or all of them
"""
import json
import os
import sys
import urllib.request

import numpy as np
from PIL import Image

from slopes import slopes

Image.MAX_IMAGE_PIXELS = None
SRC = os.environ.get('SLAM_ASSETS', os.path.expanduser('~/.cache/slamtastic-assets'))
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')

# Name in the game: where it is from, and what to do with it:
#   grey    takes the colour out, so a map can paint it
#   mean    the colour it should have on average, as people see it; `sat` how colourful (1 as it is)
#   ground  keeps how high each point stands (in the blue of _arm), so layers of the ground can lie between each other
#   size    of the pictures, 1024 if not said
MATERIALS = {
    'concrete': {'from': 'concrete_wall_008', 'grey': True}, 'floor': {'from': 'concrete_floor_worn_001'},
    'slab': {'from': 'hangar_concrete_floor'}, 'asphalt': {'from': 'asphalt_02'},
    'brick': {'from': 'factory_brick'}, 'redbrick': {'from': 'red_brick_03'},
    'container': {'from': 'container_side', 'grey': True}, 'corrugated': {'from': 'worn_corrugated_iron', 'grey': True},
    'plate': {'from': 'metal_plate_02'}, 'tread': {'from': 'metal_plate', 'grey': True}, 'painted': {'from': 'blue_metal_plate', 'grey': True},
    'rust': {'from': 'rusty_painted_metal'}, 'planks': {'from': 'weathered_planks'},
    'plaster': {'from': 'painted_plaster_wall', 'grey': True}, 'shutter': {'from': 'painted_metal_shutter'},
    'cloth': {'from': 'denim_fabric', 'grey': True, 'size': 512}, 'leather': {'from': 'fabric_leather_01', 'grey': True, 'size': 512},
    # Stormbreak: warm masonry, timber, clay and lime.
    'fort': {'from': 'medieval_blocks_05', 'mean': '#b5a68e', 'sat': 0.7}, 'ashlar': {'from': 'sandstone_blocks_05', 'mean': '#b8ab96', 'sat': 0.8}, 'sandstone': {'from': 'sandstone_blocks_04', 'mean': '#c3b8a2', 'sat': 0.65},
    'cobble': {'from': 'cobblestone_floor_04', 'mean': '#a39a88', 'sat': 0.8}, 'flag': {'from': 'grassy_cobblestone', 'mean': '#8d8670'}, 'timber': {'from': 'brown_planks_03', 'grey': True}, 'peeling': {'from': 'weathered_peeling_timber'},
    'rooftile': {'from': 'clay_roof_tiles_02'}, 'thatch': {'from': 'reed_roof_03'}, 'whitewash': {'from': 'white_rough_plaster'}, 'cliff': {'from': 'marble_cliff_03', 'mean': '#a39279', 'sat': 0.7}, 'canvas': {'from': 'hessian_380', 'grey': True},
    # The yards: glazed tiles, ore and coal, concrete that still shows the boards it was cast in.
    'tiles': {'from': 'long_white_tiles'}, 'ore': {'from': 'gravel_floor_02', 'grey': True}, 'slabwall': {'from': 'concrete_slab_wall', 'grey': True},
    # Halden: grey stone, larch, round logs, and floors one hears boots on.
    'granite': {'from': 'japanese_stone_wall', 'mean': '#8d9196', 'sat': 0.45}, 'larch': {'from': 'japanese_cedar_planks', 'mean': '#9a6540', 'sat': 0.8}, 'logs': {'from': 'wood_plank_wall', 'grey': True},
    'checker': {'from': 'floor_tiles_06', 'mean': '#a7a6a4', 'sat': 0.5}, 'parquet': {'from': 'herringbone_parquet', 'mean': '#a27b4f', 'sat': 0.9},
    # Medina: lime plaster that flakes off a clay wall, blue wash, square clay tiles.
    'stucco': {'from': 'rough_plaster_broken', 'mean': '#cbab80', 'sat': 0.72}, 'bluewash': {'from': 'blue_plaster_weathered', 'mean': '#6f9fb4', 'sat': 1.15}, 'patio': {'from': 'patio_tiles', 'mean': '#b9835a', 'sat': 0.8},
    # Ground
    'sand': {'from': 'coast_sand_01', 'ground': True, 'mean': '#d3b07a', 'sat': 1.15}, 'dunes': {'from': 'sand_01', 'ground': True, 'mean': '#dcbd86'},
    'grass': {'from': 'forrest_ground_01', 'ground': True, 'mean': '#6e7a3a'}, 'turf': {'from': 'rocky_terrain_02', 'ground': True, 'mean': '#66733a', 'sat': 0.9},
    'dirt': {'from': 'dirt_floor', 'ground': True, 'mean': '#a87b52', 'sat': 1.1}, 'mud': {'from': 'brown_mud_leaves_01', 'ground': True, 'mean': '#6e4f38', 'sat': 1.1},
    'cobbles': {'from': 'cobblestone_floor_08', 'ground': True, 'mean': '#9c9184', 'sat': 1.3}, 'flags': {'from': 'monastery_stone_floor', 'ground': True, 'mean': '#a08873'},
    'gravel': {'from': 'gravel_floor', 'ground': True, 'mean': '#a89478'}, 'rocks': {'from': 'aerial_rocks_02', 'ground': True, 'mean': '#8f7f5e', 'sat': 0.6},
    'snow': {'from': 'snow_02', 'ground': True, 'mean': '#dfe3ea'}, 'trodden': {'from': 'snow_floor', 'ground': True, 'mean': '#c3cad3', 'sat': 0.6}, 'ash': {'from': 'rocks_ground_02', 'ground': True, 'mean': '#6d6248', 'sat': 0.6},
}
LUMA = np.array([.2126, .7152, .0722], np.float32)


def fetch(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=180).read()


def picture(name, part):
    path = f'{SRC}/tex/{name}_{part}.jpg'
    if not os.path.exists(path):
        files = json.loads(fetch(f'https://api.polyhaven.com/files/{name}'))
        kind = {'diff': 'Diffuse', 'nor': 'nor_gl', 'arm': 'arm', 'disp': 'Displacement'}[part]
        with open(path, 'wb') as f:
            f.write(fetch(files[kind]['1k']['jpg']['url']))
    return Image.open(path)


def bend(im, e):
    a = np.asarray(im).astype(np.float32) / 255
    if e.get('grey'):
        l = a @ LUMA
        return np.repeat(np.clip(l / l.mean() * 0.62, 0, 1)[..., None], 3, 2)
    if 'sat' in e:
        l = (a @ LUMA)[..., None]
        a = l + (a - l) * e['sat']
    if 'mean' in e:
        want = np.array([int(e['mean'][i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
        a = np.clip(a, 0, None) * (want / a.mean((0, 1)))
    return np.clip(a, 0, 1)


def make(name, e):
    size = e.get('size', 1024)
    get = lambda part: picture(e['from'], part).convert('RGB').resize((size, size), Image.LANCZOS)
    diff = bend(get('diff'), e)
    arm = np.asarray(get('arm')).copy()
    if e.get('ground'):
        d = np.asarray(picture(e['from'], 'disp').convert('F').resize((size, size), Image.LANCZOS))
        lo, hi = np.percentile(d, (1, 99))
        arm[..., 2] = np.clip((d - lo) / max(hi - lo, 1), 0, 1) * 255
    out = {'diff': (diff * 255).astype(np.uint8), 'arm': arm}
    for part in ('diff', 'arm'):
        Image.fromarray(out[part]).save(f'{OUT}/tex/{name}_{part}.webp', quality=82, method=6)
    slopes(f'{OUT}/tex/{name}_nor.avif', get('nor'))
    linear = np.where(diff <= 0.04045, diff / 12.92, ((diff + 0.055) / 1.055) ** 2.4).mean((0, 1))
    print(name, 'albedo', [round(float(v), 3) for v in linear], flush=True)


def make_clouds(size=512):
    """Clouds that repeat without a seam: three of them in red, green and blue, and a smooth one in alpha for light under water."""
    def clouds(seed, first, octaves, fall):
        rnd, out = np.random.default_rng(seed), np.zeros((size, size), np.float32)
        for o in range(octaves):
            n = first << o
            a = rnd.random((n, n)) * 2 * np.pi
            t = np.arange(size) * n / size
            i = t.astype(int)
            f = t - i
            s = f * f * f * (f * (f * 6 - 15) + 10)
            def corner(dy, dx):
                g = a[np.ix_((i + dy) % n, (i + dx) % n)]
                return np.cos(g) * (f[None] - dx) + np.sin(g) * (f[:, None] - dy)
            top = corner(0, 0) * (1 - s[None]) + corner(0, 1) * s[None]
            low = corner(1, 0) * (1 - s[None]) + corner(1, 1) * s[None]
            out += (top * (1 - s[:, None]) + low * s[:, None]) * fall ** o
        lo, hi = np.percentile(out, (0.5, 99.5))
        return np.clip((out - lo) / (hi - lo), 0, 1)
    a = np.stack([clouds(1, 4, 6, 0.55), clouds(2, 3, 5, 0.5), clouds(3, 5, 5, 0.5), clouds(4, 6, 2, 0.4)], -1)
    Image.fromarray((a * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/tex/clouds.webp', quality=90, method=6, exact=True)


def sea(size=512):
    """One patch of small waves that repeats: how they slope in red and green, lace of foam in blue, how high they are in alpha."""
    rnd = np.random.default_rng(5)
    k = np.fft.fftfreq(size) * size
    x, y = np.meshgrid(k, k)
    d = np.hypot(x, y)
    d[0, 0] = 1
    # Waves run mostly with the wind, and the shorter they are the more ways they go.
    way = np.cos(np.arctan2(y, x) - 0.6)
    spread = 0.25 + 0.75 * np.abs(way) ** (6 / (1 + d / 12))
    f = np.fft.fft2(rnd.normal(size=(size, size))) * d ** -2.3 * spread * np.exp(-(3.2 / d) ** 2) * np.exp(-(d / 70) ** 2)
    f[0, 0] = 0
    h = np.fft.ifft2(f).real
    dx, dy = np.fft.ifft2(f * 1j * x).real, np.fft.ifft2(f * 1j * y).real
    scale = 0.2 / max(dx.std(), dy.std())
    # Lace: the walls between cells, in three sizes, pulled about by the waves.
    def cells(n, seed):
        r = np.random.default_rng(seed)
        p = (np.stack(np.meshgrid(np.arange(n), np.arange(n), indexing='ij'), -1) + r.random((n, n, 2)) * 0.9).reshape(-1, 2) * size / n
        i, j = np.meshgrid(np.arange(size), np.arange(size), indexing='ij')
        i, j = i + dx * scale * 24, j + dy * scale * 24
        near = np.full((2, size, size), 1e9, np.float32)
        for a, b in p:
            di, dj = np.abs(i - a) % size, np.abs(j - b) % size
            q = np.hypot(np.minimum(di, size - di), np.minimum(dj, size - dj)) * n / size
            near[1] = np.minimum(near[1], np.maximum(near[0], q))
            near[0] = np.minimum(near[0], q)
        return near[1] - near[0]
    lace = np.zeros((size, size), np.float32)
    for n, w, seed in ((7, 0.5, 1), (15, 0.32, 2), (31, 0.24, 3)):
        lace += w * np.clip(1 - cells(n, seed) * 2.6, 0, 1) ** 1.5
    lace = np.argsort(np.argsort(lace.ravel())).reshape(size, size) / size ** 2
    lo, hi = np.percentile(h, (0.5, 99.5))
    a = np.stack([dx * scale * 0.5 + 0.5, dy * scale * 0.5 + 0.5, lace, (h - lo) / (hi - lo)], -1)
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/tex/sea.webp', quality=92, method=6, exact=True)


def make_zellij(size=1024, many=6, over=2):
    """Small glazed tiles cut by hand: eight-pointed stars with crosses between them."""
    rnd, n = np.random.default_rng(11), size * over
    y, x = np.mgrid[0:n, 0:n] / n * many
    i, j = np.floor(y).astype(int), np.floor(x).astype(int)
    v, u = y - i - .5, x - j - .5
    # How far from the middle of a star, counted so that 0.5 is the tip of its points.
    star = np.minimum(np.maximum(np.abs(u), np.abs(v)) * 2 ** .5, np.abs(u) + np.abs(v))
    grout = np.minimum.reduce([np.abs(star - .485), np.abs(star - .3), np.abs(star - .15)]) < .013
    # The crosses are cut in four, so no piece is bigger than a thumb.
    out = star > .485
    grout |= out & (np.minimum(np.abs(np.abs(u) - .5), np.abs(np.abs(v) - .5)) < .008)
    glaze = np.array([[24, 62, 128], [18, 104, 122], [31, 84, 150], [20, 52, 104]], np.float32) / 255
    white, ochre, night = (np.array(c, np.float32) / 255 for c in ((226, 218, 198), (196, 138, 56), (20, 34, 66)))
    kind = (i + j) % 2 * 1 + (i % 3 == 1) * 2
    c = np.where((star < .15)[..., None], np.where((kind % 2 == 0)[..., None], ochre, white), np.where((star < .3)[..., None], np.where((kind % 2 == 0)[..., None], white, night), np.where((star < .485)[..., None], glaze[kind], white)))
    # Each piece was fired and set by itself: its own shade, its own tilt.
    way = (np.floor((np.arctan2(v, u) / (2 * np.pi) + .5) * 8).astype(int)) % 8
    ring = (star > .15).astype(int) + (star > .3) + out
    piece = np.where(ring == 0, 0, ring * 8 + way) + 40 * ((i % many) * many + j % many)
    own = rnd.random((40 * many * many, 3)).astype(np.float32)[piece]
    c = c * (.8 + .34 * own[..., :1]) + (own[..., 1:2] - .5) * .03
    # A few pieces lost their glaze.
    bare = own[..., 2] < .02
    c = np.where(bare[..., None], np.array([.55, .38, .27]), c)
    c = np.where(grout[..., None], np.array([.56, .5, .42]), c)
    tilt = (rnd.random((40 * many * many, 2)) - .5)[piece] * .16
    nor = np.dstack([tilt[..., 0], tilt[..., 1], np.ones((n, n))]) * [1, 1, 1]
    nor[grout] = [0, 0, 1]
    nor /= np.linalg.norm(nor, axis=2, keepdims=True)
    rough = np.where(grout, .92, np.where(bare, .85, .2 + .16 * own[..., 1]))
    shrink = lambda a: a.reshape(size, over, size, over, -1).mean((1, 3))
    diff = np.clip(shrink(c.astype(np.float32)), 0, 1)
    arm = np.dstack([shrink(np.where(grout, .6, 1.))[..., 0], shrink(rough)[..., 0], np.zeros((size, size))])
    whole = lambda a: (np.clip(a, 0, 1) * 255).astype(np.uint8)
    for part, a in (('diff', diff), ('arm', arm)):
        Image.fromarray(whole(a)).save(f'{OUT}/tex/zellij_{part}.webp', quality=86, method=6)
    slopes(f'{OUT}/tex/zellij_nor.avif', whole(shrink(nor) * .5 + .5))
    print('zellij albedo', [round(float(v), 3) for v in np.where(diff <= 0.04045, diff / 12.92, ((diff + 0.055) / 1.055) ** 2.4).mean((0, 1))], flush=True)


def main():
    want = sys.argv[1:]
    if not want or 'clouds' in want:
        make_clouds()
    if not want or 'sea' in want:
        sea()
    if not want or 'zellij' in want:
        make_zellij()
    for name, e in MATERIALS.items():
        if not want or name in want:
            make(name, e)


if __name__ == '__main__':
    main()

"""Grows the ivy on the walls of the yards: stems, a dense dark layer of leaves behind, single ones in front. The leaves are photographs (CREDITS.md, "Ivy").

uv run --with numpy,pillow python3 tools/props/ivy.py <picture with the four leaves> <out folder>
Writes <out>/ivy.glb, which tools/props/common.json turns into a prop. It grows on a wall at z 0 toward +z, its roots at y 0.
"""
import io
import math
import os
import sys

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import *  # noqa: E402,F403

LEAVES, OUT = sys.argv[1:3]
rnd = Rnd(11)
SIDE = 1024


def leaves():
    """The two whole leaves of the four, upright: stem above, tip below."""
    im = Image.open(LEAVES).convert('RGBA')
    h = im.size[0] // 2
    out = []
    for box in ((h, 0, 2 * h, h), (0, h, h, 2 * h)):
        a = im.crop(box)
        # Wax and age: darker and less green than a leaf held up to the sky.
        a = ImageEnhance.Color(ImageEnhance.Brightness(a).enhance(0.72)).enhance(0.78)
        a = a.crop(a.getchannel('A').point(lambda v: 255 * (v > 128)).getbbox()).rotate(90, expand=True)
        out.append(a)
    return out


KINDS = leaves()


def cluster(side, many, wide):
    """Leaves like tiles on a roof, those below the darkest. `wide` is how much of the square they fill."""
    S = side * 2
    pic = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    spots = []
    while len(spots) < many:
        x, y = rnd.uniform(-1, 1, 2)
        if x * x / wide ** 2 + y * y < rnd.near(0.8, 0.2):
            spots.append((x, y, rnd.random()))
    for i, (x, y, k) in enumerate(sorted(spots, key=lambda s: s[2] - s[1] * 0.25)):
        t = i / many
        a = KINDS[int(rnd.integers(2))]
        r = S * 0.15 * rnd.near(1, 0.25)
        a = a.resize((int(r), int(r * a.size[1] / a.size[0])), Image.LANCZOS).rotate(rnd.near(0, 48), expand=True, resample=Image.BICUBIC)
        rgb = np.array(a, float)
        rgb[..., :3] *= (0.34 + 0.66 * t ** 1.3) * rnd.near(1, 0.12) * np.array((rnd.near(1, 0.12), 1, rnd.near(0.92, 0.1)))
        a = Image.fromarray(np.clip(rgb, 0, 255).astype('uint8'))
        at = (int(S / 2 + x * S * 0.4 - a.size[0] / 2), int(S / 2 + y * S * 0.4 - a.size[1] / 2))
        # Each throws a soft shadow on those it covers, and only on those.
        dark = Image.new('L', (S, S))
        dark.paste(a.getchannel('A'), (at[0] + S // 160, at[1] + S // 90))
        dark = np.array(dark.filter(ImageFilter.GaussianBlur(S / 130)), float) / 255
        p = np.array(pic, float)
        p[..., :3] *= (1 - 0.55 * dark)[..., None]
        pic = Image.fromarray(p.astype('uint8'))
        pic.alpha_composite(a, (max(0, at[0]), max(0, at[1])))
    return pic.resize((side, side), Image.LANCZOS)


def atlas():
    """Three clusters, and in the last quarter two leaves and the bark."""
    h = SIDE // 2
    im = Image.new('RGBA', (SIDE, SIDE), (0, 0, 0, 0))
    for (x, y), many, wide in (((0, 0), 74, 1), ((0, h), 60, 0.8), ((h, 0), 30, 0.9)):
        im.paste(cluster(h, many, wide), (x, y))
    for i, a in enumerate(KINDS):
        q = h // 2 - 12
        a = a.resize((q, q), Image.LANCZOS)
        im.paste(a, (h + 6 + i * h // 2, h + 6))
    grain = np.repeat(rnd.uniform(0.7, 1.15, (h // 2, 1)), h, 1) * rnd.uniform(0.85, 1.1, (h // 2, h))
    im.paste(Image.fromarray((np.dstack([grain * 74, grain * 58, grain * 40, np.full_like(grain, 255)])).clip(0, 255).astype('uint8')), (h, h + h // 2))
    # Colour runs on under the holes, so no dark rim shows.
    a = np.array(im, float)
    wash = np.array(Image.fromarray((a * (a[..., 3:] > 128)).astype('uint8')).filter(ImageFilter.GaussianBlur(12)), float)
    fill = np.where(wash[..., 3:] > 2, np.minimum(255, wash[..., :3] / np.maximum(wash[..., 3:], 1) * 255), np.array((34, 46, 26)))
    a[..., :3] = np.where(a[..., 3:] > 128, a[..., :3], fill)
    return Image.fromarray(a.astype('uint8'))


CLUSTERS = ((0.004, 0.496, 0.504, 0.996), (0.004, 0.496, 0.004, 0.496), (0.504, 0.996, 0.504, 0.996))
SINGLE = ((0.506, 0.738, 0.262, 0.494), (0.756, 0.988, 0.262, 0.494))


def card(P, at, wide, high, turn, lean, uv, tone):
    """A leaf or a cluster that hangs from its upper edge: `turn` in its own plane, `lean` away from the wall below and to a side."""
    c, s = math.cos(turn), math.sin(turn)
    out = unit(vec(lean[0], 0.25 + lean[1], 1))
    right = unit(vec(c, s, -c * out[0] - s * out[1]))
    down = unit(np.cross(right, out))
    down = down if down[1] < 0 else -down
    q = [at - right * wide / 2, at + right * wide / 2, at + right * wide / 2 + down * high, at - right * wide / 2 + down * high]
    u0, u1, v0, v1 = uv
    if rnd.random() < 0.5:
        u0, u1 = u1, u0
    # What faces the sky is lit from there, however flat it lies on the wall.
    n = unit(out + vec(0, 0.35, 0))
    P.add('ivy', q, [n] * 4, [(u0, v1), (u1, v1), (u1, v0), (u0, v0)], (tone,) * 3, [(0, 3, 1), (1, 3, 2)] if np.cross(q[3] - q[0], q[1] - q[0])[2] > 0 else [(0, 1, 3), (1, 2, 3)])


def ivy():
    P = Piece('ivy')
    b = io.BytesIO()
    atlas().save(b, 'PNG')
    P.skins = dict(ivy=dict(picture=b.getvalue(), rough=1.0, holes=True))
    # Stems climb from a few roots and fork; leaves sit where they went.
    ways = []

    def climb(x, y, way, long, thick):
        line = [(x, y)]
        for i in range(int(long / 0.14)):
            way += rnd.near(0, 0.34) - 0.12 * way
            x, y = x + math.sin(way) * 0.14, y + math.cos(way) * 0.14
            line.append((x, y))
            if thick > 0.008 and i > 1 and rnd.random() < 0.3:
                climb(x, y, way + rnd.choice((-1, 1)) * rnd.uniform(0.5, 1.1), (long - i * 0.14) * rnd.uniform(0.4, 0.75), thick * 0.62)
        ways.append((line, thick))
    for x, way in ((-0.46, -0.3), (-0.1, 0.05), (0.22, 0.12), (0.5, 0.42)):
        climb(x, 0, way, rnd.uniform(1.8, 2.4), 0.016)
    for line, thick in ways:
        n = len(line)
        pos, idx = [], []
        for i, (x, y) in enumerate(line):
            a, c = line[max(0, i - 1)], line[min(n - 1, i + 1)]
            d = unit(vec(c[1] - a[1], a[0] - c[0], 0)) * thick * (1 - 0.6 * i / n)
            pos += [vec(x, y, 0.012) - d, vec(x, y, 0.012 + thick), vec(x, y, 0.012) + d]
            if i:
                k = 3 * i
                idx += [(k - 3, k - 2, k + 1), (k - 3, k + 1, k), (k - 2, k - 1, k + 2), (k - 2, k + 2, k + 1)]
        P.add('ivy', pos, [unit(vec(-0.8, 0, 0.6)), vec(0, 0, 1), unit(vec(0.8, 0, 0.6))] * n, [(0.52 + 0.46 * (i / n), v) for i in range(n) for v in (0.05, 0.12, 0.2)], (1, 1, 1), idx)
    # Thickest around the middle of the climb, thin at the feet and at the tips.
    spots = np.array([(x, y) for line, thick in ways for x, y in line if y > 0.35])
    pick = lambda: spots[int(rnd.integers(len(spots)))] + rnd.normal(0, 0.05, 2)
    for i in range(64):
        x, y = pick()
        size = rnd.uniform(0.42, 0.6)
        card(P, vec(x, y + size / 2, 0.02 + 0.07 * i / 64), size, size, rnd.near(0, 0.6), (rnd.near(0, 0.12), rnd.near(0, 0.1)), CLUSTERS[int(rnd.integers(2)) if y > 0.8 else 2], rnd.uniform(0.62, 0.9))
    for i in range(190):
        x, y = pick() + rnd.normal(0, 0.1, 2)
        size = rnd.uniform(0.075, 0.125)
        card(P, vec(x, max(0.12, y), 0.09 + 0.07 * rnd.random()), size, size, rnd.near(0, 0.7), (rnd.near(0, 0.5), rnd.uniform(-0.1, 0.5)), SINGLE[int(rnd.integers(2))], rnd.uniform(0.75, 1))
    return P


if __name__ == '__main__':
    P = ivy()
    lo, hi = P.bounds()
    P.write(f'{OUT}/ivy.glb', np.zeros(3))
    print('ivy', P.tris, 'triangles', np.round(lo, 2).tolist(), np.round(hi, 2).tolist())

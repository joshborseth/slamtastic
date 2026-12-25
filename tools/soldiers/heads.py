"""Step 3. The fourteen people: heads without caps, teeth and tongues, more of each picture given to the face, and lids that can close.

uv run --with numpy,scipy,pillow python3 -I tools/soldiers/heads.py <assets folder> <scratch folder>
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.ndimage import binary_dilation, map_coordinates
from common import *

# In the order of FACES in shared/look.ts. `off` are caps and goggles, `up` is hair that has to go under a helmet.
PEOPLE = [('Military_Male_01', {1, 5, 7, 11, 12, 13, 15, 16, 17, 18, 19}, ()), ('Male_Adult_08', (), ()), ('Military_Male_04', (), ()), ('Military_Male_02', {1, 6, 8, 9, 13, 16, 17}, ()), ('Military_Male_05', {1, 6, 8, 9, 13, 16, 17}, ()),
          ('Male_Adult_12', (), ()), ('Medical_Female_03', (), {4, 5}), ('Business_Female_01', (), {6, 9, 11, 12, 13, 14, 15, 16, 17}), ('Male_Adult_05', (), ()), ('Male_Adult_04', (), ()), ('Male_Adult_16', (), ()), ('Fire_Male_05', (), ()),
          ('Sports_Female_02', (), ()), ('Female_Adult_04', (), {4})]
UP = 64


def warp(lo, hi, k):
    """A way along one side of the picture that spends `k` times as much of it between two places."""
    x = np.linspace(0, 1, 513)
    d = 1 + (k - 1) * np.clip(np.minimum(x - lo + .06, hi + .06 - x) / .06, 0, 1)
    y = np.r_[0, np.cumsum((d[1:] + d[:-1]) / 2)]
    return x, y / y[-1]


ACROSS, DOWN = warp(.27, .73, 1.7), warp(.1, .5, 1.6)


def placed(q):
    def go(uv):
        uv = np.stack([np.interp(uv[:, 0], *ACROSS), np.interp(uv[:, 1], *DOWN)], -1)
        return (uv + [q % 2, q // 2]) / 2
    return go


def resampled(a, n=1024):
    """The picture as the warp wants it, taken a little finer first so nothing shimmers."""
    h, w = a.shape[:2]
    u = np.interp((np.arange(n * 2) + .5) / (n * 2), ACROSS[1], ACROSS[0]) * w - .5
    v = np.interp((np.arange(n * 2) + .5) / (n * 2), DOWN[1], DOWN[0]) * h - .5
    grid = np.meshgrid(v, u, indexing='ij')
    out = np.stack([map_coordinates(a[..., c], grid, order=1, mode='nearest') for c in range(a.shape[-1])], -1)
    return out.reshape(n, 2, n, 2, -1).mean((1, 3))


if __name__ == '__main__':
    for i, (who, off, up) in enumerate(PEOPLE):
        d = person(who)
        tv, tl, isle = tangle(d, 'head')
        eye = d['rest'][B['eyeR']]
        on = ~np.isin(isle, list(off))
        for j in range(isle.max() + 1):
            c = d['co'][tv[isle == j]].reshape(-1, 3) - [0, *eye[1:]]
            if np.abs(c[:, 0]).max() < .046 and c[:, 1].min() > -.1 and c[:, 1].max() < -.04 and c[:, 2].min() > -.045 and c[:, 2].max() < .04:
                on[isle == j] = False
        eyes = d['W'][tv].sum(1)[:, [B['eyeR'], B['eyeL']]].max(1) > 2.5
        kind = np.where(eyes, EYE, SKIN) | np.where(np.isin(isle, list(up)), UP, 0)
        # Closing the eyes: whatever comes down with the lid hangs on its bone. One move does for both lids of every face.
        for s in 'RL':
            hit = d['blink'] * (np.sign(d['co'][:, :1]) == (1 if s == 'R' else -1))
            w = np.clip(-hit[:, 1] / .0115, 0, 1).astype(np.float32)[:, None]
            d['W'] = d['W'] * (1 - w)
            d['W'][:, B[f'lid{s}']] += w[:, 0]
        layer, q = 4 + i // 4, i % 4
        p = part(d, tv[on], tl[on], isle[on], placed(q), layer, kind[on])
        p['band'] = np.zeros(len(p['co']))
        one = lambda k: picture(glob.glob(f'{ASSETS}/rocketbox/src/Avatars/*/{who}/Textures/*_head_{k}*.tga')[0])
        col, nor, spec = one('color'), one('normal'), one('specular')
        cheek = lambda x, y: lin(col[int((y - .015) * 2048):int((y + .015) * 2048), int((x - .015) * 2048):int((x + .015) * 2048)]).mean((0, 1))
        skin = (cheek(.43, .36) + cheek(.57, .36) + cheek(.5, .2)) / 3
        save(f'face{i}', p, skin=skin)
        # Nothing of the caps, names and goggles left out above goes out with the picture.
        used = binary_dilation(drawn((2048, 2048), (d['uv'][tl[on]] * [1, -1] + [0, 1]) * 2048) > 0, iterations=14)[..., None]
        col, nor, spec = np.where(used, col, .1), np.where(used, nor, [.5, .5, 1]), np.where(used, spec, 0)
        shine = resampled(spec).mean(-1)
        write(f'f{i}', resampled(col), resampled(nor), np.clip(.7 - shine * .55, .3, .9), np.zeros((1024, 1024, 3)))

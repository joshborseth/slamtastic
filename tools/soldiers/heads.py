"""Step 3. The fourteen people: heads without caps, teeth and tongues, more of each picture given to the face, and lids that can close.

uv run --with numpy,scipy,pillow python3 -I tools/soldiers/heads.py <assets folder> <scratch folder> [which]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.ndimage import binary_dilation, map_coordinates
from common import *
from kits import around, ring
from shape import finer, longer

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


# More than half of a tile goes to what one looks at: from ear to ear, and from the brow to the chin.
ACROSS, FRONT = warp(.27, .73, 2.3), (.1, .5, 2.0)
# Where there is no hair of their own further down, the empty lower part of the picture is left out, and the eyes move into the corner that gets free: from where, to where.
LOW, EYES_FROM, EYES_TO = .745, (.2, .86, .34, 1), (.004, .862, .140, .998)


class Place:
    def __init__(s, whole):
        x, y = warp(*FRONT)
        s.whole = whole
        s.down = (x, y) if whole else (np.r_[x[x < LOW], LOW, 1], np.r_[y[x < LOW] / np.interp(LOW, x, y), 1, 1.0001])

    def __call__(s, uv, eye):
        out = np.stack([np.interp(uv[:, 0], *ACROSS), np.interp(uv[:, 1], *s.down)], -1)
        if not s.whole:
            a, b = np.array(EYES_FROM), np.array(EYES_TO)
            # A few necks reach down into that corner. They end beside it.
            low = ~eye & (out[:, 1] > b[1] - .006)
            out[low, 0] = np.maximum(out[low, 0], b[2] + .006)
            out[eye] = b[:2] + (uv[eye] - a[:2]) / (a[2:] - a[:2]) * (b[2:] - b[:2])
        return out

    def picture(s, a, n=1024):
        """The picture as the corners want it, taken twice as fine first so nothing shimmers."""
        h, w = a.shape[:2]
        t = (np.arange(n * 2) + .5) / (n * 2)

        def take(v, u):
            grid = np.meshgrid(v * h - .5, u * w - .5, indexing='ij')
            return np.stack([map_coordinates(a[..., c], grid, order=1, mode='nearest') for c in range(a.shape[-1])], -1)
        out = take(np.interp(t, s.down[1], s.down[0]), np.interp(t, ACROSS[1], ACROSS[0]))
        if not s.whole:
            (x0, y0, x1, y1), b = EYES_FROM, EYES_TO
            i0, j0, i1, j1 = (int(round(v * n * 2)) for v in (b[1], b[0], b[3], b[2]))
            out[i0:i1, j0:j1] = take(y0 + (t[i0:i1] - b[1]) / (b[3] - b[1]) * (y1 - y0), x0 + (t[j0:j1] - b[0]) / (b[2] - b[0]) * (x1 - x0))
        return out.reshape(n, 2, n, 2, -1).mean((1, 3))


def sharper(a, k=.35, s=1.1):
    """Gives back what making it smaller took."""
    from scipy.ndimage import gaussian_filter as G
    return np.clip(a + (a - np.stack([G(a[..., c], s) for c in range(a.shape[-1])], -1)) * k, 0, 1).astype(np.float32)


def hairy(col, uv, cheek):
    """How much of a spot is hair: darker than the skin, or nearly without its colour."""
    from scipy.ndimage import gaussian_filter as G
    small = np.stack([G(lin(col[..., c]), 5) for c in range(3)], -1)
    c = small[np.clip((uv[:, 1] * 2048).astype(int), 0, 2047), np.clip((uv[:, 0] * 2048).astype(int), 0, 2047)]
    l, skin = c @ np.float32([.3, .55, .15]), cheek @ np.float32([.3, .55, .15])
    red = (c[:, 0] - c[:, 2]) / np.maximum(c.sum(1), 1e-4) / max((cheek[0] - cheek[2]) / cheek.sum(), .05)
    return np.clip((.62 - l / skin) / .2, 0, 1) * np.clip((1.25 - red) / .2, .35, 1)


def neck(p, at=None):
    """How far a neck reaches round its own upright middle, by height and angle: the skin that goes down to the chest, no hair."""
    low = [j for j in np.unique(p['isle']) if ((p['co'][p['isle'] == j] < [9, 1.56, -.02]).all(1)).any()]
    T = p['co'][p['tri'][np.isin(p['isle'][p['tri'][:, 0]], low)]]
    rng = np.random.default_rng(3)
    size = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)
    q = (T[rng.choice(len(T), 200000, p=size / size.sum())] * rng.dirichlet((1, 1, 1), 200000)[..., None]).sum(1)
    return ring(q, NECK, PHI, NECKS, .13), low


NECK, PHI, NECKS = np.array([0, 0, -.012]), np.linspace(-np.pi, np.pi, 49), np.arange(1.50, 1.64, .01)


def collared(p, like):
    """Brings the foot of a neck to the width of the one this collar was made for, so that it neither leaves a gap nor comes through the shirt."""
    from scipy.ndimage import gaussian_filter as G
    own, low = neck(p)
    k = G(np.clip(like / own, .6, 1.6), (1, 1.5), mode=('nearest', 'wrap'))
    on = np.isin(p['isle'], low) & (p['co'][:, 1] < 1.63)
    d = p['co'][on] - NECK
    at = [np.clip((d[:, 1] - NECKS[0]) / .01, 0, len(NECKS) - 1), (np.arctan2(d[:, 0], -d[:, 2]) / (2 * np.pi) + .5) * 48]
    t = np.clip((d[:, 1] - 1.55) / .07, 0, 1)
    by = 1 + (map_coordinates(k, at, order=1, mode='nearest') - 1) * (1 - t * t * (3 - 2 * t))
    far = np.hypot(d[:, 0], d[:, 2])
    by = np.where(d[:, 1] < 1.53, np.minimum(by, .075 / np.maximum(far, 1e-6)), by)
    p['co'][on] = NECK + d * np.stack([by, np.ones(len(d)), by], -1)
    # What would lie on the shoulders is not needed.
    return keep(p, ~(np.isin(p['isle'][p['tri'][:, 0]], low) & (p['co'][p['tri']][..., 1].max(1) < 1.512)))


def bare(who):
    d = person(who)
    tv, tl, isle = tangle(d, 'head')
    return longer(part(d, tv, tl, isle, lambda uv: uv, 0), 1.512, 1.6, True)


# Who has how much hair: how long its ends are in millimetres, how many, and whether it curls. Nobody here: shaven, or too long to stand.
TUFTS = {0: (7, 500, 0), 1: (15, 800, 0), 3: (9, 500, 0), 4: (15, 800, 0), 8: (15, 800, 0), 9: (8, 600, 1), 10: (16, 800, 0), 11: (8, 400, 0)}


def tufts(p, col, cheek, long, many, curls, seed):
    """Ends of hair that stand out from the head, a narrow triangle each, in the colour and the light of the spot they grow from. They lie back and down, as hair does, and break the edge that made it look like paint."""
    rng = np.random.default_rng(seed)
    tri = p['tri'][(p['kind'][p['tri']] & EYE).max(1) == 0]
    T = p['co'][tri]
    area = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)
    i = rng.choice(len(tri), many * 14, p=area / area.sum())
    w = rng.dirichlet((1, 1, 1), len(i))[..., None]
    at, nor, raw, uv, cuv = ((p[k][tri[i]] * w).sum(1) for k in ('co', 'nor', 'raw', 'uv', 'cuv'))
    nor /= np.linalg.norm(nor, axis=1, keepdims=True)
    d = at - (REST[B['eyeR']] + REST[B['eyeL']]) / 2
    # The top of the head, and behind the ears a little further down. Neither brows, temples nor beard.
    top = d[:, 1] > np.interp(d[:, 2], [.03, .06, .11, .15], [.045, .045, .03, .0])
    k = np.flatnonzero(top & (hairy(col, raw, cheek) > .8))[:many]
    at, nor, uv, cuv, d = at[k], nor[k], uv[k], cuv[k], d[k]
    n = len(k)
    flow = np.stack([d[:, 0] * 4, np.full(n, -.3), np.full(n, .7)], -1) + rng.normal(size=(n, 3)) * (1.5 if curls else .25)
    flow -= (flow * nor).sum(1, keepdims=True) * nor
    flow /= np.linalg.norm(flow, axis=1, keepdims=True) + 1e-9
    size = long * .001 * rng.uniform(.6, 1.2, (n, 1)) * (.4 + .6 * np.clip((d[:, 1:2] - .01) / .07, 0, 1))
    side = np.cross(nor, flow) * (size * (.28 if curls else .15) + .0008)
    rise = size * (.55 if curls else .3) * rng.uniform(.5, 1.2, (n, 1))
    co = np.stack([at - side - nor * .001, at + side - nor * .001, at + flow * size + nor * rise], 1).reshape(-1, 3)
    st = np.repeat(uv, 3, 0) + np.tile([[-.002, .002], [.002, .002], [0, -.003]], (n, 1))
    c = len(co)
    tri = np.arange(c).reshape(-1, 3)
    T = co[tri]
    turn = (np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) * nor).sum(1) < 0
    tri[turn] = tri[turn][:, ::-1]
    return dict(co=co, nor=np.repeat(nor, 3, 0), uv=st, cuv=np.repeat(cuv, 3, 0), W=rigid(co, 'head'), tri=tri, layer=np.full(c, p['layer'][0]), kind=np.full(c, SKIN | UP), isle=np.full(c, 960), raw=np.zeros((c, 2)))


if __name__ == '__main__':
    # The shirts are this one's.
    like = neck(bare('Military_Male_06'))[0]
    for i, (who, off, up) in enumerate(PEOPLE):
        if sys.argv[3:] and str(i) not in sys.argv[3:]:
            continue
        d = person(who)
        tv, tl, isle = tangle(d, 'head')
        eye = d['rest'][B['eyeR']]
        on = ~np.isin(isle, list(off))
        for j in range(isle.max() + 1):
            c = d['co'][tv[isle == j]].reshape(-1, 3) - [0, *eye[1:]]
            if np.abs(c[:, 0]).max() < .046 and c[:, 1].min() > -.1 and c[:, 1].max() < -.04 and c[:, 2].min() > -.045 and c[:, 2].max() < .04:
                on[isle == j] = False
        if i == 7:
            # A striped hair clip, for the office.
            at = d['uv'][tl].reshape(-1, 3, 2).mean(1) * [1, -1] + [0, 1]
            for j in range(isle.max() + 1):
                x, y = at[isle == j].mean(0)
                on[isle == j] &= not (.13 < x < .21 and .65 < y < .83)
        eyes = d['W'][tv].sum(1)[:, [B['eyeR'], B['eyeL']]].max(1) > 2.5
        kind = np.where(eyes, EYE, SKIN) | np.where(np.isin(isle, list(up)), UP, 0)
        # Closing the eyes: whatever comes down with the lid hangs on its bone. One move does for both lids of every face.
        for s in 'RL':
            hit = d['blink'] * (np.sign(d['co'][:, :1]) == (1 if s == 'R' else -1))
            w = np.clip(-hit[:, 1] / .0115, 0, 1).astype(np.float32)[:, None]
            d['W'] = d['W'] * (1 - w)
            d['W'][:, B[f'lid{s}']] += w[:, 0]
        layer, q = 4 + i // 4, i % 4
        place = Place(i in (6, 7, 9, 12, 13))
        raw = lambda uv: uv
        p = part(d, tv[on], tl[on], isle[on], raw, layer, kind[on])
        if i in (6, 7, 12, 13):
            # Their shoulders are lower than these, and a neck drawn out between the two lay in folds. It comes along with the head instead.
            W = d['W'].copy()
            for b in ('neck', 'chest', 'ribs', 'clavR', 'clavL', 'armR', 'armL'):
                W[:, B['head']] += W[:, B[b]]
                W[:, B[b]] = 0
            p['co'] = part(d | dict(W=W), tv[on], tl[on], isle[on], raw, layer, kind[on])['co']
        p['raw'] = p['uv'].copy()
        p['uv'] = (place(p['raw'], (p['kind'] & EYE) > 0) + [q % 2, q // 2]) / 2
        # Some necks end above the collar: down into it with them.
        p = longer(p, 1.512, 1.6, True)
        p = collared(p, like)
        # Skull, ears and neck are rounder than the scan. The face keeps its own corners: it has enough of them.
        y = (p['co'] - (REST[B['eyeR']] + REST[B['eyeL']]) / 2)
        face = (y[:, 2] < .045) & (y[:, 1] < .03) & (y[:, 1] > -.13)
        p = finer(p, np.where((p['kind'] & EYE > 0) | face, 1, .028), .9, 2)
        one = lambda k: picture(glob.glob(f'{ASSETS}/rocketbox/src/Avatars/*/{who}/Textures/*_head_{k}*.tga')[0])
        col, nor, spec = one('color'), one('normal'), one('specular')
        cheek = lambda x, y: lin(col[int((y - .015) * 2048):int((y + .015) * 2048), int((x - .015) * 2048):int((x + .015) * 2048)]).mean((0, 1))
        skin = (cheek(.43, .36) + cheek(.57, .36) + cheek(.5, .2)) / 3
        if i == 9:
            # A great ball of hair looks like a cushion. This one is cut short.
            heart = (REST[B['eyeR']] + REST[B['eyeL']]) / 2 + [0, .02, .085]
            v = p['co'] - heart
            r = np.linalg.norm(v, axis=1)
            k = np.clip((hairy(col, p['raw'], skin) - .3) / .5, 0, 1) * ((v[:, 1] > -.02) | (v[:, 2] > .0))
            p['co'] = heart + v * (1 - k * np.clip(1 - (.108 + (r - .108) * .25) / np.maximum(r, 1e-6), 0, .5))[:, None]
        if i in TUFTS:
            p = join(p, tufts(p, col, skin, *TUFTS[i], i))
        del p['raw']
        p['band'] = np.zeros(len(p['co']))
        save(f'face{i}', p, skin=skin)
        if i == 6:
            # A green band and a gold pin in the hair.
            loud = (col[..., 1] > col[..., 0] + .05) & (col[..., 1] > .2)
            loud[:1390], loud[:, :1000] = False, False
            loud = binary_dilation(loud, iterations=10)
            loud[50:275, 1330:1420] = True
            col = np.stack([around(col[..., c], loud) for c in range(3)], -1)
        # Nothing of the caps, names and goggles left out above goes out with the picture.
        used = binary_dilation(drawn((2048, 2048), (d['uv'][tl[on]] * [1, -1] + [0, 1]) * 2048) > 0, iterations=14)[..., None]
        col, nor, spec = np.where(used, col, .1), np.where(used, nor, [.5, .5, 1]), np.where(used, spec, 0)
        shine = place.picture(spec).mean(-1)
        write(f'f{i}', sharper(place.picture(col)), sharper(place.picture(nor), .25), np.clip(.7 - shine * .55, .3, .9), np.zeros((1024, 1024, 3)))

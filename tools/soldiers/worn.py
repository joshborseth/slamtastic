"""What the soldiers wear over the uniform: the pieces of the free kit, how large they get, and where each one sits on the body. Used by armour.py (in Blender) and kits.py.

Pieces are measured the kit's way, in metres: x to the wearer's left, y backwards, z up from its own middle or foot. `settle` turns that into our directions and onto our body."""
import numpy as np

SIZE = .205
# What a surface is made of: dyed like the vest, webbing of the same dye but darker, padding, black plastic, coloured plastic, cloth like the uniform, steel, glass.
STUFF = ['cloth', 'web', 'pad', 'dark', 'plastic', 'print', 'steel', 'glass']
# Name of the piece: where its middle is in the kit's file, and its objects there with their stuff and how many triangles they may keep.
PIECES = {
    'carrier': ((-7.4575, 0, 0), [(238, 'cloth', 1000), (236, 'web', 1900), (228, 'web', 20), (230, 'web', 70), (232, 'pad', 160), (310, 'dark', 560)]),
    'light': ((-4.335, 0, 0), [(266, 'cloth', 360), (262, 'web', 700), (264, 'web', 380), (270, 'pad', 80)]),
    'belt': ((-9.835, 0, 3.72), [(192, 'cloth', 300), (190, 'web', 520), (194, 'pad', 80), (196, 'web', 60), (312, 'dark', 140)]),
    'mag': ((-9.137, .123, 4.93), [(202, 'cloth', 110), (198, 'web', 130), (200, 'dark', 40), (204, 'web', 30), (206, 'steel', 110)]),
    'mags': ((-10.135, .17, 4.97), [(216, 'cloth', 230), (220, 'web', 20)]),
    'radio': ((-3.146, .124, 6.86), [(142, 'cloth', 180), (144, 'web', 50), (140, 'dark', 260)]),
    'med': ((-4.455, .21, 6.94), [(78, 'cloth', 220), (82, 'dark', 60), (76, 'web', 40)]),
    'util': ((-2.08, .162, 6.92), [(130, 'cloth', 220), (134, 'web', 150), (138, 'dark', 50)]),
    'dump': ((-2.378, .303, 2.98), [(86, 'cloth', 300), (88, 'web', 130)]),
    'groin': ((-2.405, .112, 5.6), [(38, 'cloth', 260), (40, 'dark', 20), (42, 'web', 130)]),
    'side': ((-5.77, 0, 3.914), [(46, 'cloth', 160), (36, 'web', 150)]),
    'holster': ((-4.777, .187, .92), [(28, 'dark', 160), (30, 'dark', 300)]),
    'knee': ((-4.11, 0, 2.33), [(148, 'cloth', 260), (146, 'plastic', 130), (150, 'web', 300)]),
}
HELMETS = {
    'night': ((-7.497, .05, 7.0), [(18, 'print', 1000), (14, 'web', 320), (12, 'dark', 160), (4, 'web', 240), (6, 'pad', 24), (8, 'dark', 24), (90, 'dark', 560), (92, 'dark', 220), (94, 'web', 90), (96, 'dark', 70), (98, 'dark', 80), (100, 'dark', 60), (104, 'dark', 70), (106, 'dark', 30), (108, 'dark', 40), (110, 'dark', 80)]),
    'high': ((-9.395, .05, 6.96), [(284, 'plastic', 500), (286, 'print', 900), (288, 'plastic', 620), (282, 'dark', 130), (272, 'web', 240), (274, 'pad', 24), (276, 'dark', 24), (280, 'web', 320), (314, 'dark', 30), (316, 'dark', 40), (318, 'pad', 40), (320, 'dark', 60), (322, 'plastic', 280), (324, 'dark', 160), (326, 'dark', 24), (328, 'dark', 240)]),
}

# Pieces that go round the body: how far up they move, and how much of their own thickness is left. Of the two carriers only the plates are the kit's: straps and side panels are made in kits.py, on the body they go round.
ROUND = dict(carrier=(.352, .62), light=(.356, .8), belt=(.962, .85))
# Where the plates end to the side, above which height only the straps were, and how far off the shirt they lie.
PLATE, ABOVE, GAP = .168, 1.445, .004

# How far the clothes reach from the middle of the body, by height and by angle: 0 is ahead, and it goes round to the right. `measure` fills it in.
HEART = -.008
HIGHS, TURNS = np.arange(.84, 1.57, .01), np.linspace(-np.pi, np.pi, 73)
BODY = None


def blurred(a, s, axis, wrap=False):
    """A soft average along one side. Blender has no scipy."""
    n = int(3 * s + 1)
    k = np.exp(-np.arange(-n, n + 1) ** 2 / (2 * s * s))
    a = np.moveaxis(a, axis, -1)
    p = np.pad(a, [(0, 0)] * (a.ndim - 1) + [(n, n)], mode='wrap' if wrap else 'edge')
    out = sum(w * p[..., i:i + a.shape[-1]] for i, w in enumerate(k / k.sum()))
    return np.moveaxis(out, -1, axis)


def measure(co, tri):
    """Learns the trunk from the clothes on it."""
    global BODY
    rng = np.random.default_rng(2)
    T = co[tri]
    T = T[(np.abs(T[..., 0]).max(1) < .24) & (T[..., 1].max(1) > .83)]
    area = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)
    T = T[rng.choice(len(T), 600000, p=area / area.sum())]
    p = (T * rng.dirichlet((1, 1, 1), len(T))[..., None]).sum(1)
    n = len(TURNS) - 1
    i = np.round((p[:, 1] - HIGHS[0]) / .01).astype(int)
    j = np.round((np.arctan2(p[:, 0], -(p[:, 2] - HEART)) / (2 * np.pi) + .5) * n).astype(int) % n
    ok = (i >= 0) & (i < len(HIGHS))
    R = np.zeros((len(HIGHS), n))
    np.maximum.at(R, (i[ok], j[ok]), np.hypot(p[ok, 0], p[ok, 2] - HEART))
    # Through the holes of the sleeves one sees nothing: there it goes on as it is around them.
    for _ in range(40):
        empty = R == 0
        if not empty.any():
            break
        w = (~empty).astype(float)
        near = sum(np.roll(R, s, 1) for s in (-1, 1)) + np.r_[R[:1], R[:-1]] * .5 + np.r_[R[1:], R[-1:]] * .5
        many = sum(np.roll(w, s, 1) for s in (-1, 1)) + np.r_[w[:1], w[:-1]] * .5 + np.r_[w[1:], w[-1:]] * .5
        R = np.where(empty & (many > 0), near / np.maximum(many, 1e-9), R)
    # A plate spans what is hollow: what stands out counts, and then it is smooth.
    top = np.maximum.reduce([np.roll(R, s, 1) for s in (-1, 0, 1)])
    BODY = np.maximum(blurred(blurred(top, 2.2, 0), 2.0, 1, True), R * .985)
    BODY = blurred(blurred(BODY, 1.0, 0), 1.0, 1, True)
    BODY = np.c_[BODY, BODY[:, :1]]


def reach(y, a):
    """How far the clothes go there."""
    fi, fj = np.clip((y - HIGHS[0]) / .01, 0, len(HIGHS) - 1.001), (a / (2 * np.pi) + .5) % 1 * (len(TURNS) - 1)
    i, j = fi.astype(int), np.minimum(fj.astype(int), len(TURNS) - 2)
    u, v = fi - i, fj - j
    return (BODY[i, j] * (1 - u) + BODY[i + 1, j] * u) * (1 - v) + (BODY[i, j + 1] * (1 - u) + BODY[i + 1, j + 1] * u) * v


def lifted(name, co):
    """From the kit's directions to ours, and as high as it goes."""
    out = np.stack([-co[:, 0], co[:, 2], co[:, 1]], -1).astype(float)
    if name in ROUND:
        out[:, 1] += ROUND[name][0]
    return out


def plates(name, co):
    """Which triangles of a carrier are its plates, and not straps. Corners three by three."""
    T = lifted(name, co).reshape(-1, 3, 3)
    return (np.abs(T[..., 0]).max(1) < PLATE) & (T[..., 1].max(1) < ABOVE) & (np.abs(T[..., 2]).min(1) > .075)


def settle(name, co, nor=None):
    """From the kit's directions to ours, and for what goes round the body, onto it: every spot keeps its side and height, and lies as far off the clothes as it lay off the inside of its own piece."""
    co = np.asarray(co, float)
    at = lifted(name, co)
    n = None if nor is None else np.stack([-nor[:, 0], nor[:, 2], nor[:, 1]], -1)
    if name not in ROUND:
        return at if n is None else (at, n)
    thick = ROUND[name][1]
    if name == 'belt':
        a, r = np.arctan2(at[:, 0], -(at[:, 2] - .01)), np.hypot(at[:, 0], at[:, 2] - .01)
        cells = np.round((a / (2 * np.pi) + .5) * 36).astype(int) % 36
        own = np.array([np.quantile(r[cells == k], .04) if (cells == k).sum() > 2 else np.nan for k in range(36)])
        ok = np.flatnonzero(~np.isnan(own))
        own = np.interp(np.arange(36), np.r_[ok - 36, ok, ok + 36], np.tile(own[ok], 3))
        own = np.minimum(np.minimum(own, np.roll(own, 1)), np.roll(own, -1))
        own = np.r_[own, own[:1]]

        def go(q):
            a = np.arctan2(q[:, 0], -(q[:, 2] - .01))
            r = np.hypot(q[:, 0], q[:, 2] - .01)
            off = np.maximum(r - np.interp((a / (2 * np.pi) + .5) * 36, np.arange(37), own), 0) * thick
            # A belt is stiff: it lies on whatever is widest under it.
            R = np.max([reach(np.full(len(q), h), a) for h in (.935, .96, .985)], axis=0) + GAP + off
            return np.stack([np.sin(a) * R, q[:, 1], HEART - np.cos(a) * R], -1)
    else:
        # The inside of each plate by height. It hangs a little forward, as those do.
        ys = np.arange(at[:, 1].min(), ABOVE, .02)
        inside = []
        for s in (-1, 1):
            k = (at[:, 2] * s > .05) & (np.abs(at[:, 0]) < PLATE) & (at[:, 1] < ABOVE)
            rows = [at[k & (np.abs(at[:, 1] - y) < .035), 2] * s for y in ys]
            some = [i for i, r in enumerate(rows) if len(r) > 2]
            inside.append(blurred(np.interp(np.arange(len(ys)), some, [np.quantile(rows[i], .03) for i in some])[None], 2, 1)[0])

        def go(q):
            x, y, z = q.T
            ahead = z < 0
            off = np.where(ahead, -z - np.interp(y, ys, inside[0]), z - np.interp(y, ys, inside[1]))
            off = np.maximum(off, 0) * thick
            # Round the body as far as the plate is wide.
            turn = x / (reach(y, np.where(ahead, 0, np.pi)) + .02)
            a = np.where(ahead, turn, np.sign(x + 1e-9) * np.pi - turn)
            # Nearly flat: a plate bends less than what is under it.
            R = reach(y, a)
            R = np.maximum(R, (reach(y, np.where(ahead, 0, np.pi)) - .03) / np.maximum(np.cos(turn), .7)) + GAP + off
            return np.stack([np.sin(a) * R, y, HEART - np.cos(a) * R], -1)
    out = go(at)
    if n is None:
        return out
    h = 1e-4
    a, b, c = ((go(at + d) - go(at - d)) / (2 * h) for d in np.eye(3) * h)
    n = np.cross(b, c) * n[:, :1] + np.cross(c, a) * n[:, 1:2] + np.cross(a, b) * n[:, 2:]
    return out, n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)

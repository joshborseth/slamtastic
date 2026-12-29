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

# The front and the back of the shirt by height, near the middle.
HIGH = [.85, .95, 1.05, 1.2, 1.3, 1.4, 1.5, 1.55, 1.6]
FRONT = [-.176, -.174, -.166, -.152, -.140, -.119, -.094, -.07, -.05]
BACK = [.139, .140, .144, .146, .147, .143, .120, .106, .09]
# Pieces that go round the body: how far up they move, wider by, the inside of their front and back, and how much of their own thickness is left.
ROUND = dict(carrier=(.366, 1.0, -.116, .198, .62), light=(.366, 1.0, -.131, .142, .9), belt=(.955, 1.075, -.128, .137, .8))


# How far the shirt goes from the middle of the shoulder, by distance from the neck and by angle, from front to back over the top. `measure` fills it in.
MIDDLE = np.array([1.36, .012])
ACROSS, ROUNDS = np.linspace(.04, .2, 17), np.linspace(-1.75, 1.75, 29)
SHOULDER = None


def angles(co):
    y, z = co[:, 1] - MIDDLE[0], co[:, 2] - MIDDLE[1]
    return np.arctan2(z, y), np.hypot(y, z)


def measure(co, tri):
    """Learns the shoulders from the shirt."""
    global SHOULDER
    rng = np.random.default_rng(2)
    T = co[tri]
    T = T[(np.abs(T[..., 0]).min(1) < .22) & (T[..., 1].max(1) > 1.25)]
    area = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)
    T = T[rng.choice(len(T), 400000, p=area / area.sum())]
    u = rng.dirichlet((1, 1, 1), len(T))
    p = (T * u[..., None]).sum(1)
    a, r = angles(p)
    SHOULDER = np.zeros((len(ACROSS), len(ROUNDS)))
    i, j = np.round(np.interp(np.abs(p[:, 0]), ACROSS, np.arange(len(ACROSS)))).astype(int), np.round(np.interp(a, ROUNDS, np.arange(len(ROUNDS)))).astype(int)
    np.maximum.at(SHOULDER, (i, j), r)


def over(co):
    """Lays straps over the shoulders. Whatever is above the plates keeps its thickness and follows the shirt."""
    a, r = angles(co)
    x = np.abs(co[:, 0])
    # The inside of the straps by angle, measured on themselves.
    top = (co[:, 1] > MIDDLE[0] + .06) & (x > .06) & (x < .19)
    own = np.full(len(ROUNDS), np.nan)
    for j, t in enumerate(ROUNDS):
        k = top & (np.abs(a - t) < .12)
        if k.sum() > 3:
            own[j] = np.quantile(r[k], .06)
    if np.isnan(own).all():
        return co
    ok = ~np.isnan(own)
    own = np.interp(ROUNDS, ROUNDS[ok], own[ok])
    fi, fj = np.interp(x, ACROSS, np.arange(len(ACROSS))), np.interp(a, ROUNDS, np.arange(len(ROUNDS)))
    i, j = np.minimum(fi.astype(int), len(ACROSS) - 2), np.minimum(fj.astype(int), len(ROUNDS) - 2)
    u, v = fi - i, fj - j
    S = SHOULDER
    shirt = (S[i, j] * (1 - u) + S[i + 1, j] * u) * (1 - v) + (S[i, j + 1] * (1 - u) + S[i + 1, j + 1] * u) * v
    want = shirt + .005 + np.maximum(r - np.interp(a, ROUNDS, own), 0)
    # Below the collar bone the plates stay as they are, unless the shirt is in the way.
    k = np.clip((co[:, 1] - 1.41) / .05, 0, 1) * (x > .045)
    k = k * k * (3 - 2 * k)
    new = r + (want - r) * k
    out = co.copy()
    out[:, 1:] = MIDDLE + (co[:, 1:] - MIDDLE) * (new / np.maximum(r, 1e-6))[:, None]
    return out


def settle(name, co, nor=None):
    """From the kit's directions to ours, and for what goes round the body, onto it."""
    co = np.asarray(co, float)
    out = np.stack([-co[:, 0], co[:, 2], co[:, 1]], -1)
    n = None if nor is None else np.stack([-nor[:, 0], nor[:, 2], nor[:, 1]], -1)
    if name in ROUND:
        up, wide, a, b, thick = ROUND[name]
        out[:, 1] += up
        out[:, 0] *= wide
        f, g, z = np.interp(out[:, 1], HIGH, FRONT) - .004, np.interp(out[:, 1], HIGH, BACK) + .004, out[:, 2]
        out[:, 2] = np.where(z < a, f + (z - a) * thick, np.where(z > b, g + (z - b) * thick, f + (z - a) * (g - f) / (b - a)))
        if n is not None:
            n[:, 0] /= wide
            n[:, 2] /= np.where((z < a) | (z > b), thick, (g - f) / (b - a))
            n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
        if name != 'belt':
            out = over(out)
    return out if n is None else (out, n)

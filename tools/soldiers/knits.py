"""What is knitted: the balaclava and the beanie. Both are drawn here from the fourteen heads: a skin over the usual one, pulled tight like wool, with hems, folds, seams and ribs of our own.

masks.py and gear.py call this. The stitches and the unevenness of the wool come from a scan, Knitted Fleece by Poly Haven (CC0): <assets>/tex/knitted_fleece_diff.jpg and _disp.jpg.
"""
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import map_coordinates, maximum_filter, minimum_filter
from scipy.spatial import Delaunay, cKDTree

from gear import *

AXIS, R0, TURN = -.01, .10, 360
A = np.pi / 2 * R0
STEP = .002
MIDST = np.array([0, HEART[1], AXIS])
# The eyes are this far down from the crown, along the skin of a ball.
SIGHT = A + HEART[1] - EYES[1]
LOW = .39
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
N = 512


def ray(phi, s):
    """The head as a ball on a post: where one stands `s` metres down from the crown on the side `phi` (0 is the front), and which way is out."""
    e = np.where(s < A, np.pi / 2 - s / R0, 0)
    z = np.zeros_like(s)
    return np.stack([z, MIDST[1] - np.maximum(s - A, 0), z + AXIS], -1), np.stack([np.sin(phi) * np.cos(e), np.sin(e), -np.cos(phi) * np.cos(e)], -1)


_skin = {}


def skin(long, k):
    """How far out the usual head reaches there: one row for every two millimetres down, one column for every degree. Wool then spans its hollows."""
    if (long, k) in _skin:
        return _skin[long, k]
    rows, all_ = int(long / STEP) + 2, []
    for a in np.split(heads()[2], 14):
        d = a - MIDST
        flat = np.hypot(d[:, 0], d[:, 2])
        ball = d[:, 1] >= 0
        s = np.where(ball, np.arctan2(flat, d[:, 1]) * R0, A - d[:, 1])
        r = np.where(ball, np.linalg.norm(d, axis=1), flat)
        j, i = np.round(s / STEP).astype(int), np.round((np.arctan2(d[:, 0], -d[:, 2]) / (2 * np.pi) + .5) * TURN).astype(int) % TURN
        ok, g = j < rows, np.zeros((rows, TURN))
        np.maximum.at(g, (j[ok], i[ok]), r[ok])
        # Near the crown a step to the side is hardly a step.
        for q in range(rows):
            w = min(int(1.5 / max(np.sin(min(q * STEP, A) / R0), .02)), TURN // 2)
            g[q] = maximum_filter(g[q], w * 2 + 1, mode='wrap')
        all_.append(G(maximum_filter(g, 3, mode=('nearest', 'wrap')), 1.5, mode=('nearest', 'wrap')))
    g = np.quantile(np.stack(all_), k, axis=0)
    g[:4] = g[:4].mean(1, keepdims=True)
    tight = g.copy()
    for _ in range(60):
        tight = np.maximum(g, G(tight, (3, 4), mode=('nearest', 'wrap')))
    tight = G(tight, 1.2, mode=('nearest', 'wrap'))
    # Right on top it is as round as a little further down, or the crown would end in a point.
    c, w = int(.034 / STEP), smooth(.004, .034, np.arange(rows)[:, None] * STEP)
    lie = (np.arange(rows)[:, None] * STEP / R0)
    tight = tight * w + (1 - w) * (tight[c:c + 1] * (1 - w) + tight * w + (tight[c].mean() - tight[c:c + 1]) * (1 - w) + (np.cos(lie) - np.cos(.34)) * .010)
    _skin[long, k] = tight
    return tight


def collars(rows):
    """How much room the uniforms leave round the neck, in the same rows and columns."""
    g = np.full((rows, TURN), 9.)
    for i in (1, 3, 4, 5):
        p = np.load(f'{MADE}/kit{i}.npz')
        T = p['co'][p['tri']]
        near = (np.hypot(T[..., 0], T[..., 2] - AXIS).max(1) < .15) & (T[..., 1].min(1) > 1.45)
        d = points(p['co'], p['tri'][near], 200000) - MIDST
        j, k = np.round((A - d[:, 1]) / STEP).astype(int), np.round((np.arctan2(d[:, 0], -d[:, 2]) / (2 * np.pi) + .5) * TURN).astype(int) % TURN
        # The high collars of the last two stand off the chin: there only the throat counts. What bodies.py makes is not asked at all: its neck guard stands before the chin, and its knitted collars give way (`throat` in wardrobe.ts).
        ok = (j < rows) & ((i < 4) | (j > .322 / STEP))
        np.minimum.at(g, (j[ok], k[ok]), np.hypot(d[ok, 0], d[ok, 2]))
    return minimum_filter(g, 7, mode=('nearest', 'wrap'))


def at(g, phi, s):
    """Reads such a map anywhere."""
    p = np.pad(g, ((0, 0), (8, 8)), mode='wrap')
    return map_coordinates(p, [np.clip(s / STEP, 0, len(g) - 1), (phi / (2 * np.pi) + .5) % 1 * TURN + 8], order=1, mode='nearest')


def noise(seed, rows, down, round_):
    a = G(np.random.default_rng(seed).normal(size=(rows, TURN)), (down / STEP, round_), mode=('nearest', 'wrap'))
    return (a - a.mean()) / a.std()


def rings(ts, wide, gap, even=9.):
    """Corners in rings round the crown, always with one in front and one behind. From `even` on they stand below each other."""
    phi, t = [np.zeros(1)], [np.zeros(1)]
    for q in ts:
        n = max(8, 2 * int(round(np.pi * wide(min(q, even)) / gap)))
        phi.append(np.arange(n) / n * 2 * np.pi - np.pi)
        t.append(np.full(n, q))
    return np.concatenate(phi), np.concatenate(t)


def sewn(place, phi, t, hole=None):
    """Makes a net of the corners: seen from above the crown the whole thing lies flat. `place` says where a corner is."""
    flat = np.stack([np.sin(phi), -np.cos(phi)], -1) * t[:, None]
    tri = Delaunay(flat).simplices
    f = flat[tri]
    turn = (f[:, 1, 0] - f[:, 0, 0]) * (f[:, 2, 1] - f[:, 0, 1]) - (f[:, 1, 1] - f[:, 0, 1]) * (f[:, 2, 0] - f[:, 0, 0])
    tri[turn < 0] = tri[turn < 0][:, ::-1]
    tri, m = tri[np.abs(turn) > 1e-9], f.mean(1)[np.abs(turn) > 1e-9]
    if hole is not None:
        tri = tri[~hole(np.arctan2(m[:, 0], -m[:, 1]), np.hypot(m[:, 0], m[:, 1]))]
    co = place(phi, t)
    a, b = .02, .0008
    nor = np.cross(place(phi, t + b) - place(phi, np.maximum(t - b, 0)), place(phi + a, t) - place(phi - a, t))
    nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-12
    out = ray(phi, t)[1]
    # Outwards at the brow, and so everywhere else, round every fold.
    k = np.abs(t - .06) < .03
    nor *= np.sign((nor[k] * out[k]).sum())
    nor[t < .004] = [0, 1, 0]
    T = co[tri]
    if (np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) * nor[tri].sum(1)).sum() < 0:
        tri = tri[:, ::-1]
    side = np.sin(phi)[tri]
    print('   across the middle', int(((side.max(1) > .01) & (side.min(1) < -.01)).sum()))
    return co, nor, tri


def finish(name, co, nor, tri, phi, t, long, wale, put, layer):
    """The picture shows one half; the other is its mirror. Patterns run in stitches: `wale` metres to one."""
    n = len(co)
    uv = np.stack([.006 + np.abs((phi + np.pi) % (2 * np.pi) - np.pi) / np.pi * .988, .006 + t / long * .988], -1)
    # The shader draws stitches 3.2 mm wide.
    cuv = np.stack([np.abs(phi) * R0, t], -1) * .0032 / wale
    p = dict(co=co, nor=nor, uv=put(uv), cuv=cuv, W=headed(co), tri=tri, layer=np.full(n, layer), kind=np.full(n, KNIT), isle=np.zeros(n, int))
    done(name, p, neck=name in ('mask1', 'mask5'))


def sheet_grid(long):
    """The side and the way down for every dot of the picture."""
    k = (np.arange(N) + .5) / N
    phi, t = np.meshgrid((k - .006) / .988 * np.pi, (k - .006) / .988 * long)
    return np.abs(phi), t


_wool = None


def wool(x, y, wale):
    """The scan at a place in metres, one of its stitches `wale` wide: how high and how light."""
    global _wool
    if _wool is None:
        a = [picture(f'{ASSETS}/tex/knitted_fleece_{k}.jpg').mean(-1) for k in ('disp', 'diff')]
        _wool = [(lambda v: (v - v.mean()) / v.std())(q if i == 0 else lin(q)) for i, q in enumerate(a)]
    # 168 stitches go into its 2048 dots.
    k = 2048 / 168 / wale
    blur = max(k * np.pi * R0 / N * .4, .3)
    return [map_coordinates(G(q, blur, mode='wrap'), [(y * k) % 2048, (x * k) % 2048], order=1, mode='grid-wrap') for q in _wool]


def slopes(h, across, down):
    """The slopes of a relief in metres, one dot being so many metres across, row by row."""
    gy, gx = np.gradient(h, axis=0) / down, np.gradient(h, axis=1) / across
    n = np.stack([-gx, gy, np.ones_like(h)], -1)
    return (n / np.linalg.norm(n, axis=-1, keepdims=True)).astype(np.float32)


def hollows(h, scales=((2.5, 260), (6, 190), (16, 90))):
    """Dark in the grooves, a little lighter on what stands out."""
    s = sum((G(h, a * .4, mode='nearest') - G(h, a, mode='nearest')) * k for a, k in scales)
    return np.exp(np.clip(s * 1.6, -1.6, .3))


def dyed(shade, nor):
    one = np.ones((N, N), np.float32)
    shade = shade / np.median(shade)
    return srgb(np.clip(shade, 0, 2) * .5)[..., None].repeat(3, -1), nor * .5 + .5, one * .95, np.stack([one * 0, one * 0, one], -1)


def thread(along, pitch):
    """A row of stitches seen from above."""
    return np.clip(np.sin(along / pitch * 2 * np.pi) * 1.6 + .4, 0, 1)


def balaclava(t, dst):
    LONG = .384
    base, rows = skin(LOW, .72), int(LOW / STEP) + 2
    s, phi = np.arange(rows)[:, None] * STEP, (np.arange(TURN) / TURN * 2 - 1)[None] * np.pi
    jaw = .262 - .02 * smooth(.7, 1.8, np.abs(phi))
    # Wool bunches up at the throat, and a little beside the mouth.
    folds = noise(4, rows, .0055, 26) * .0013 * smooth(-.012, .022, s - jaw) + noise(9, rows, .011, 9) * .0005 * smooth(.17, .2, s)
    base = base + folds * (1 + .4 * np.cos(phi))
    # It is tucked into the collar, whichever that is.
    base = G(np.minimum(base, np.maximum(collars(rows) - .0045, .045)), (2.5, 2), mode=('nearest', 'wrap'))

    # The slot for the eyes: lower over the outer corners, higher over the bridge of the nose. Told in metres across and down.
    def rim(a):
        c, d = np.cos(a), np.sin(a)
        x = np.sign(c) * np.abs(c) ** (2 / 2.7) * .074
        tall = np.where(d < 0, .0185, .0235 - .0095 * np.exp(-(x / .017) ** 2))
        return np.stack([x, SIGHT + .001 + np.sign(d) * np.abs(d) ** (2 / 2.7) * tall + .05 * np.abs(x) ** 2 / .074], -1)
    line = rim(np.linspace(0, 2 * np.pi, 1440, endpoint=False) + np.pi / 2)
    tree = cKDTree(line)
    out = np.roll(line, -1, 0) - np.roll(line, 1, 0)
    out = np.stack([out[:, 1], -out[:, 0]], -1) / np.linalg.norm(out, axis=1, keepdims=True)
    out *= np.sign((out * (line - line.mean(0))).sum())

    def off(phi, t):
        """How far from the rim, and where along it. Inside the slot it is less than nothing."""
        q = np.stack([(np.asarray(phi) + np.pi) % (2 * np.pi) * R0 - np.pi * R0, t], -1)
        d, i = tree.query(q)
        return np.where(((q - line[i]) * out[i]).sum(-1) < 0, -d, d), i / len(line)
    lift = PchipInterpolator([-.01, -.0012, 0, .0012, .0035, .0065, .0085, .0105, .02, 1], [-.0015, -.0012, .0012, .0036, .0044, .004, .0026, .0028, .0026, .0026])

    def place(phi, t):
        o, d = ray(phi, t)
        return o + d * (at(base, phi, t) + lift(off(phi, t)[0]))[:, None]
    wide = lambda q: at(base, np.zeros(1) + 1.2, np.array([q]))[0] * np.sin(min(q, A) / R0)
    p, q = rings(np.r_[.006, np.arange(.018, LONG - .004, .0118), LONG], wide, .0125)
    far = off(p, q)[0] > .0155
    p, q = p[far], q[far]
    k = np.arange(56) * len(line) // 56
    hem = np.concatenate([line[k] + out[k] * d for d in (-.0012, .0002, .0022, .0065, .0088, .0112)])
    p, q = np.r_[p, hem[:, 0] / R0], np.r_[q, hem[:, 1]]
    co, nor, tri = sewn(place, p, q, lambda a, b: off(a, b)[0] < -.0012)
    finish('mask1', co, nor, tri, p, q, LONG, .0021, onto(0, dst), 10)

    phi, t_ = sheet_grid(LONG)
    x = phi * np.maximum(at(base, phi, t_), .06) * np.sin(np.minimum(t_, A) / R0)
    high, light = wool(phi * R0, t_, .0021)
    d, along = off(phi, t_)
    along = along * .23
    h = high * .00012
    # The neck is ribbed, so that it stays up. So is the band round the eyes.
    neck = smooth(.006, .014, t_ - .278 + .02 * smooth(.7, 1.8, phi))
    rib = np.cos(phi * R0 / .0042 * 2 * np.pi)
    h += neck * np.tanh(rib * 1.6) * .00012
    band = smooth(.0002, .0012, d) * (1 - smooth(.0118, .0128, d))
    h += band * np.tanh(np.cos(along / .0036 * 2 * np.pi) * 1.4) * .00016
    # Two rows of thread hold the hem.
    sewing = np.zeros_like(h)
    for w in (.0068, .0092):
        r = np.exp(-((d - w) / .0005) ** 2)
        h -= np.exp(-((d - w) / .001) ** 2) * .0004
        sewing += r * thread(along, .0026)

    def seam(e, along, on):
        """Two edges laid flat side by side with thread to and fro over them."""
        nonlocal h, sewing
        h += on * (np.exp(-(e / .0026) ** 4) * .00055 - np.exp(-(e / .0006) ** 2) * .0005)
        sewing += on * np.exp(-(e / .0021) ** 4) * thread(along + np.abs(e) * .5, .0019) * .8
    # From the outer corners of the eyes round the back, down the middle of the chin, and over the crown from ear to ear.
    corner = line[:, 0].max() / R0
    run = SIGHT + .004 + .012 * smooth(corner, 2.2, phi)
    seam(t_ - run, phi * R0, smooth(corner + .1, corner + .125, phi))
    seam(phi * R0, t_, smooth(.018, .02, t_ - SIGHT - .013) * (d > .0115))
    seam((phi - 1.62 - .1 * np.cos(t_ / .05)) * np.maximum(x / np.maximum(phi, .1), .004), t_, 1 - smooth(-.006, -.003, t_ - run))
    h += sewing * .00028
    m2 = noise(21, 230, .004, 14)[:, :181]
    m2 = map_coordinates(m2, [t_ / LONG * 229, phi / np.pi * 180], order=1)
    h2 = h + m2 * .00035 * smooth(-.012, .03, t_ - .25)
    shade = hollows(h2) * (1 + light * .10) * (1 + .22 * sewing) * (1 - .06 * neck) * (1 + .05 * np.clip(m2, -2, 2))
    shade *= .55 + .45 * smooth(-.0012, .0016, d)
    t.lay(dyed(shade.astype(np.float32), slopes(h2, np.maximum(x / np.maximum(phi, 1e-3), .02) * np.pi / N, LONG / N)), dst)


def beanie(t, dst):
    BODY, CUFF, WALE = .125, .071, .0032
    LONG = BODY + CUFF
    brim = lambda phi: .131 + .064 * ((1 - np.cos(phi)) / 2) ** .8
    rows = int(.26 / STEP) + 2
    s, phi = np.arange(rows)[:, None] * STEP, (np.arange(TURN) / TURN * 2 - 1)[None] * np.pi
    back = lambda c, w: np.exp(-(((phi - c + np.pi) % (2 * np.pi) - np.pi) / w) ** 2)
    base = skin(.26, .6)
    # Room for the balaclava, which some wear under it.
    under = skin(LOW, .72)[:rows] + .006
    top = brim(phi) - .055
    # It is longer than the head is high: a loose crown that sinks to the back, with folds round it just over the cuff.
    loose = .009 * np.exp(-(s / .08) ** 2) - .006 * np.exp(-(s / .022) ** 2) + .019 * back(np.pi - .25, 1.15) * np.exp(-((s - .075) / .04) ** 2)
    slack = smooth(.02, .05, s) * (1 - smooth(-.012, .004, s - top))
    roll = noise(31, rows, .0062, 30) * .0024 * (.35 + .9 * back(np.pi, 1.3)) * slack + noise(8, rows, .014, 16) * .0016
    # The cuff takes it in again.
    base = base + (loose + roll) * (1 - smooth(-.02, .004, s - top))
    down = PchipInterpolator([0, .003, .006, .009, .014, .030, .050, .062, .066, .069, .071], [.0045, .001, -.0015, -.0008, .0035, .020, .040, .0515, .0545, .055, .053])
    out = PchipInterpolator([-1, -.02, 0, .003, .006, .009, .014, .030, .050, .062, .066, .069, .071], [.004, .004, .0026, .0042, .0072, .0094, .0104, .0104, .0096, .0088, .0072, .0042, .0008])
    wave = noise(17, rows, .02, 24) * .0011

    def place(phi, t):
        st = brim(phi) - .055
        s = np.where(t < BODY, t / BODY * (st + .0045), st + down(np.clip(t - BODY, 0, CUFF)))
        o, d = ray(phi, s)
        # Where the balaclava pushes the crown out, the cuff over it goes along.
        push = np.maximum(at(under, phi, st + .002) - at(base, phi, st + .002) - .0026, 0) * smooth(BODY - .004, BODY, t) * (1 - smooth(LONG - .03, LONG - .006, t))
        r = at(base, phi, s) + out(t - BODY) + push + at(wave, phi, s) * smooth(BODY, BODY + .01, t) * (1 - smooth(LONG - .012, LONG, t))
        return o + d * np.where(t < LONG - .001, np.maximum(r, at(under, phi, s)), r)[:, None]
    wide = lambda q: .108 * np.sin(min(q * 1.25, A) / R0)
    p, q = rings(np.r_[.005, np.arange(.014, BODY - .004, .0092), BODY + np.array([0, .0035, .0065, .0095, .0145, .027, .040, .053, .062, .066, .069, .071])], wide, .0115, BODY)
    co, nor, tri = sewn(place, p, q)
    finish('head6', co, nor, tri, p, q, LONG, WALE, onto(1, dst), 10)

    phi, t_ = sheet_grid(LONG)
    around = .102 * np.sin(np.minimum(np.where(t_ < BODY, t_ * .8, A), A) / R0)
    x = phi * R0
    # Two up, two down, drawn together at the crown.
    rib = np.tanh(np.cos(x / (WALE * 4) * 2 * np.pi) * 1.7)
    high, light = wool(x, t_, WALE)
    cuff = smooth(BODY + .004, BODY + .009, t_)
    h = high * .00012 + rib * (.0005 + .0002 * cuff)
    h *= smooth(.004, .05, t_)
    m2 = map_coordinates(noise(23, 230, .0045, 12)[:, :181], [t_ / LONG * 229, phi / np.pi * 180], order=1)
    h += m2 * .0004 * (1 - cuff) * smooth(.03, .06, t_)
    shade = hollows(h, ((2.5, 330), (6, 330), (16, 140))) * (1 + light * .13) * (1 + .05 * np.clip(m2, -2, 2))
    # Dark where the crown goes in behind the cuff, and inside its lower edge.
    lip = t_ - BODY
    shade *= 1 - .62 * np.exp(-((lip - .001) / .0045) ** 2) - .22 * np.exp(-(np.minimum(lip + .002, 0) / .016) ** 2) * (lip < -.002)
    shade *= 1 - .6 * smooth(CUFF - .006, CUFF, lip)
    # Rubbed paler where it folds over.
    shade *= 1 + .16 * np.exp(-((lip - .0085) / .003) ** 2)
    t.lay(dyed(shade.astype(np.float32), slopes(h, np.maximum(around, .015) * np.pi / N, LONG / N)), dst)

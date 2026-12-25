"""Makes the skies from Poly Haven's CC0 pictures: public/sky/<name>.webp is the upper half to look at, <name>.hdr the whole one the light is baked from.
Both come from the same colours, so what one sees and what shines agree. Put the 8k .hdr files in ~/.cache/slamtastic-assets/sky (the names below + _puresky), then
uv run --with opencv-python-headless --with numpy --with pillow python3 tools/skies.py [name ...]"""
import os, sys
import cv2, numpy as np
from PIL import Image

SRC = os.path.expanduser('~/.cache/slamtastic-assets/sky'); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'sky')
W, H = 6144, 1536
LUM = np.array([.2126, .7152, .0722], 'f4')
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
rgb = lambda *c: np.array(c, 'f4')
mix = lambda a, b, k: a + (b - a) * k[..., None]

def load(name, sun=None):
    """The upper half, turned so that the sun stands in the middle, with how high each spot is and how near the sun's side it lies (1 toward, -1 away)."""
    a = cv2.imread(f'{SRC}/{name}_puresky.hdr', cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype('f4')
    if sun is None:
        s = cv2.GaussianBlur(cv2.resize(a, (1024, 512), interpolation=cv2.INTER_AREA)[:256] @ LUM, (9, 9), 2); sun = np.unravel_index(np.argmax(s), s.shape)[1] / 1024
    a = np.roll(a, int(round((0.5 - sun) * a.shape[1])), 1)[:a.shape[0] // 2]
    a = cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA)
    up = ((1 - (np.arange(H, dtype='f4') + .5) / H) * np.pi / 2)[:, None] * np.ones((1, W), 'f4')
    side = np.cos(((np.arange(W, dtype='f4') + .5) / W - .5) * 2 * np.pi)[None, :] * np.ones((H, 1), 'f4')
    return a, up, side

def even(a, up, k=1.0):
    """Divides out how bright each height is on average, so only the shapes stay."""
    l = a @ LUM; m = cv2.GaussianBlur(np.median(l, 1)[:, None], (1, 301), 60); return l / np.maximum(m, 1e-3) ** k

def crisp(l, k=.6, size=45):
    """Light and shade inside the clouds, stronger than the camera saw it."""
    return l * np.clip(l / np.maximum(cv2.GaussianBlur(l, (0, 0), size), 1e-3), .3, 2.5) ** k

def cloud(a, lo, hi):
    """0 where the sky is clear blue, 1 in clouds, from how red a spot is against its blue."""
    return step(lo, hi, a[..., 0] / np.maximum(a[..., 2], 1e-4))

def sat(a, k):
    l = (a @ LUM)[..., None]; return np.maximum(l + (a - l) * k, 0)

def soft(a, top):
    """Bends the brightest parts down so they stay below `top` and keep their colour."""
    m = a.max(-1, keepdims=True); return a * np.where(m > top * .5, (top * .5 + top * .5 * (1 - np.exp(-(m - top * .5) / (top * .5)))) / np.maximum(m, 1e-4), 1)

def gold():
    a, up, side = load('evening_road_01'); c = cloud(a, .35, .8); l = crisp(np.minimum(a @ LUM, 5)); near = step(-.6, 1, side); low = np.exp(-up * 1.5)
    clear = mix(mix(rgb(1.05, .74, .46), rgb(.3, .62, .84), step(.0, .32, up)), rgb(.03, .16, .46), step(.16, 1.1, up)) * (.85 + .3 * near * low)[..., None]
    warm = mix(rgb(1.12, .86, .64), rgb(1.5, .86, .38), near * low); shade = mix(rgb(.3, .36, .5), rgb(.5, .36, .34), near * low)
    lit = shade + (warm - shade) * step(.35, 2.6, l)[..., None] * (.8 + .7 * step(1.5, 4.5, l))[..., None]
    out = mix(mix(clear, sat(a * .55, 1.35), np.full_like(up, .3)), lit, c * .95)
    return soft(out + rgb(1.3, .62, .22) * (np.exp(-up * 6) * np.clip(side, 0, 1) ** 4 * .7)[..., None], 3.0), .42

def dusk():
    a, up, side = load('citrus_orchard_road', .565); c = cloud(a, .45, .92); near = step(-.75, .95, side); low = np.exp(-up * 1.9)
    # Light and shade of the clouds in stops, against the sky around them: the glare near the sun hides nothing that way.
    l = np.log2(np.clip(a @ LUM, .05, 8)); s = l - cv2.GaussianBlur(l, (0, 0), 420 * W / 6144); s += .8 * (l - cv2.GaussianBlur(l, (0, 0), 60 * W / 6144))
    clear = mix(mix(rgb(1.3, .56, .26), rgb(.5, .48, .6), step(.0, .4, up)), rgb(.04, .14, .42), step(.12, .95, up)); clear = mix(clear, rgb(1.6, .74, .32), near ** 3 * np.exp(-up * 3.4) * .8)
    shade = mix(rgb(.08, .13, .25), rgb(.27, .15, .19), near * low); body = mix(rgb(.5, .33, .4), rgb(1.0, .43, .2), near * (.3 + .7 * low)); lit = mix(rgb(1.15, .74, .56), rgb(2.2, 1.15, .42), near * (.35 + .65 * low))
    out = mix(clear * (1 + .15 * np.clip(s, -1, 1))[..., None], mix(mix(shade, body, step(-1.0, .3, s)), lit, step(.15, 1.25, s)), c)
    out += rgb(1.3, .45, .13) * (np.exp(-up * 8) * np.clip(side, 0, 1) ** 4 * .6)[..., None]
    return soft(out, 3.0), .205

def noon():
    a, up, side = load('kloofendal_48d_partly_cloudy'); c = cloud(a, .5, .85)
    clear = mix(rgb(.42, .66, .92), rgb(.035, .16, .52), step(.0, .95, up)); l = a @ LUM; k = np.clip(l / 1.05, 0, 3)
    return soft(mix(mix(clear * (.7 + .5 * np.clip(k, 0, 1.6))[..., None], a * .9, np.full_like(up, .3)), sat(a, .75) * 1.12 * rgb(1.05, 1, .95), c), 3.0), .45

def dawn():
    a, up, side = load('kloppenheim_06'); c = cloud(a, .42, .85); l = crisp(np.minimum(a @ LUM, 4), .5); near = step(-.6, 1, side)
    clear = mix(mix(rgb(1.3, .76, .5), rgb(.62, .7, .84), step(.0, .28, up)), rgb(.07, .23, .55), step(.12, 1.05, up))
    warm = mix(rgb(1.05, .82, .78), rgb(1.55, .84, .48), near * np.exp(-up * 1.7)); shade = mix(rgb(.4, .42, .58), rgb(.55, .4, .42), near)
    lit = shade + (warm - shade) * step(.3, 2.2, l)[..., None] * (.85 + .5 * step(1.5, 3.5, l))[..., None]
    return soft(mix(mix(clear, sat(a * .7, 1.3), np.full_like(up, .35)), lit, c * .9), 3.0), .42

def storm():
    a, up, side = load('overcast_soil', .10); k = np.clip(even(a, up), .3, 2.2); near = step(-.35, 1, side)
    deep, mid, high = rgb(.012, .024, .045), rgb(.05, .1, .15), rgb(.17, .27, .34)
    out = mix(np.broadcast_to(deep, a.shape), mid, step(.45, 1.0, k)); out = mix(out, high, step(1.0, 1.75, k))
    # Far out the clouds end, and the last light comes in under them.
    gap = np.exp(-((up - .03) / .08) ** 2) * near ** 1.5 * step(1.5, .55, k * (.6 + up * 4.5)) * (1 - .65 * step(.95, 1.25, np.roll(k, 40, 0)))
    out = mix(out, rgb(1.05, .5, .3), np.clip(gap, 0, 1) * .9) + rgb(.42, .15, .11) * (np.exp(-up * 6.5) * near ** 2 * step(.8, 1.5, k))[..., None]
    out += rgb(.03, .065, .08) * (np.exp(-up * 5) * (1 - near))[..., None]
    return soft(out, 2.0), .1

def night():
    a, up, side = load('aristea_wreck'); l = np.minimum(a @ LUM, 6)
    # The moon stands where the picture had its sun, which burnt a hole: a round glow fills it.
    y, x = np.unravel_index(np.argmax(cv2.GaussianBlur(a.max(-1), (0, 0), 12)), l.shape); far = np.hypot((np.arange(W)[None, :] - x) * np.cos(up), np.arange(H)[:, None] - y)
    glow = np.exp(-(far / 150) ** 2); c = np.maximum(cloud(a, .42, .9), glow); k = 3 * (1 - np.exp(-crisp(l, .6) / 3.2)) * (1 - glow) + 2.7 * glow
    clear = mix(rgb(.035, .065, .13), rgb(.004, .012, .042), step(.0, .9, up))
    silver = rgb(.034, .054, .096) * k[..., None] ** 1.7 * (.7 + .8 * (k / 3))[..., None]
    return soft(mix(clear, silver + clear * .3, c), 1.6), .05

def mist():
    a, up, side = load('farm_field'); k = even(a, up); k = cv2.GaussianBlur(np.clip(k, .5, 1.6), (0, 0), 70) * .8 + .2 * np.clip(k, .5, 1.6); near = step(-.7, 1, side)
    base = mix(mix(rgb(.86, .74, .66), rgb(.62, .68, .74), step(.0, .5, up)), rgb(.36, .47, .6), step(.3, 1.3, up)); warm = rgb(1.25, .86, .6)
    out = mix(base, warm, near * np.exp(-up * 2.4) * .8) * (.8 + .25 * step(.6, 1.5, k))[..., None] ** (1 + up)[..., None]
    return soft(out * .7, 2.0), .4

ALL = dict(gold=gold, dusk=dusk, noon=noon, dawn=dawn, storm=storm, night=night, mist=mist)
os.makedirs(OUT, exist_ok=True)
for name in (sys.argv[1:] or ALL):
    pic, power = ALL[name]()
    # The page turns the bright parts up again: v / (1.12 - 0.82 v). A little noise keeps slow gradients from stepping.
    v = 1.12 * pic / (1 + .82 * pic); v = np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-6) ** (1 / 2.4) - .055)
    v = np.clip(v * 255 + np.random.default_rng(1).random(v.shape, 'f4') * .9, 0, 255).astype('u1')
    Image.fromarray(v).save(f'{OUT}/{name}.webp', quality=86, method=6)
    s = cv2.resize(pic, (512, 128), interpolation=cv2.INTER_AREA); up = (1 - (np.arange(128) + .5) / 128) * np.pi / 2; w = (np.sin(up) * np.cos(up))[:, None, None]
    s = s * (power / ((s @ LUM)[..., None] * w).sum() * (w.sum() * 512))
    whole = np.concatenate([s, s[::-1]]).astype('f4')
    cv2.imwrite(f'{OUT}/{name}.hdr', whole[:, :, ::-1])
    print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB', os.path.getsize(f'{OUT}/{name}.hdr') // 1024, 'KB', 'picture', (pic @ LUM).mean().round(3))

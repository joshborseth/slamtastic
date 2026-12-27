"""Hands, feet, bodies, hits, bangs and the sounds of the menu, cut and layered from recordings."""
from dsp import *
from guns import widen, snapped, match

def cut(words, at, dur, a=0.0008, z=0.4):
    """A piece of a take. `z` is how much of its end fades."""
    return fade(take(words, at, dur), a, dur * z)
def every(words, dur, n=8, gap=0.25, thr=0.2, start=0.0, length=None, lead=0.002, rise=2.2, skip=0):
    """The `n` strongest separate events of a take."""
    x = take(words, start, length); on = []
    # Soft things begin slowly: look less strictly until there is something.
    for soft in (rise, 1.6, 1.3):
        on = on or [t for t in onsets(x, thr, gap, soft) if t + dur < len(x) / R][skip:]
    lv = sorted(on, key=lambda t: -np.sqrt((x[int(t * R):int((t + 0.08) * R)] ** 2).mean()))[:n]
    return [norm(fade(x[max(0, int((t - lead) * R)):][:int(dur * R)], 0.0008, dur * 0.4)) for t in sorted(lv)]
def vary(xs, n, spread_=0.05, seed=0):
    """Fills up to `n` by playing some a little faster or slower."""
    r = np.random.default_rng(seed); return [rate(xs[i % len(xs)], 1 + (r.uniform(-spread_, spread_) if i >= len(xs) else 0)) for i in range(n)]
def shaped(x, attack, hold, decay): return x * env(len(x), attack, hold, decay)
def click(f, dur=0.012, seed=0): return norm(bp(noise(dur, seed), f * 0.6, f * 1.6)) * env(int(dur * R), 0.0002, 0.0005, dur)
def tone(f, dur, decay, attack=0.002, shape=((1, 1.0),), bend=0.0):
    t = np.arange(int(dur * R)) / R; ph = 2 * np.pi * f * (t + bend * np.exp(-t / 0.02) * 0.02); return (sum(g * np.sin(ph * k) * np.exp(-t * (k - 1) * 3) for k, g in shape) * np.minimum(1, t / attack) * 10 ** (-3 * t / decay))[:, None]

# What a boot on each floor looks like in octaves from 31 Hz to 16 kHz. Two things at once: every floor has an edge above 3 kHz, for that is what the ears place a sound by, and no two floors are alike.
FLOORS = {
    'stone': [-26, -14, -8, -6, -5, -7, -9, -12, -15, -25], 'tile': [-32, -20, -13, -10, -10, -7, -4, -7, -15, -28], 'metal': [-26, -11, -5, -2, -6, -9, -11, -14, -18, -30], 'grate': [-36, -26, -16, -11, -7, -3, -5, -9, -14, -25], 'wood': [-22, -8, -3, -3, -9, -14, -14, -15, -22, -34],
    'grass': [-36, -24, -18, -16, -12, -9, -7, -6, -7, -13], 'gravel': [-26, -13, -10, -9, -8, -7, -6, -8, -12, -22], 'sand': [-28, -16, -10, -7, -6, -8, -11, -15, -21, -32], 'snow': [-38, -24, -16, -10, -5, -4, -5, -8, -13, -22], 'water': [-34, -20, -16, -14, -10, -8, -7, -6, -8, -16],
}
def feet():
    """Boots on every floor. The recordings do the talking: a little weight under them, and time to roll from heel to toe."""
    gear = every(['ARMY GEAR'], 0.3, 12, 0.3, 0.1); out = {}; r = np.random.default_rng(5); N = lambda x: norm(mono(x))
    def boot(floor, xs, lo=60, hi=16000, weight=-16, body=(105, 62), hold=0.12, fall=0.9):
        done = []
        for i, x in enumerate(xs):
            x = hp(lp(mono(x), hi), lo); x = norm(x) * env(len(x), 0, hold, fall); x = mix((x, 0), (thump(0.11, *body, 0.02, 0.12), weight)); done.append(limit(norm(fade(match(x, FLOORS[floor], 0.9, 16, (0, 0.2)), 0, 0.05)), 0.95))
        out[f'step_{floor}'] = done
    ring = lambda fs, d, i: norm(sum(g * tone(f * (1 + 0.03 * ((i * 5) % 7 - 3)), d, d, 0.0006) for f, g in fs)); at = lambda x: starts(x, 0.12)
    walk = every(['Metal_Boot_Walk'], 0.36, 8, 0.5, 0.3); grit = [at(cut(['FS Concrete Soldier Crouch N05'], 0, 0.3)), at(cut(['FS Concrete Soldier Crouch N02'], 0, 0.3))]; knock = [cut(['Impacts Hard - Short'], 0.008, 0.2, 0.0003), cut(['Impacts Soft - Short'], 0.008, 0.09, 0.0003)]
    boot('stone', [mix((N(x), 0), (N(hp(grit[i % 2], 1800)), -7)) for i, x in enumerate(every(['Asphalt_Boot'], 0.36, 8, 0.2, 0.35))])
    # Hard and smooth, as in a hall: a heel that clacks and nothing that crunches.
    boot('tile', [mix((N(x), 0), (ring([(1420, 1), (2310, 0.7), (3650, 0.35)], 0.05, i), -9), (click(2900, 0.01, i), -8)) for i, x in enumerate(every(['BOOT_CONC CLEAN_WALK'], 0.3, 8, 0.24, 0.15))], weight=-15, hold=0.06, fall=0.5)
    boot('metal', [mix((N(x), -4), (N(walk[i % len(walk)]), 0), (ring([(236, 1), (388, 0.8), (911, 0.4)], 0.3, i), -9)) for i, x in enumerate(every(['Metal_Boots_Loop_Jogging'], 0.34, 8, 0.24, 0.3))])
    # Bars that sing and clatter.
    boot('grate', [mix((mono(x), 0), (mono(walk[i % len(walk)]), -8), (ring([(1130, 1), (1790, 0.8), (3040, 0.5), (4680, 0.3)], 0.24, i), -8), (click(4200, 0.01, i), -7, 0.018 + 0.004 * (i % 3))) for i, x in enumerate(every(['1845', 'Metal Stairs'], 0.4, 8, 0.4, 0.2))])
    b = every(['wooden floor 1'], 0.3, 4, 0.4, 0.2); boot('wood', [mix((N(shelf(b[i % len(b)], 260, -5, False)), 0), (N(shelf(x, 1800, 4)), -3), (N(hp(knock[i % 2], 900)), -9)) for i, x in enumerate(every(['1879', 'Wooden Stairs'], 0.4, 8, 0.6, 0.2))], body=(130, 78))
    b = [cut(['PM_SDGS_113'], 0.27, 0.4), cut(['PM_SDGS_14 '], 0.08, 0.42), cut(['PM_SDGS_186'], 0.02, 0.4)]; boot('grass', [mix((N(x), -4), (N(b[i % 3]), 0)) for i, x in enumerate(every(['Grass_Sneaker'], 0.42, 8, 0.4, 0.15))], weight=-20)
    b = [cut(['Single_Step_Footstep_19'], 0.1, 0.4), cut(['Single_Step_Footstep_46'], 0.0, 0.42)]; gravel = every(['Gravel_Loafers'], 0.36, 8, 0.4, 0.25); boot('gravel', [mix((N(x), 0), (N(b[i % 2]), -3)) for i, x in enumerate(gravel)])
    # Snow breaks and squeaks under a boot. Sand gives way as softly, only drier, and it runs.
    snow = every(['Snow_Singles'], 0.42, 8, 0.4, 0.2); ice = at(cut(['ice_crunchy_run_02'], 0, 0.35)); boot('snow', [mix((N(x), 0), (N(rate(ice, 0.9 + 0.04 * (i % 5))), -5, 0.01)) for i, x in enumerate(snow)], weight=-18, hold=0.16)
    boot('sand', [mix((N(lp(x, 2600)) * env(len(x), 0.012, 0.1, 0.7), 0), (N(lp(b[i % 2], 5000)), -9), (norm(bp(noise(0.3, i), 1500, 6500)) * env(int(0.3 * R), 0.05, 0.05, 0.3), -17)) for i, x in enumerate(snow)], weight=-12, body=(95, 52))
    boot('water', every(['0014_Footsteps_water'], 0.6, 8, 0.6, 0.15), 100, weight=-20, hold=0.2, fall=1.2)
    for k in FLOORS:
        two = out[f'step_{k}']; out[f'land_{k}'] = [limit(norm(mix((rate(two[i], 0.88), 0), (rate(two[i + 4], 0.93), -2, 0.016 + r.uniform(0, 0.02)), (thump(0.24, 120, 48, 0.035, 0.26), -9), (mono(gear[i]), -8, 0.02))), 0.95) for i in range(3)]
    # What a run shakes: buckles, pouches and a sling. Short and high, so it says "fast" without hiding the floor under it.
    out['rattle'] = [limit(norm(shelf(hp(mono(x), 900, 4), 3000, 3)) * env(len(x), 0.001, 0.05, 0.42), 0.95) for x in every(['ARMY GEAR'], 0.24, 8, 0.24, 0.12)]
    # Sliding: cloth and kit over the floor, soles that skid, and what the floor itself says. It begins hard, for that is the warning.
    P = lambda w, t, d=0.95: norm(wide(cut(w, t, d, 0.004, 0.5))); drag, skid, mat = [P(['Body_Drag'], 0.3), P(['Body_Drag'], 2.4)], P(['SDGS_213'], 0, 0.8), [P(['Doormat_Scrapes'], 0.84, 0.9), P(['Doormat_Scrapes'], 1.9, 0.9)]
    def strew(xs, n, seed, dur=0.9):
        """Many small ones, thick at first and then fewer."""
        q = np.random.default_rng(seed); return norm(mix(*[(norm(mono(xs[int(q.integers(len(xs)))])), -14 * (t := q.random() ** 1.6) - q.uniform(0, 6), t * dur * 0.75) for _ in range(n)], n=int(dur * R)))
    run_ = strew([hp(x, 700) for x in gravel], 14, 3), strew([hp(x, 700) for x in gravel], 14, 4); bars = [hp(x, 250) for x in every(['1845', 'Metal Stairs'], 0.3, 8, 0.4, 0.2)]; wet = [cut(['0014_Footsteps_water'], t, 0.9, 0.004, 0.5) for t in (1.55, 5.25)]
    floor = {'stone': lambda i: ((drag[i], -4), (mat[i], 0), (skid, -3)), 'gravel': lambda i: ((drag[i], -5), (mat[i], -7), (wide(run_[i]), 0)), 'metal': lambda i: ((drag[i], -3), (P(['MetalPipe_Scraping'], 0.3 + 1.1 * i), 0), (mat[i], -4)), 'grate': lambda i: ((drag[i], -5), (P(['MetalPipe_Scraping'], 0.6 + 1.1 * i), -5), (wide(strew(bars, 11, 7 + i)), 0)),
        'wood': lambda i: ((drag[i], -4), (norm(shelf(hp(P(['LargeWoodenObject'], 0.2 + 1.6 * i), 150), 400, -5, False)), -1), (mat[i], 0)), 'soft': lambda i: ((drag[i], -2), (skid, 0)), 'water': lambda i: ((drag[i], -8), (norm(wide(wet[i])), 0))}
    for k, f in floor.items(): out[f'slide_{k}'] = [shaped(limit(press(norm(mix(*f(i), (wide(gear[i + 3]), -7), (wide(thump(0.14, 120, 58, 0.025, 0.14)), -8))), -18, 2), 0.95), 0.002, 0.35, 1.7)[:int(0.95 * R)] for i in (0, 1)]
    return out

def body():
    gear = every(['ARMY GEAR'], 0.34, 8, 0.3, 0.1); pack = every(['LEATHER BACKPACK'], 0.34, 6, 0.3, 0.12); cloth = [cut(['shake_clothing'], 0.05, 0.4, 0.01), cut(['CLOTHING_MATERIAL'], 0.04, 0.28, 0.01), cut(['person_removing'], 0.28, 0.4, 0.02)]; out = {}
    swish = cut(['Fabric,Glove'], 0, 0.4, 0.004)
    push = every(['Asphalt_Boot'], 0.3, 4, 0.2, 0.35); scuff = hp(mono(cut(['Doormat_Scrapes'], 1.93, 0.3, 0.01)), 300)
    out['jump'] = [limit(norm(mix((norm(mono(cloth[i])), 0), (norm(mono(gear[i])), -4), (norm(mono(rate(swish, 0.9 + i * 0.07))), -7), (norm(lp(mono(push[i]), 2500)), -9))), 0.95) for i in range(3)]
    out['mantle'] = [limit(norm(mix((norm(mono(push[i])), -7), (norm(mono(pack[i])), 0, 0.05), (norm(mono(cloth[(i + 1) % 3])), -2, 0.1), (norm(mono(gear[i + 2])), -3, 0.2))), 0.95) for i in range(3)]
    # Out of a slide and up: cloth pulled tight, a boot that catches, and the gun that comes back into the shoulder. Dry, and over in a fifth of a second.
    snap = every(['MP 40, Handling'], 0.12, 1, 0.2, 0.3)[0]; catch = every(['AR-15 M4 Charging'], 0.1, 8, 0.12, 0.15)
    out['cancel'] = [limit(norm(mix((norm(hp(mono(cloth[i % 3]), 500)) * env(len(cloth[i % 3]), 0.001, 0.03, 0.22), 0), (norm(mono(push[i])) * env(len(push[i]), 0, 0.02, 0.16), -4, 0.012), (norm(hp(mono(snap), 700)) * env(len(snap), 0, 0.01, 0.1), -3, 0.05), (norm(hp(mono(catch[(i * 3 + 1) % len(catch)]), 1200)), -6, 0.085), (thump(0.08, 170, 90, 0.014, 0.08), -7, 0.012), n=int(0.24 * R))), 0.95) for i in range(4)]
    out['wade'] = [norm(fade(hp(mono(take(['0014_Footsteps_water'], t, 0.6)), 150), 0.03, 0.3)) for t in (1.55, 5.25, 7.2)]
    sp = every(['Designed_water_impact'], 1.4, 1, 0.5, 0.1) or [cut(['designed_water_impact'], 0, 1.4)]
    out['splash'] = [match(x, [-16, -5, -1, 0, 0, -1, -2, -4, -7, -13], 0.85, 26, (0, 0.6)) for x in (limit(norm(mix((norm(wide(sp[0])), 0), (norm(wide(hp(cut(['Medium Wave Splash'], 0.3, 1.5, 0.05), 250))), -7, 0.02))), 0.95), limit(norm(mix((rate(norm(wide(sp[0])), 1.12), 0), (norm(wide(hp(cut(['GS projectile splash'], 0, 1.5, 0.002), 200))), -4))), 0.95))]; out['splash'] = [limit(norm(x) * 1.4, 0.95) for x in out['splash']]
    return out
def match_(x, goal):
    b = bands(x, 0, 0.8); d = np.array(goal, float) - b; d -= d.mean(); return fft_eq(x, np.array(BANDS), np.clip(d, -14, 14))
def tile(x, secs_):
    """Goes on with the same sound for longer, joined where nobody hears it."""
    w = int(0.12 * R); need = int(secs_ * R); y = x
    while len(y) < need: f = (np.sin(np.linspace(0, np.pi / 2, w)) ** 2)[:, None]; y = np.vstack([y[:-w], y[-w:] * np.sqrt(1 - f) + x[:w] * np.sqrt(f), x[w:]])
    return y[:need]
def loop(x, dur, w=0.35):
    """A piece that meets its own beginning."""
    n, m = int(dur * R), int(w * R); y = x[:n + m].copy(); f = (np.sin(np.linspace(0, np.pi / 2, m)) ** 2)[:, None]; y[:m] = y[:m] * np.sqrt(f) + y[n:n + m] * np.sqrt(1 - f); return y[:n]

def hands():
    import slams
    out = {}; dry = lambda x, lo=160, z=0.0: hp(mono(x), lo)
    grab = [cut(['foley_object_grab'], 0, 0.12, 0.0005), cut(['foley_sports_bag'], 0, 0.16, 0.0005)]; cloth = [cut(['CLOTHING_MATERIAL'], 0.04, 0.28, 0.02), cut(['shake_clothing'], 0.06, 0.35, 0.02)]; tick = every(['AR-15 M4 Charging'], 0.12, 8, 0.12, 0.15)
    # Metal that means business: the recorded part, a short low knock for weight, and cloth around it.
    def metal(x, knock=(260, 120), weight=-10, crisp=2.5, lo=180):
        x = norm(hp(mono(x), lo)); x = shelf(x, 4500, crisp); hard = max(0, np.argmax(np.abs(x[:int(0.35 * R), 0])) / R - 0.0015); return limit(norm(mix((press(norm(x), -16, 2.2, 0.001, 0.04), 0), (thump(0.05, *knock, 0.008, 0.05), weight, hard))), 0.95)
    g36 = ['G36C', 'mag_in']; svd = ['SVD', 'Magazine Insert']; ar = ['AR-15 M4 Charging']; sag = ['SAIGA', 'cocking']; saig = ['Saiga', 'Chamber Eject']
    out['magout'] = [metal(mix((cut(g36, 1.27, 0.2), 0), (cut(['P38', 'Removing'], 0.43, 0.09), -3)), (220, 120)), metal(mix((cut(g36, 3.78, 0.22), 0), (cut(['P38', 'Removing'], 1.07, 0.2), -6, 0.02)), (240, 130))]
    out['magin'] = [metal(mix((cut(svd, 0.24, 0.42, 0.004), -5), (cut(svd, 0.88, 0.18), 0, 0.1)), (190, 95), -5), metal(mix((cut(svd, 3.24, 0.3, 0.004), -5), (cut(svd, 4.06, 0.2), 0, 0.1)), (190, 95), -5)]
    eagle = ['Desert Eagle - VAR']; out['maghit'] = [metal(mix((cut(['IMPACT_LOW_THUD'], 0, 0.15), -4), (x, 0)), (180, 90), -4) for x in (cut(ar, 0.98, 0.15), hp(cut(eagle, 14.462, 0.15), 260, 4), hp(cut(eagle, 17.481, 0.15), 260, 4))]
    out['boltback'] = [metal(cut(['gun_semi_auto_rifle_cock'], 0, 0.2, 0.0005, 0.25), (210, 120), -9), metal(mix((cut(sag, 0.0, 0.21, 0.0005, 0.25), 0)), (210, 120), -9)]
    out['boltfwd'] = [metal(cut(['gun_semi_auto_rifle_cock'], 0.27, 0.3, 0.0005), (170, 85), -5), metal(cut(sag, 0.38, 0.34, 0.001), (170, 85), -6)]
    sp = ['M1903A3', 'Cycling']
    # The bolt of the long rifle is heard after every shot, so it comes from three rifles, bent towards the first: up, back, home, down.
    k98 = ['K98k, Handling']; m38 = ['M38, Handling']
    def works(name, cuts, *weight):
        first = cut(sp, *cuts[0]); goal = bands(first); out[name] = [metal(first, *weight)] + [metal(match(hp(cut(w, *c), 260, 4), goal, 0.7, 9, (0, None)), *weight) for w, c in zip((k98, k98, m38), cuts[1:])]
    works('boltup', ((0.42, 0.13, 0.002, 0.3), (1.352, 0.13, 0.002, 0.3), (6.405, 0.13, 0.002, 0.3), (43.222, 0.11, 0.002, 0.3)), (260, 120), -14)
    works('boltpull', ((0.55, 0.24, 0.004, 0.4), (1.485, 0.24, 0.004, 0.4), (6.5, 0.24, 0.004, 0.4), (43.33, 0.24, 0.004, 0.4)), (200, 110), -9)
    works('boltpush', ((0.8, 0.26, 0.004, 0.3), (1.935, 0.2, 0.004, 0.2), (6.99, 0.2, 0.004, 0.2), (43.655, 0.16, 0.004, 0.2)), (190, 100), -8)
    works('boltdown', ((1.13, 0.2, 0.002), (2.142, 0.18, 0.002), (7.195, 0.18, 0.002), (43.85, 0.16, 0.002)), (170, 90), -6)
    qp, wj = ['Quick Pump'], ['Shotgun_Pump_Action_1']
    out['pumpback'] = [metal(cut(qp, 0.04, 0.17, 0.0008, 0.25), (180, 95), -5), metal(cut(qp, 1.05, 0.16, 0.0008, 0.25), (180, 95), -5), metal(cut(wj, 0.38, 0.19, 0.0008, 0.3), (180, 95), -5)]
    out['pumpfwd'] = [metal(cut(qp, 0.21, 0.24, 0.0008), (150, 75), -3), metal(cut(qp, 1.21, 0.24, 0.0008), (150, 75), -3), metal(cut(wj, 0.76, 0.26, 0.0008), (150, 75), -3)]
    sh = ['Shell Load']
    out['shell'] = [metal(mix((cut(sh, 0.5, 0.2, 0.002), 0), (cut(saig, t, 0.12, 0.001), -7, 0.03)), (230, 120), -8) for t in (0.3, 0.42, 2.3)]
    mg = ['MG 42', 'Top Cover']
    out['coveropen'] = [metal(mix((cut(mg, 1.5, 0.24, 0.001), 0), (cut(mg, 1.88, 0.2, 0.001), -4, 0.16)), (200, 100), -8)]; out['covershut'] = [metal(mix((cut(mg, 2.13, 0.3, 0.001), 0), (cut(['door_vibrating'], 0, 0.35, 0.0005, 0.9), -9), (cut(ar, 0.98, 0.2), -3, 0.01)), (150, 70), -1)]
    chain = every(['Dog_Chain'], 0.3, 4, 0.3, 0.2)
    out['belt'] = [metal(mix((cut(['cartridge_case_handling'], 0.18, 0.5, 0.004), 0), (norm(mono(chain[0])), -3, 0.04), (norm(mono(chain[1])), -5, 0.16), (cut(['Backpack large coil'], 1.35, 0.35, 0.01), -14, 0.02)), weight=-16)]
    out['boxout'] = [metal(mix((cut(g36, 9.4, 0.24), 0), (cut(['foley_sports_bag'], 0, 0.3, 0.0005), -5, 0.02)), (170, 85), -4)]; out['boxin'] = [metal(mix((cut(svd, 6.33, 0.4), 0), (cut(['IMPACT_LOW_THUD'], 0, 0.19), -3, 0.02)), (150, 70), -1)]
    out['dry'] = [metal(cut(['M1911A1', 'Dry Fire'], 1.095, 0.12, 0.0005), weight=-18), metal(cut(['1928A1', 'Dry Fire'], 0.435, 0.14, 0.0005), weight=-16)]
    out['swap'] = [limit(norm(mix((mono(norm(cloth[i])), -4), (norm(dry(cut(['AssaultRifle_PickUp'], 0, 0.42, 0.0005))), 0, 0.05 + i * 0.02), (norm(dry(grab[i])), -6, 0.2))), 0.95) for i in range(2)]
    out['raise'] = [limit(norm(mix((mono(norm(cloth[1])), -2), (norm(dry(tick[3])), -5, 0.1), (norm(dry(grab[1])), -6, 0.16))), 0.95)]; out['holster'] = [limit(norm(mix((mono(norm(cloth[0])), 0), (norm(dry(grab[0])), -7, 0.12))), 0.95)]
    out['aim'] = [limit(norm(mix((mono(norm(hp(cloth[i], 350))), 0), (norm(dry(tick[i + 1], 900)), -9, 0.05))), 0.95) for i in range(2)]; out['aimoff'] = [limit(norm(mix((mono(norm(hp(rate(cloth[i], 0.92), 300))), 0), (norm(dry(tick[i + 4], 900)), -13, 0.03))), 0.95) for i in range(2)]
    out['inspect'] = [limit(norm(mix((mono(norm(cloth[0])), -3), (norm(dry(tick[0])), -4, 0.18), (mono(norm(cloth[1])), -5, 0.5), (norm(dry(tick[5])), -3, 0.82), (norm(dry(tick[2])), -8, 1.05))), 0.95)]
    # The knife.
    blade = cut(['Switchblade'], 0.02, 0.7, 0.0005); swing = [cut(['whoosh_weapon_knife'], 0, 0.25, 0.002), cut(['HighSwings15'], 0, 0.42, 0.002), cut(['Swoosh_Rope_Whip'], 0.05, 0.4, 0.002)]; scrape = cut(['Sword Slide Swish'], 0, 0.5, 0.002)
    out['knifeout'] = [limit(norm(mix((norm(mono(blade)), 0), (norm(hp(mono(scrape), 1500)), -8, 0.01), (norm(mono(cloth[0])), -10))), 0.95)]
    out['knifeswing'] = [limit(norm(mix((norm(wide(swing[i])), 0), (norm(wide(swing[1])), -7, 0.01), (norm(wide(hp(cloth[1], 300))), -13))), 0.95) for i in range(3)]
    stab = [cut(['CLEAN_STABS'], 0.095, 0.4, 0.0005), cut(['Stab_Punch_Hit'], 0.045, 0.45, 0.0005), cut(['Slice_Crunchy'], 0.69, 0.4, 0.0005)]; hitb = cut(['body_impact_03'], 0.005, 0.35, 0.0005)
    out['knifehit'] = [limit(press(norm(mix((norm(wide(s)), 0), (norm(wide(hitb)), -3), (thump(0.2, 140, 60, 0.03, 0.2), -4), (norm(wide(cut(['Splatter_Splat'], 0.03, 0.4))), -8, 0.03))), -14, 2.5), 0.95) for s in stab]
    out['knifespin'] = [limit(norm(mix(*[(norm(hp(mono(rate(swing[0], 1.5)), 700)), -i * 2, i * 0.1) for i in range(4)], (norm(mono(blade)), -9, 0.42))), 0.95)]
    # The ring is torn out with a clack, and the lever springs away and sings.
    ring_ = lambda v, d: slams.shine(v, d); snap = starts(cut(['Latchlocker,steel,lever,small'], 0.135, 0.2, 0.0004))
    out['pin'] = [limit(slams.hard(mono(mix((slams.k('snap', v, 0.09), -1), (slams.k('gate', 1.5 * v, 0.2), -5, 0.004), (slams.k('gears', 1.7 * v, 0.12), -9), (ring_(1.12 * v, 0.28), -10, 0.02)))), 0.95) for v in (1, 1.07)]
    out['throw'] = [limit(norm(mix((norm(mono(cloth[1])), 0), (norm(mono(rate(swing[1], 0.85))), -5, 0.05), (norm(dry(grab[1])), -10))), 0.95)]; out['spoon'] = [limit(norm(mono(mix((norm(hp(mono(snap), 300)), 0), (slams.k('snap', 1.25 * v, 0.06), -5), (ring_(1.25 * v, 0.4), -4, 0.003)))), 0.95) for v in (1, 0.93)]
    drop = every(['Bullet SFX', 'Land_Concrete'], 0.5, 1, 0.5, 0.3)
    # A grenade is a fist of steel: heavy iron that lands on concrete, rings for a moment in the open, and rattles as it settles.
    def lump(w, at, v, low, hold, fall): y = hp(mono(rate(starts(cut(w, at, 0.6, 0.0003, 0.3), 0.1), v)), low); return norm(y * env(len(y), 0, hold, fall))
    fell, rattle, bar = ['Metal Iron Steel Drop Concrete 23'], ['Weight Metal Plate 10kg_Dropped'], ['stone_impact_steel_bar']; out['clink'] = [limit(slams.hard(mix((lump(fell, at, v, 150, 0.05, 0.42), 0), (lump(rattle, 2.9, 1.4 * v, 200, 0.05, 0.4), g), (lump(bar, 0, v, 300, 0.02, 0.14), -5), (slams.sub(0.1, 240, 130, 0.014), -6))), 0.95) for at, v, g in ((0.165, 1.0, -9), (0.165, 1.2, -3), (0.59, 1.08, -6), (0.59, 1.26, -12))]
    # Spent brass on what it lands on.
    c1 = every(['7 62 x 39', 'Tile Floor'], 0.5, 6, 0.4, 0.15, rise=2.0); c2 = every(['9 mm x 21', 'Concrete'], 0.5, 5, 0.4, 0.15, rise=2.0); c3 = every(['Wooden Floor - Outdoor'], 0.45, 5, 0.3, 0.12); c4 = every(['drop on Carpeted'], 0.3, 4, 0.4, 0.15)
    out['brass_hard'] = [norm(hp(mono(x), 500)) for x in vary(c1[:4] + c2[:4], 8, 0.08)]; out['brass_wood'] = [norm(hp(mono(x), 250)) for x in vary(c3, 5, 0.08)]; out['brass_soft'] = [norm(hp(mono(x), 200)) for x in vary(c4, 4, 0.1)]
    out['brass_metal'] = [norm(mix((norm(hp(mono(x), 700)), 0), (tone(f, 0.3, 0.3, 0.0004, ((1, 1), (1.7, 0.6))), -14))) for x, f in zip(vary(c1, 4, 0.06, 2), (2900, 3300, 2600, 3050))]
    hull = [cut(['Land_Concrete'], 0.0, 0.5, 0.0005), cut(['Land_Lino'], 0.02, 0.5, 0.0005)]; out['hull'] = [norm(hp(mono(x), 200)) for x in vary(hull, 4, 0.1)]
    # An empty magazine on the floor: a light box of steel or plastic, hollow and a little loose.
    scrap = [cut(['Debris_06'], 0.028, 0.2, 0.0005, 0.6), cut(['Debris_06'], 0.253, 0.22, 0.0005, 0.6), cut(['Debris_UC 10'], 0.134, 0.11, 0.0005, 0.6), cut(['Debris_UC 10'], 0.246, 0.24, 0.0005, 0.6)]; clack = [cut(['Unloading Magazine Singles'], t, 0.16, 0.0005, 0.5) for t in (0.272, 0.703, 4.812, 4.988)]
    tin = [starts(cut(['Toolbox - DROP'], t, 0.45, 0.0003), 0.15)[:int(0.2 * R)] for t in (0.0, 1.8, 3.5, 5.2)]
    box = [mix((norm(hp(mono(a), 160)), -4), (norm(hp(mono(b), 500)), 0), (norm(hp(mono(rate(c, 1.7)), 250)) * env(len(rate(c, 1.7)), 0, 0.02, 0.14), -3), (thump(0.07, 240, 150, 0.012, 0.07), -7)) for a, b, c in zip(scrap, clack, tin)]
    out['mag_hard'] = [limit(norm(x), 0.9) for x in box]; out['mag_soft'] = [limit(norm(mix((norm(lp(x, 900)), 0), (norm(bp(noise(0.12, i), 500, 4000)) * env(int(0.12 * R), 0.004, 0.01, 0.12), -14))), 0.9) for i, x in enumerate(box[:3])]
    return out

def hits():
    import slams
    out = {}; r = np.random.default_rng(2)
    plate = cut(['Plate_Impact_Hard'], 0.048, 0.3, 0.0004); low = cut(['PUNCH_PERCUSSIVE'], 0, 0.3, 0.0003)
    # What hits us.
    thud = [cut(['bullet_impact_body_thump'], 0.035, 0.4, 0.0004), cut(['Hit_Body_Flesh'], 0.225, 0.4, 0.0004), cut(['PUNCH_SIMPLE_CLEAN'], 0.225, 0.4, 0.0006)]; wet = [cut(['Splatter_Splat'], 0.03, 0.3), cut(['Bloody_Squish'], 0.17, 0.25), cut(['GORE Impact stab'], 0.0, 0.25)]
    out['hurt'] = [limit(press(norm(mix((norm(wide(t)), 0), (norm(wide(wet[i])), -9, 0.01), (norm(wide(hp(plate, 300))), -12), (thump(0.16, 170, 70, 0.02, 0.16), -5))), -14, 3), 0.95) for i, t in enumerate(thud)]
    out['flesh'] = [limit(norm(mix((norm(hp(mono(t), 110)), 0), (norm(hp(mono(wet[(i + k) % 3]), 250)), -3 - k, 0.004))), 0.95) for k in range(2) for i, t in enumerate(thud)]
    splat = cut(['Head_Explode'], 0.03, 0.8, 0.001); out['gore'] = [limit(norm(mix((norm(wide(hp(splat, 90))), 0), (norm(wide(wet[i])), -5, 0.03), (norm(wide(cut(['Celery,Bite'], 0.05, 0.3))), -10, 0.01))), 0.95) for i in range(2)]
    out['down'] = [limit(press(norm(mix((norm(wide(thud[0])), 0), (norm(wide(low)), -1, 0.01), (thump(0.9, 110, 34, 0.12, 0.8), 1), (norm(wide(lp(cut(['Boom 040'], 0.02, 1.6, 0.002, 0.8), 500))), -2, 0.02), (norm(wide(cut(['ARMY GEAR'], 0.75, 0.4, 0.01))), -10, 0.12))), -14, 2.5, 0.004), 0.95)]
    fall = {'stone': ['bodyfall_Concrete'], 'soft': ['bodyfall_Dirt'], 'metal': ['bodyfall_Metal'], 'wood': ['bodyfall_Wood']}
    for k, w in fall.items(): x = norm(mono(starts(take(w, 0, 1.1)))); out[f'bodyfall_{k}'] = [shaped(limit(norm(mix((rate(x, 0.95 + 0.1 * i), 0), (thump(0.22, 95, 45, 0.04, 0.22), -5), (norm(mono(cut(['ARMY GEAR'], 0.75 + i * 1.55, 0.4, 0.01))), -9, 0.04))), 0.95), 0, 0.4, 1.4) for i in range(2)]
    out['heart'] = [limit(norm(drive(mix((thump(0.26, 78, 46, 0.03, 0.2), 0), (norm(lp(mono(cut(['IMPACT_LOW_THUD'], 0, 0.19)), 240)), -7), (thump(0.24, 66, 40, 0.03, 0.18), -5, 0.21), (norm(lp(mono(cut(['IMPACT_LOW_THUD'], 0, 0.19)), 180)), -13, 0.21)), 1.4)), 0.95)]
    out['breath'] = [norm(hp(mono(fade(take(['voice_male_breathing_mask_loop'], t, 1.1), 0.06, 0.3)), 180)) for t in (0.2, 1.6)]
    # The fuse of a grenade, each time its light comes on.
    out['fuse'] = [norm(mix((slams.pip(1.7, 0.05), 0), (mono(slams.k('tick')), -9)))]
    out['ears'] = [fade(widen(tone(3150, 2.6, 5, 0.05) + tone(4210, 2.6, 4, 0.05) * 0.4), 0.02, 1.8)]
    # Bullets on things.
    con, met = cut(['bullet_impact_concrete_brick'], 0.075, 0.27, 0.0003), cut(['bullet_impact_metal_heavy'], 0.065, 0.6, 0.0003); rk = [cut(['Bullet rock Impact'], 0, 0.5, 0.0003), cut(['stone_impact_015'], 0, 0.6, 0.0003), cut(['stone_impact_041'], 0.0, 0.6, 0.0003), cut(['stone_impact_hammer'], 0, 0.3, 0.0003)]
    # Bullets are fast and small: everything is pitched up and kept short.
    out['stone'] = [limit(norm(shaped(mix((norm(hp(mono(rate(rk[i % 4], 1.15 + 0.12 * (i % 3))), 260)), 0), (norm(hp(mono(rate(con, 1 + i * 0.05)), 300)), -2), (click(2800, 0.012, i), -8)), 0, 0.03, 0.75)), 0.95) for i in range(6)]
    pl = [cut(['Impacts Hard - Short'], 0.008, 0.2, 0.0003), cut(['Impacts Soft - Short'], 0.008, 0.09, 0.0003), cut(['Drop Soft - Single'], 0.17, 0.17, 0.0003), cut(['WOODImpt_Impact Wood'], 0, 0.3, 0.0003)]
    out['plank'] = [limit(norm(mix((norm(hp(mono(rate(pl[i % 4], 1.05 + 0.08 * (i % 3))), 180)), 0), (norm(hp(mono(cut(['Impacts Soft - Short'], 0.095, 0.2, 0.0003)), 900)), -7, 0.012), (click(2200, 0.012, i), -9))), 0.95) for i in range(5)]
    st = [met, cut(['metal_impact_metal_plate'], 0, 0.5, 0.0003, 0.8), cut(['dry hard metal'], 0.105, 0.5, 0.0003, 0.8), plate, cut(['METLImpt_Metal Impact-03'], 0.0, 0.5, 0.0003, 0.8)]
    # What is hit rings: an anvil and a brake drum, far smaller.
    sing = [starts(cut([w], 0, 1.2, 0.0003, 0.6)) for w in ('Anvil__Anvil_Hit1', 'BrakeDrum2_Hamme', 'Anvil__Anvil_Hit3', 'BrakeDrum1_Hammer')]
    out['steel'] = [limit(norm(shaped(mix((norm(hp(mono(rate(starts(st[i % 5]), 1.2 + 0.13 * (i % 3))), 420)), 0), (norm(hp(mono(rate(sing[i % 4], (1.35, 2.1, 1.2, 2.5, 1.6, 1.8)[i])), 900)), -8), (click(4500, 0.01, i), -5)), 0, 0.02, 0.8)), 0.95) for i in range(6)]
    sd = cut(['Bullet_Impact_Dirt'], 0.33, 0.5, 0.001); out['dirt'] = [limit(norm(mix((norm(hp(mono(rate(sd, 1 + 0.1 * i)), 160)), 0), (thump(0.08, 210, 110, 0.015, 0.08), -5), (norm(bp(noise(0.25, i), 1200, 7000)) * env(int(0.25 * R), 0.002, 0.01, 0.2), -9))), 0.95) for i in range(4)]
    out['pool'] = [limit(norm(mix((norm(hp(mono(rate(starts(take(['GS projectile splash'], 0, 0.7)), 1.5 + 0.15 * i)), 350)), 0), (click(1500, 0.02, i), -7))), 0.95) for i in range(3)]
    gl = cut(['Bullet_Impact_Glass'], 0.155, 0.7, 0.0003); out['glass'] = [limit(norm(hp(mono(rate(gl, 1 + 0.08 * i)), 300)), 0.95) for i in range(2)]
    # Ricochets: a blow, and then the bullet itself, bent and tumbling, that tears the air and falls in pitch as it goes.
    jet = hp(mono(take(['2 Jet Sharp Ricochet'], 0.36, 2.4)), 700, 4); rk_ = [starts(cut(['bullet_impact_metal_heavy'], 0.065, 0.4, 0.0003)), starts(cut(['Bullet rock Impact'], 0, 0.3, 0.0003)), starts(cut(['stone_impact_steel_bar'], 0, 0.3, 0.0003))]; out['rico'] = []
    def slide(dur, a, b): i = np.cumsum(b + (a - b) * np.exp(-2.4 * np.linspace(0, 1, int(dur * R)))); return norm(np.interp(i[i < len(jet) - 1], np.arange(len(jet)), jet[:, 0])[:, None])
    for i, (dur, a, b, spin) in enumerate(((0.6, 1.3, 0.8, 0), (0.5, 1.5, 0.85, 70), (0.7, 1.15, 0.65, 0), (0.45, 1.65, 1.0, 85), (0.65, 1.4, 0.7, 55), (0.55, 1.2, 0.75, 0))):
        blow = rate(rk_[i % 3], 1.25); y = slide(dur, a, b); t = np.arange(len(y)) / R; y = y * env(len(y), 0.008, dur * 0.15, dur * 1.2) * (0.8 + 0.2 * np.cos(2 * np.pi * spin * t * (1 - 0.4 * t / dur)))[:, None]
        out['rico'].append(limit(norm(mix((norm(hp(mono(blow), 300)) * env(len(blow), 0, 0.012, 0.16), 0), (y, -2, 0.004))), 0.95))
    # Bullets going by: a tight crack when it is close, air when it is not.
    by = take(['Passby_Whizzby']); m = np.abs(hp(by, 1500)).max(1); w = R // 100; e = m[:len(m) // w * w].reshape(-1, w).max(1); ps = [i for i in range(30, len(e) - 40) if e[i] == e[i - 30:i + 31].max() and e[i] > 0.12]; ps = sorted(ps, key=lambda i: -e[i])[:8]
    airs = [norm(fade(mono(by[int((i / 100 - 0.14) * R):][:int(0.36 * R)]), 0.05, 0.14)) for i in ps]; wz = every(['warfare_t3_mg_whizzes'], 0.4, 8, 0.4, 0.4)
    out['whiz'] = [norm(hp(x, 500)) for x in airs[:6]]
    out['crack'] = [limit(norm(mix((norm(hp(mono(wz[i % len(wz)]), 900)) * env(len(wz[i % len(wz)]), 0, 0.006, 0.22), 0), (click(3800, 0.012, i), -2), (hp(airs[i % len(airs)], 800), -9))), 0.95) for i in range(5)]
    return out

def bangs():
    out = {}; W = lambda *a, **k: norm(wide(cut(*a, **k)))
    deb = [W(['building_collapse_debris_falling_rock_008'], 1.2 + i * 1.2, 1.8, 0.05, 0.6) for i in range(3)]; bods = [(['explosion_mortar_002'], 0), (['EXPLReal_Medium'], 0.012), (['explosion_med_long_tail'], 0), (['Boomy Crack'], 0.055)]
    def blast(i, long=2.2):
        w, at = bods[i]; x = mix((W(w, at, long, 0.0004, 0.6), 0), (W(['Mortar Explosion 08'], 0.275, 0.5, 0.0004, 0.8), -4), (thump(0.7, 120, 30, 0.09, 0.7), 1), (hp(deb[i % 3], 300), -14, 0.18)); x = match_(x, [-5, 0, 0, -2, -4, -6, -8, -10, -13, -19]); return snapped(press(norm(x), -14, 2.8, 0.004, 0.12), 0.8)
    out['blast'] = [blast(i) for i in range(4)]
    out['blastfar'] = [limit(norm(hp(lp(W(w, 0.03, 3.0, 0.004, 0.7), 1800), 35)), 0.95) for w in (['Distant Blast 05'], ['Distant Blast 17'], ['FarExplosion03'])]
    x = mix((W(['explosion_large_08'], 0, 3.6, 0.0004, 0.5), 0), (W(['Mounted on Metal Beam'], 0.85, 4, 0.0004, 0.6), -2, 0.01), (W(['DeepExplosion02'], 0.0, 4.5, 0.0004, 0.6), -2), (thump(1.6, 90, 24, 0.2, 1.6), 1), (hp(deb[0], 250), -10, 0.35), (hp(deb[1], 250), -12, 0.9), (W(['dry rusty metal'], 0.09, 2.4, 0.001, 0.6), -11, 0.12))
    out['boom'] = [snapped(press(norm(match_(x, [-1, 0, -1, -3, -5, -7, -9, -11, -14, -20])), -16, 2.6, 0.006, 0.2), 0.6)]
    return out

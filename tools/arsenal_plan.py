"""What tools/arsenal.py and tools/arsenal_sheets.py make each gun from. Only facts, no code.

Places are read off the downloaded model once it is turned upright: +x right, +y along the barrel, +z up, metres.
Numbers in `cut`, `parts`, `paint` are its loose pieces, counted in the order arsenal.py finds them. Pieces of a
borrowed sight start at 1000. `ride` says which part moves along with which. Sources and authors are in CREDITS.md.
`loose` names what comes off when a part of a kit takes its place (client/gfx/kit3d.ts): whole pieces, or `(piece, low corner, high corner)`.
`seats` is where those parts go: on the rail, where the barrel ends, under the fore end and beside it.
`mags` are the other magazines. Each is this one with a stretch of it, between two planes across `along`, laid in once more or taken out.
"""

RMR = dict(src='db09de50', turn=('Z', -90), keep=r'body_low001', scale=0.0000245, first=1000)
DOT = dict(src='080897fc', turn=('Z', 180), keep='Colimator', scale=0.001, first=1000)
# Every material of a source gets a place on the gun's own sheet: file, material, left, top, width, height.
RMR_SHEET, DOT_SHEET = ('db09de50', 'Material_106'), ('080897fc', 'Colimator')

GUNS = {
    'ripsaw': dict(
        name='RIPSAW', take=[dict(src='429b6ef8', turn=('Z', 180), scale=1.0)], atlas=(2048, 2048),
        slots=[('429b6ef8', 'UpperReciever', 0, 0, 1024, 1024), ('429b6ef8', 'None.002', 1024, 0, 1024, 1024), ('429b6ef8', 'None.003', 0, 1024, 1024, 1024), ('429b6ef8', 'TT_checker_1024x1024_UV_GRID.001', 1024, 1024, 1024, 1024)],
        cut=[40, 41, 42, 45, 59, 62, 50, 63], origin=(0, .012, -.052),
        parts=dict(bolt=[61, 51], mag=[17, 18, 19, 20, 21, 22, 23, 24], trigger=[8], handle=[38, 65]), lens=[33], pane=[36],
        paint=[3, 66, 39, 24, 48, 58], paint_metal=[14],
        marks=dict(eye=(0, .06, .0652), muzzle=(0, .515, 0), grip=(0, .012, -.095), fore=(0, .32, -.03), eject=(.022, .145, .003), well=(0, .155, -.075), bolt=(0, .008, .024)),
        moves=dict(bolt=[('bolt', 0, 1, (0, -.062, 0))], mag=[('mag', 0, 1, (0, .035, -.2))], trigger=[('trigger', 0, 1, None, ('X', -16, (0, .083, -.045)))], handle=[('handle', 0, 1, (0, -.07, 0))]),
        text=[('RIPSAW', 'L', -.15, .001, .009), ('RW-4  04172236', 'L', .155, -.0612, .0038), ('RIPSAW', 'R', .144, -.0435, .0072), ('RW-4  04172236', 'R', .144, -.0535, .0034)],
        seats=dict(rail=(0, .105, .0306), nose=(0, .4577, 0), under=(0, .30, -.0212), side=(-.0254, .405, 0)),
        loose=dict(sight=[25, 26, 27, 28, 29, 30, 31, 32, 34, 35, 37], muzzle=[60], stop=[43, 48, 58]),
        # Its magazine is bent about a point far in front of it.
        mags=dict(about=(.80, -.04), extended=(-.115, -.165), fast=(-.115, -.145), light=(-.105, -.160)),
        scrub=[
            [(.885, .30, .945, .53), (.05, .045, .145, .07), (.535, .965, .62, .995), (.195, .225, .245, .245), (.19, .37, .25, .39), (.795, .155, .84, .17), (.81, .67, .855, .69), (.86, .705, .875, .735), (.245, .61, .27, .625), (.615, .505, .64, .52)],
            [(.52, .545, .61, .575)],
            [(.61, .59, .63, .69), (.395, .725, .42, .83), (.73, .425, .77, .445), (.905, .96, .955, .98), (.80, .415, .93, .45), (.745, .955, .87, .99)],
            [(.79, .75, .90, .81), (.80, .895, .89, .91), (.73, .895, .80, .91)],
        ]),
    'hornet': dict(
        name='HORNET', take=[dict(src='279c4d07', like='LP SST30 Top Frame_Material', axes=((1, 0, 0), (0, 0, 1), (0, -1, 0)), keep=r'#(454|455|456)_0$', scale=.24), dict(RMR, size=.95, around=(0, -.039, .051), to=(-.0635, -.10, -.0372))],
        atlas=(2048, 2048), slots=[('279c4d07', 'Material_454', 0, 0, 1024, 1024), ('279c4d07', 'Material_455', 1024, 0, 1024, 1024), ('279c4d07', 'Material_456', 0, 1024, 1024, 1024), RMR_SHEET + (1024, 1024, 1024, 1024)],
        cut=[0, 11, 12, 13, 37, 38, 39, 40, 41, 42, 43, 44, 1000], origin=(-.0635, -.123, -.098), size=1.12,
        parts=dict(bolt=[16, 17, 10, 8, 9], mag=[20, 21], trigger=[47]), lens=[1004], paint=[6, 45, 35, 36, 4, 21],
        marks=dict(eye=(-.0635, -.17, -.0145), muzzle=(-.0635, .143, -.063), grip=(-.0635, -.108, -.14), fore=(-.0635, .055, -.081), eject=(-.045, -.075, -.055), well=(-.0635, -.095, -.178), bolt=(-.095, .005, -.057)),
        moves=dict(bolt=[('bolt', 0, 1, (0, -.075, 0))], mag=[('mag', 0, 1, (0, 0, -.2))], trigger=[('trigger', 0, 1, None, ('X', -16, (0, -.052, -.092)))]),
        text=[('HORNET', 'L', -.038, -.081, .0075), ('HN-9  11038804', 'L', -.095, -.0815, .004), ('HORNET', 'R', -.19, -.078, .0075)],
        seats=dict(rail=(-.0635, -.085, -.0357), nose=(-.0635, .036, -.0652), under=(-.0635, .002, -.0966), side=(-.0635, .002, -.0966)),
        loose=dict(sight=[1001, 1002, 1003, 1005, 1006, 1007], muzzle=[4]), mags=dict(extended=(-.24, -.285), fast=(-.24, -.275), light=(-.215, -.285)),
        scrub=[[(0, .43, .10, .515), (.41, .46, .51, .54), (.19, .525, .285, .555), (.09, .54, .17, .55), (.145, .38, .19, .395), (.785, .775, .81, .955)], [], [(.635, .705, .68, .875)], 'rmr']),
    'verdict': dict(
        name='VERDICT', take=[dict(src='cdefd833', turn=('Z', 180), scale=.0072)], atlas=(2048, 2048), slots=[('cdefd833', 'sniper', 0, 0, 2048, 2048)],
        cut=[], origin=(0, -.018, .025), parts=dict(bolt=[37], tail=[38, 39], mag=[41, 40], trigger=[55]),
        glass=[(53, (-.0145, .007, .122), (.0145, .009, .152)), (53, (-.024, .372, .112), (.024, .374, .162))], paint=[23, 6, 41], black=[12, 43, 44, 48, 53, 54],
        marks=dict(eye=(0, -.075, .137), muzzle=(0, .917, .08), grip=(0, -.008, -.02), fore=(0, .27, .02), eject=(.015, .13, .085), well=(0, .147, .01), bolt=(.045, .05, .035)),
        moves=dict(bolt=[('bolt', 0, .3, None, ('Y', -62, (0, 0, .080))), ('bolt', .3, 1, (0, -.085, 0)), ('tail', .3, 1, (0, -.085, 0))], mag=[('mag', 0, 1, (0, .01, -.2))], trigger=[('trigger', 0, 1, None, ('X', -14, (0, .052, .036)))]),
        text=[('VERDICT', 'L', .14, .047, .011), ('VX-338  00071519', 'L', .14, .0355, .005), ('VERDICT', 'R', .26, .047, .009)],
        seats=dict(rail=(0, .14, .1023), nose=(0, .84, .080), under=(0, .36, .0354), side=(-.0166, .40, .055)),
        loose=dict(sight=[43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54]), mags=dict(extended=(.026, -.012), fast=(.0, -.006), light=(.012, -.012)),
        scrub=[[]]),
    'anvil': dict(
        name='ANVIL', take=[dict(src='2de2a57a', like='Gun_Low', axes=((0, 0, -1), (1, 0, 0), (0, -1, 0)), drop='Bullet', scale=.29), dict(src='50d33435', turn=('Z', 0), keep='acog', scale=.13, first=1000, around=(-.0015, -.086, .030), to=(-.0105, -.186, .0995))],
        atlas=(2560, 1536), slots=[('2de2a57a', 'Scene_-_Root', 0, 0, 1536, 1536), ('50d33435', 'optic.001', 1536, 0, 1024, 1024)],
        cut=[25, 26, 27, 28, 29, 30, 31, 33, 35, 36, 37, 38, 1019], origin=(-.0105, -.215, -.02),
        # The stock comes folded to the right. This opens it.
        swing=dict(ids=[39, 41, 42, 43, 44], deg=-83.6, about=(.01475, -.27075, 0), shift=(0, 0, 0)), hollow=((-.0105, -.03, .1465), .0200, (-.176, .02)),
        parts=dict(bolt=[3], mag=[15, 19], trigger=[49]), paint=[8, 19, 15, 39, 41, 44, 40], black=[9, 23, 24, 42, 43, 45, 46],
        discs=[('lens', (-.0105, -.1765, .1465), .0127, 1), ('glass', (-.0105, -.0005, .1465), .0188, -1)],
        marks=dict(eye=(-.0105, -.255, .1465), muzzle=(-.0105, .599, .047), grip=(-.0105, -.20, -.075), fore=(-.0105, .19, .012), eject=(.012, -.04, .047), well=(-.0105, -.03, -.045), bolt=(-.06, .087, .08)),
        moves=dict(bolt=[('bolt', 0, 1, (0, -.08, 0))], mag=[('mag', 0, 1, (0, .015, -.2))], trigger=[('trigger', 0, 1, None, ('X', -14, (0, -.123, -.012)))]),
        text=[('ANVIL', 'L', -.051, .052, .012), ('AV-7  52081163', 'L', -.051, .0395, .005), ('ANVIL', 'R', -.345, .045, .013)],
        seats=dict(rail=(-.0105, -.11, .1042), nose=(-.0105, .4953, .0468), under=(-.0105, .15, .0136), side=(-.0427, .20, .047)),
        loose=dict(sight=[i for i in range(1000, 1032) if i != 1019], muzzle=[4, 5]), mags=dict(extended=(-.060, -.108), fast=(-.075, -.100), light=(-.058, -.108)),
        scrub=[[(.165, .115, .235, .14), (.11, .125, .145, .135), (.045, .315, .07, .345), (.025, .47, .07, .56), (.053, .425, .076, .449), (.96, .625, .98, .645), (.26, .43, .34, .46)], [(.155, .055, .23, .135), (.14, .23, .225, .275), (.065, .90, .13, .97)]]),
    'sidekick': dict(
        name='SIDEKICK', most=2.2e6, take=[dict(src='db09de50', turn=('Z', -90), keep=r'body_low003|body_low001|Falsh', scale=.0000245)], atlas=(2560, 1536),
        slots=[('db09de50', 'Material_144', 0, 0, 1536, 1536), ('db09de50', 'Material_108', 1536, 1024, 512, 512), RMR_SHEET + (1536, 0, 1024, 1024)],
        cut=[12], origin=(0, -.083, .015), parts=dict(slide=[35, 33, 34, 13, 14, 15, 16, 17, 18, 19], mag=[26, 28, 31, 32, 39], trigger=[30]), lens=[16], ride=dict(lens='slide'), paint=[35], paint_tan=[40],
        marks=dict(eye=(0, -.115, .0735), muzzle=(0, .104, .048), grip=(0, -.068, -.03), fore=(0, -.03, -.035), eject=(.012, 0, .052), well=(0, -.06, -.07), bolt=(0, -.065, .05)),
        moves=dict(slide=[('slide', 0, 1, (0, -.03, 0))], mag=[('mag', 0, 1, (0, -.055, -.19))], trigger=[('trigger', 0, 1, None, ('X', -14, (0, -.018, .02)))]),
        text=[('SIDEKICK', 'L', .035, .0475, .0058), ('SK-2  80552017', 'L', .037, .0405, .003), ('SIDEKICK', 'R', .055, .0475, .005)],
        seats=dict(rail=(0, -.038, .057), nose=(0, .095, .048), under=(0, .056, .0181), side=(0, .056, .0181)),
        loose=dict(lamp=list(range(12))),
        mags=dict(lean=.291, extended=(-.020, -.064), fast=(-.060, -.061), light=(-.058, -.061)),
        scrub=[[(.51, .06, .575, .08), (.675, .185, .84, .20), (.23, .105, .36, .135), (.595, .17, .615, .24), (.12, .42, .14, .495), (.245, .69, .29, .72), (.17, .925, .21, .95), (.53, .74, .56, .835), (.40, .58, .435, .605), (.40, .555, .42, .57), (.79, .325, .83, .345), (.72, .79, .735, .845)],
               [(.07, .70, .125, .745), (.32, .70, .375, .735), (.19, .05, .225, .085), (.07, .935, .105, .97), (.42, .945, .465, 1), (.67, .96, .72, 1)], 'rmr']),
    'breaker': dict(
        name='BREAKER', take=[dict(src='a0f118ec', turn=('Z', 180), scale=.5), dict(RMR, size=1.22, around=(0, -.039, .051), to=(.0045, -.30, .1235))],
        atlas=(2560, 2048), slots=[('a0f118ec', 'corps', 0, 0, 1024, 1024), ('a0f118ec', 'reste', 1024, 0, 1024, 1024), ('a0f118ec', 'crosse', 0, 1024, 1024, 1024), ('a0f118ec', 'canon', 1024, 1024, 1024, 1024), RMR_SHEET + (2048, 0, 512, 512)],
        cut=[16, 32, 1000], origin=(.0045, -.435, .035), size=.8, parts=dict(pump=[63, 6, 21], bolt=[34, 22], trigger=[13]), lens=[1004], paint=[36, 57, 63, 64, 31], shells=[23, 24, 25, 26, 27],
        # A loose shell for the hand: a copy of the front one in the holder.
        copy=dict(part='shell', ids=[27, 5]),
        marks=dict(eye=(.0045, -.41, .1505), muzzle=(.0045, .5, .089), grip=(.0045, -.44, -.04), fore=(.0045, .12, .03), eject=(.022, -.2, .1), well=(.0045, -.2, .05), bolt=(.03, -.19, .095)),
        moves=dict(pump=[('pump', 0, 1, (0, -.1, 0)), ('bolt', 0, 1, (0, -.1, 0))], bolt=[('bolt', 0, 1, (0, -.1, 0))], trigger=[('trigger', 0, 1, None, ('X', -14, (0, -.36, .05)))]),
        text=[('BREAKER', 'L', -.285, .0665, .0115), ('BK-12  33900458', 'L', -.285, .0555, .0045), ('BREAKER', 'R', -.33, .06, .011)],
        seats=dict(rail=(.0045, -.30, .1251), nose=(.0045, .46, .089), under=(.0045, .15625, .03295), side=(-.0085, .33, .0572)),
        loose=dict(sight=[1001, 1002, 1003, 1005, 1006, 1007], muzzle=[61], tube=[9, 10, 29, 56, 59, 60], shells=[1, 2, 3, 4, 5, 23, 24, 25, 26, 27, 58]),
        # Shells go into a tube under the barrel, and more of them wait in a second row on the receiver.
        mags=dict(of='tube', along=1, extended=(.316, .362), fast=dict(ids=[1, 2, 3, 4, 5, 23, 24, 25, 26, 27, 58], by=(.0022, 0, -.0365)), light=(.316, .358)),
        scrub=[[(.385, .03, .425, .295)], [(.28, .66, .325, .725)], [], [(.645, .475, .68, .515)], 'rmr']),
    'mauler': dict(
        name='MAULER', take=[dict(src='8c24d737', turn=('Z', 180), scale=1.0), dict(DOT, spin=90, size=.62, around=(.078, 0, .138), to=(0, .03, .1225))],
        atlas=(2560, 1536), slots=[('8c24d737', 'minimi', 0, 0, 1536, 1536), DOT_SHEET + (1536, 0, 1024, 1024)],
        cut=[85, 88, 90, 91, 93, 96, 97, 100, 101, 102, 103, 104, 1010], origin=(0, -.036, .02),
        parts=dict(mag=[121, 122, 123, 124, 125], belt=list(range(47, 83)), cover=list(range(83, 115)) + list(range(1000, 1014)), bolt=[118, 119], trigger=[126]), lens=[1009], ride=dict(lens='cover'), paint=[11, 43, 121, 112], black=[i for i in range(1000, 1014) if i not in (1009, 1010)], brass=list(range(47, 71)), copper=[48, 50, 51, 53, 55, 57, 59, 61, 64, 66, 68, 69],
        marks=dict(eye=(0, -.055, .1735), muzzle=(0, .673, .087), grip=(0, -.035, -.02), fore=(0, .28, .008), eject=(.025, .13, .06), well=(0, .13, .035), bolt=(.05, .15, .09)),
        moves=dict(cover=[('cover', 0, 1, None, ('X', 75, (0, -.07, .112)))], belt=[('belt', 0, 1, (.0123, 0, 0))], bolt=[('bolt', 0, 1, (0, -.09, 0))], mag=[('mag', 0, 1, (-.03, 0, -.2)), ('belt', 0, 1, (-.03, 0, -.2))], trigger=[('trigger', 0, 1, None, ('X', -14, (0, .012, .03)))]),
        text=[('MAULER', 'R', .004, .068, .011), ('ML-60  70261948', 'R', .004, .056, .005), ('MAULER', 'L', .022, .066, .012), ('100', 'L', .13, -.03, .016)],
        seats=dict(rail=(0, .03, .1214), nose=(0, .595, .087), under=(0, .25, .011), side=(-.0224, .345, .075)),
        loose=dict(sight=[i for i in range(1000, 1014) if i not in (1009, 1010)], post=[18, 23], muzzle=[(19, (-1, .590, -1), (1, 1, 1))]), mags=dict(extended=(-.042, -.076), fast=(-.050, -.070), light=(-.040, -.078)),
        # The shadow of a back sight that is no longer there: on top, between these two places along the barrel.
        unshade=[(-.06, .045, .1195)], scrub=[[], [(.45, .82, .615, 1)]]),
    'knife': dict(
        name='', take=[dict(src='dbad940f', like='Blade_Low', axes=((0, 1, 0), (-1, 0, 0), (0, 0, 1)), scale=.00042)], atlas=(1024, 1024), slots=[('dbad940f', 'Material_26', 0, 0, 1024, 1024)],
        cut=[1], origin=(-.054, -.06, -.045), parts={}, paint=[0], marks=dict(tip=(-.054, .177, -.045)), moves={}, text=[],
        scrub=[[(.48, .08, .535, .13), (.395, .01, .485, .045)]]),
}
# One mesh is enough for it: it is small, and there are few. The grenade is ours: tools/grenade.py.
SINGLE = ('knife',)
RMR_SCRUB = [(.14, .495, .185, .74), (.13, .385, .20, .465), (.275, .56, .415, .59), (.635, .94, .77, .975), (.475, .955, .57, .975)]

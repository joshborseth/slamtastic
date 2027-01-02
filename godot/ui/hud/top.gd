class_name HudTop
extends HudPart
## The bar at the top: both scores, the clock, who is up, and below it what this mode is about. client/hud/top.ts. One look has to be enough.
## Our side always stands on the left and in our colour.

var _was := PackedInt32Array([-1, -1])
var _bump := PackedFloat32Array([9.0, 9.0])
var _hp: Dictionary = {}
var _lives := PackedInt32Array([0, 0])
var _spent := PackedFloat32Array([9.0, 9.0])
var _more: float = 9.0
var _last: float = 0.0
var _round: int = -1

func clear() -> void:
	_was = PackedInt32Array([-1, -1])
	_bump = PackedFloat32Array([9.0, 9.0])
	_lives = PackedInt32Array([0, 0])
	_spent = PackedFloat32Array([9.0, 9.0])
	_hp.clear()
	_more = 9.0
	_last = 0.0

static func mode_name(mode: int) -> String:
	return {SlamK.M_ZONE: "Hardpoint", SlamK.M_FUSE: "Search and Destroy", SlamK.M_TEAM: "Team Deathmatch", SlamK.M_CTRL: "Control"}.get(mode, "")

var _drawn: Array = []

func still() -> bool:
	if minf(_bump[0], _bump[1]) < 0.4 or minf(_spent[0], _spent[1]) < 0.45 or _more < 2.1:
		return false
	var now: Array = [HudInk.W, HudInk.E, f.us, f.them, f.clock_text, f.urgent, f.m.mode, f.m.round, f.attack, f.limit, f.stake, f.lives, f.status, f.status_tone, f.status_time, f.status_part, f.inside, f.hill, f.next, ceili(f.left), f.alone, f.bomb and fmod(f.m.thing_t, 1.0) > 0.5]
	for list: Array[HudFrame.Mate] in [f.ours, f.theirs]:
		for q in list:
			now.append_array([q.seat, q.up, ceili(q.hp) if list == f.ours else 0, q.me, q.carry])
	for z in f.zones:
		now.append_array([z.done, z.tone, z.here])
	if now == _drawn:
		return true
	_drawn = now
	return false

func paint(dt: float) -> void:
	var E := HudInk.E
	var LEAN := HudInk.LEAN
	var x := HudInk.snap(HudInk.W / 2.0)
	var y := HudInk.Y
	var h := HudInk.snap(2.9 * E)
	var cw := 7.4 * E
	var sw := 4.5 * E
	var mw := 1.62 * E
	var many := maxi(f.ours.size(), f.theirs.size())
	var crew := many * mw + 1.1 * E if many > 0 else 0.0
	var half := cw / 2.0 + sw + crew
	# Three plates side by side, so nothing dark lies over something dark.
	var g := LEAN * h
	var cut := g / 2.0
	if f.bomb:
		d.plate(x - cw / 2.0 - cut, y, cw + g, h, Color("c8230c") if fmod(f.m.thing_t, 1.0) > 0.5 else Color("8a1306"), 0.94, -g, -g)
	else:
		d.plate(x - cw / 2.0 - cut, y, cw + g, h, HudInk.NIGHT, 0.72, -g, -g)
	d.slab(x - half, y, crew, h, HudInk.NIGHT, 0.72, LEAN)
	d.slab(x + cw / 2.0 + sw, y, crew, h, HudInk.NIGHT, 0.72, -LEAN)
	# More time when Control gives it. A new round has all of it again, and that is no gift.
	if f.m.mode == SlamK.M_CTRL and f.m.round == _round and f.clock > _last + 5.0 and _last > 0.0:
		_more = 0.0
	_last = f.clock
	_round = f.m.round
	_more += dt
	d.text(HudInk.LEAD, f.clock_text, x, y + 1.08 * E, HudInk.WHITE if f.bomb else HudInk.ours if _more < 2.0 else HudInk.HOT if f.urgent else HudInk.INK, 1.0, 0.5, 1.14, 0.85, 1.0 + 0.3 * (1.0 - HudInk.ease_(_more / 0.3)))
	var label := "Bomb" if f.bomb else "%s, round %d" % ["Attack" if f.attack else "Defend", f.m.round + 1] if f.rounds else mode_name(f.m.mode)
	d.text(HudInk.TINY, label, x, y + 2.24 * E, HudInk.WHITE if f.bomb else HudInk.SOFT, 1.0, 0.5, minf(0.92, (cw - 0.5 * E) / maxf(1.0, HudInk.wide(HudInk.TINY, label))))
	for i in 2:
		var n := f.them if i == 1 else f.us
		var c := HudInk.theirs if i == 1 else HudInk.ours
		var dir := 1.0 if i == 1 else -1.0
		var lean := -LEAN if i == 1 else LEAN
		var l := x + cw / 2.0 if i == 1 else x - cw / 2.0 - sw
		if n != _was[i]:
			if _was[i] >= 0:
				_bump[i] = 0.0
			_was[i] = n
		_bump[i] += dt
		var k := 1.0 - HudInk.ease_(_bump[i] / 0.35)
		d.slab(l, y, sw, h, c, 0.9, lean)
		d.slab(l, y, sw, h, HudInk.WHITE, 0.6 * k, lean)
		d.text(HudInk.SCORE, str(n), l + sw / 2.0, y + h / 2.0 - (0.12 * E if f.limit > 0 else 0.0), HudInk.WHITE, 1.0, 0.5, 1.0, 0.85, 1.0 + 0.3 * k)
		# How far each is on its way to the end: a mark for each round, or a line.
		if f.limit > 0 and f.limit < 9:
			var step := (sw - 0.9 * E) / f.limit
			for r in f.limit:
				var at := r if i == 1 else f.limit - 1 - r
				d.slab(l + 0.45 * E - dir * 0.18 * E + at * step + 0.05 * E, y + h - 0.42 * E, step - 0.1 * E, 0.2 * E, HudInk.WHITE if r < n else HudInk.DARK, 1.0 if r < n else 0.42, lean)
		elif f.limit > 0:
			var w := minf(1.0, float(n) / f.limit) * sw
			d.slab(l - dir * 0.24 * E, y + h - 0.2 * E, sw, 0.2 * E, HudInk.DARK, 0.5, lean)
			d.slab(l - dir * 0.24 * E + (0.0 if i == 1 else sw - w), y + h - 0.2 * E, w, 0.2 * E, HudInk.WHITE, 0.95, lean)
		_crew(f.theirs if i == 1 else f.ours, x + dir * (cw / 2.0 + sw + 0.62 * E), y + h / 2.0, dir, c, i == 1, mw, dt)
		if f.stake == "final" or f.stake == ("theirs" if i == 1 else "ours"):
			var w := HudInk.wide(HudInk.TINY, "Match point", 1.06) + 1.3 * E
			var at := x + dir * half + 0.12 * E if i == 1 else x + dir * half - w - 0.12 * E
			d.slab(at, y, w, h * 0.56, c, 0.9, lean)
			d.text(HudInk.TINY, "Match point", at + w / 2.0, y + h * 0.28, HudInk.WHITE, 1.0, 0.5, 1.06)
	var sy := y + h + 0.16 * E
	if f.m.mode == SlamK.M_CTRL:
		_control(x, sy, dt)
	elif f.m.mode == SlamK.M_ZONE and not f.places.is_empty():
		_hill(x, sy)
	elif f.status != "":
		_line(x, sy)

## Everybody as a head and shoulders. Ours have what is left of their health below them.
func _crew(list: Array[HudFrame.Mate], x: float, mid: float, dir: float, c: Color, theirs: bool, w: float, dt: float) -> void:
	var E := HudInk.E
	for i in list.size():
		var q := list[i]
		var at := x + dir * (i + 0.5) * w - dir * 0.1 * E
		var hp := (1.0 if theirs else q.hp / 100.0) if q.up else 0.0
		var k := HudInk.part(_hp.get(q.seat, hp), hp, dt, 12.0)
		_hp[q.seat] = k
		var y := mid - (0.0 if theirs else 0.22 * E)
		var low := not theirs and q.hp < 35.0
		var ink := HudInk.DARK if not q.up else HudInk.HOT if q.carry else HudInk.FIGHT if low else HudInk.WHITE if q.me else c
		d.sign_("bearer" if q.carry and q.up else "life", at, y, 1.5 * E, ink, 1.0 if q.up else 0.62, 0.6 if q.up else 0.0)
		if not q.up:
			d.line(at - 0.55 * E, y + 0.55 * E, at + 0.55 * E, y - 0.55 * E, 0.14 * E, c, 0.8)
		if not theirs:
			d.slab(at - 0.6 * E, mid + 0.82 * E, 1.2 * E, 0.24 * E, HudInk.DARK, 0.7)
			d.slab(at - 0.6 * E, mid + 0.82 * E, 1.2 * E * k, 0.24 * E, HudInk.FIGHT if low else HudInk.WHITE if q.me else c)

## Hardpoint: this hill and whose it is, how long it goes on, and where the next one is.
func _hill(x: float, y: float) -> void:
	var E := HudInk.E
	var h := 2.1 * E
	var mid := y + h / 2.0
	var cw := 3.7 * E
	var w := 9.6 * E
	var c := HudMarks.tone_color(f.status_tone)
	var open := f.status_tone == HudFrame.OPEN
	var fight := f.status_tone == HudFrame.FIGHT
	var soon := f.left <= HudFrame.SCRAP
	var dark := open or fight or soon
	var g := HudInk.LEAN * h
	d.plate(x - cw / 2.0 - w, y, w, h, HudInk.NIGHT, 0.72, g, 0.0)
	d.plate(x + cw / 2.0, y, w, h, HudInk.NIGHT, 0.86 if soon else 0.58, 0.0, g)
	if not open:
		d.plate(x - cw / 2.0 - w, y, w, h, c, 0.62 if f.inside else 0.3, g, 0.0)
	d.slab(x - cw / 2.0, y, cw, h, HudInk.HOT if soon else HudInk.INK if open else c)
	d.text(HudInk.LEAD, str(ceili(f.left)), x, mid, HudInk.DARK if dark else HudInk.WHITE, 1.0, 0.5, 1.06, 0.0 if dark else 0.85)
	var word := "Contested" if fight else f.status
	var room := w - 3.3 * E
	_number(f.hill + 1, x - cw / 2.0 - w + 1.45 * E, mid, HudInk.INK if open else c, true)
	d.text(HudInk.BODY, word, x - cw / 2.0 - 0.7 * E, mid, HudInk.INK, 1.0, 1.0, minf(1.0, room / maxf(1.0, HudInk.wide(HudInk.BODY, word))))
	var then := f.places[f.next].name if f.next < f.places.size() else ""
	var ink := HudInk.HOT if soon else HudInk.SOFT
	d.text(HudInk.BODY, then, x + cw / 2.0 + 0.7 * E, mid, ink, 1.0 if soon else 0.8, 0.0, minf(1.0, room / maxf(1.0, HudInk.wide(HudInk.BODY, then))))
	_number(f.next + 1, x + cw / 2.0 + w - 1.45 * E, mid, ink, soon)

## The number of a hill on its own square.
func _number(n: int, x: float, y: float, c: Color, full: bool) -> void:
	var r := 0.7 * HudInk.E
	d.quad(HudInk.snap(x), HudInk.snap(y), r, r, 0.0, c, 1.0 if full else 0.8, 1.0 if full else 0.0, 0.0 if full else HudInk.px())
	d.text(HudInk.BOLD, str(n), x, y, HudInk.DARK if full else c, 1.0, 0.5, 1.0, 0.0 if full else 0.85)

## Control: both zones in their three parts, and on the outside how often each side may still come back.
func _control(x: float, y: float, dt: float) -> void:
	var E := HudInk.E
	var h := 2.1 * E
	var mid := y + h / 2.0
	var zw := 8.1 * E
	var lw := 4.0 * E
	var g := HudInk.LEAN * h
	d.plate(x - zw - lw, y, 2.0 * (zw + lw), h, HudInk.NIGHT, 0.72, g, g)
	for i in 2:
		var n := f.lives[i]
		var c := HudInk.theirs if i == 1 else HudInk.ours
		var few := n <= 5
		var at := x + (1.0 if i == 1 else -1.0) * (zw + lw / 2.0)
		if n < _lives[i]:
			_spent[i] = 0.0
		_lives[i] = n
		_spent[i] += dt
		var k := 1.0 - HudInk.ease_(_spent[i] / 0.4)
		if few or k > 0.0:
			d.plate(at - lw / 2.0, y, lw, h, c if few else HudInk.WHITE, 0.5 + 0.3 * k if few else 0.5 * k, 0.0 if i == 1 else g, g if i == 1 else 0.0)
		d.sign_("life", at - 0.95 * E, mid, 1.2 * E, HudInk.WHITE if few else c)
		d.text(HudInk.LEAD, str(n), at + 0.6 * E, mid, HudInk.HOT if few else HudInk.INK, 1.0, 0.5, 0.94, 0.85, 1.0 + 0.25 * k)
	for i in f.zones.size():
		_zone(f.zones[i], x + (0.25 * E if i == 1 else -zw + 0.1 * E), y, zw - 0.35 * E, h)

func _zone(z: HudFrame.Zone, l: float, y: float, w: float, h: float) -> void:
	var E := HudInk.E
	var mid := y + h / 2.0
	var c := HudMarks.tone_color(z.tone)
	var done := z.done >= 1.0
	var taker := HudInk.ours if f.attack else HudInk.theirs
	if z.tone != HudFrame.OPEN:
		d.slab(l, y, w, h, c, 0.75 if done else 0.55 if z.here else 0.32)
	d.text(HudInk.LEAD, z.letter, l + 1.1 * E, mid, HudInk.WHITE, 1.0, 0.5, 0.96)
	if done:
		d.text(HudInk.BODY, "Captured", l + 2.2 * E, mid, HudInk.WHITE)
		return
	var from := l + 2.05 * E
	var step := (w - 2.5 * E) / SlamK.PARTS
	var t := 0.62 * E
	for i in int(SlamK.PARTS):
		var k := clampf(z.done * SlamK.PARTS - i, 0.0, 1.0)
		var bw := step - 0.18 * E
		var bx := from + i * step
		d.slab(bx, mid - t / 2.0, bw, t, HudInk.DARK, 0.75)
		# A part that is finished stays, and has the colour of whoever took it.
		d.slab(bx, mid - t / 2.0, bw * k, t, HudInk.FIGHT if z.tone == HudFrame.FIGHT else HudInk.WHITE if k < 1.0 or z.tone != HudFrame.OPEN else taker)

## The rest in words, and as the last of ours how many are left against us.
func _line(x: float, y: float) -> void:
	var E := HudInk.E
	var LEAN := HudInk.LEAN
	var c := HudMarks.tone_color(f.status_tone)
	var h := 2.1 * E
	var mid := y + h / 2.0
	var duel := "1 v %d" % f.alone if f.alone > 0 else ""
	var dw := HudInk.wide(HudInk.LEAD, duel) + 1.6 * E if duel != "" else 0.0
	var tw := HudInk.wide(HudInk.BODY, f.status)
	var nw := HudInk.wide(HudInk.BOLD, f.status_time) + 0.9 * E if f.status_time != "" else 0.0
	var w := dw + 2.6 * E + tw + nw + E
	var l := x - w / 2.0
	d.slab(l, y, w, h, HudInk.NIGHT, 0.72, LEAN)
	if duel != "":
		d.slab(l, y, dw, h, HudInk.HOT, 1.0, LEAN)
		d.text(HudInk.LEAD, duel, l + dw / 2.0, mid, HudInk.DARK, 1.0, 0.5, 1.0, 0.0)
	var at := l + dw + 0.8 * E
	d.sign_(f.status_icon, at + 0.65 * E, mid, 1.3 * E, c)
	at += 1.75 * E
	d.text(HudInk.BODY, f.status, at, mid, HudInk.INK)
	if f.status_time != "":
		d.text(HudInk.BOLD, f.status_time, at + tw + 0.6 * E, mid, c)
	if f.status_part > 0.0:
		d.slab(l - 0.17 * E, y + h - 0.2 * E, w * minf(1.0, f.status_part), 0.2 * E, c, 1.0, LEAN)

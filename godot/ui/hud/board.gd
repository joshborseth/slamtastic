class_name HudBoard
extends HudPart
## The scoreboard, while its key is held: both sides with the numbers of their match, and the map with the order of the hills beside them. client/hud/board.ts.

const LINE := 2.5

var radar: HudRadar
var _age: float = 0.0

func _init(frame: HudFrame, map: HudRadar) -> void:
	super(frame, 1.0 / 60.0)
	radar = map
	radar.whole = true
	add_child(radar)

func close() -> void:
	_age = 0.0

## The columns of a mode, from left to right: what it is called, how wide, whether it is written small, and what stands in it. shared/modes.ts `modeCols`.
static func columns(mode: int) -> Array:
	var out: Array = [["Kills", 4.0, false, func(q: SlamPlayer) -> String: return str(q.kills)], ["Deaths", 4.0, false, func(q: SlamPlayer) -> String: return str(q.deaths)],
		["Assists", 4.2, false, func(q: SlamPlayer) -> String: return str(q.assists)], ["Damage", 4.6, false, func(q: SlamPlayer) -> String: return str(q.damage)]]
	match mode:
		SlamK.M_ZONE:
			out.append(["Hill", 4.2, false, func(q: SlamPlayer) -> String: return "%d:%02d" % [q.obj_a / 60, q.obj_a % 60]])
		SlamK.M_FUSE:
			out.append(["Plants", 4.0, false, func(q: SlamPlayer) -> String: return str(q.obj_a)])
			out.append(["Defuses", 4.4, false, func(q: SlamPlayer) -> String: return str(q.obj_b)])
		SlamK.M_CTRL:
			out.append(["Captures", 4.8, false, func(q: SlamPlayer) -> String: return str(q.obj_a)])
			out.append(["Stops", 4.0, false, func(q: SlamPlayer) -> String: return str(q.obj_b)])
	out.append(["Score", 4.6, false, func(q: SlamPlayer) -> String: return str(q.score)])
	out.append(["Ping", 3.6, true, Callable()])
	return out

## The seats of one side as the board lists them: by score, then by kills.
func rows(ours: bool) -> PackedInt32Array:
	var out: Array = []
	for i in SlamK.SEATS:
		if f.view.seats[i].active == 1 and (f.view.seats[i].team == f.side) == ours:
			out.append(i)
	out.sort_custom(func(a: int, b: int) -> bool:
		var p := f.view.seats[a]
		var q := f.view.seats[b]
		return p.score > q.score if p.score != q.score else p.kills > q.kills if p.kills != q.kills else a < b)
	return PackedInt32Array(out)

## The way to the server and back of somebody, in ms, or nothing where nobody says it. The view knows ours; `pings` is for when the client tells all of them.
func _ping(seat: int) -> String:
	if f.view.bots.size() > seat and f.view.bots[seat] != 0:
		return ""
	if seat == f.view.me:
		return str(f.view.ping)
	var all: Variant = f.view.get("pings")
	return str(all[seat]) if all != null and seat < all.size() else ""

func tick(dt: float, a: float = 1.0) -> void:
	super(dt, a)
	if not visible:
		radar.visible = false
		close()
		return
	var E := HudInk.E
	var aim := minf(HudInk.W - 2.0 * HudInk.X, 96.0 * E)
	var side := 33.0 * E
	var many := maxi(1, maxi(f.ours.size(), f.theirs.size()))
	var tall := 2.0 * (2.7 + many * (LINE + 0.14)) * E
	var top := maxf(HudInk.Y + 7.4 * E, minf(HudInk.H * 0.2, (HudInk.H - tall) / 2.0))
	_x = roundf(HudInk.W / 2.0 - aim / 2.0)
	_y = top
	_w = aim - side - 1.2 * E
	# The map, and below it where the match goes next.
	var lines := 2.4 + 1.75 * f.places.size() if f.m.mode == SlamK.M_ZONE else 2.4
	radar.box = Rect2(_x + _w + 1.2 * E, top + 2.4 * E, side, maxf(15.0 * E, minf(24.5 * E, tall + 0.6 * E - lines * E)))
	radar.tick(dt)

var _x: float = 0.0
var _y: float = 0.0
var _w: float = 0.0

func paint(dt: float) -> void:
	_age += dt
	d.fade = HudInk.ease_(_age / 0.12)
	var E := HudInk.E
	var y := _y
	for ours: bool in [true, false]:
		y = _side(ours, y) + 0.6 * E
	var b := radar.box
	_title(f.map.name if f.map != null else "", HudTop.mode_name(f.m.mode), b.position.x, _y, b.size.x)
	if f.m.mode == SlamK.M_ZONE:
		_rotation(b.position.x, b.end.y + 0.2 * E, b.size.x)

func _title(a: String, b: String, x: float, y: float, w: float) -> void:
	var E := HudInk.E
	d.slab(x, y, w, 2.2 * E, HudInk.NIGHT, 0.86)
	d.text(HudInk.BOLD, a, x + 0.9 * E, y + 1.1 * E, HudInk.INK, 1.0, 0.0, 1.1)
	d.text(HudInk.BODY, b, x + w - 0.9 * E, y + 1.1 * E, HudInk.SOFT, 1.0, 1.0)

## Every hill with the time until it opens, from the one that is on.
func _rotation(x: float, y: float, w: float) -> void:
	var E := HudInk.E
	var h := 1.62 * E
	var many := f.places.size()
	for i in many:
		var n := (f.hill + i) % many
		var wait := f.left + (i - 1) * SlamK.HILL
		var c := HudInk.INK if i == 0 else HudInk.HOT if i == 1 else HudInk.SOFT
		var mid := y + i * (h + 0.13 * E) + h / 2.0
		d.slab(x, mid - h / 2.0, w, h, HudInk.NIGHT, 0.86 if i < 2 else 0.66)
		d.slab(x, mid - h / 2.0, 1.9 * E, h, HudInk.NIGHT if i > 0 else HudInk.INK, 0.4 if i > 0 else 1.0)
		d.text(HudInk.BOLD, str(n + 1), x + 0.95 * E, mid, c if i > 0 else HudInk.DARK, 1.0, 0.5, 1.0, 0.85 if i > 0 else 0.0)
		d.text(HudInk.BODY, f.places[n].name, x + 2.7 * E, mid, c)
		d.text(HudInk.BOLD, "Now" if i == 0 else HudFrame.clock_of(wait), x + w - 0.9 * E, mid, c, 1.0, 1.0)

func _side(ours: bool, y: float) -> float:
	var E := HudInk.E
	var x := _x
	var w := _w
	var c := HudInk.ours if ours else HudInk.theirs
	var h := LINE * E
	var head := 2.1 * E
	var cols := columns(f.m.mode)
	var team := f.side if ours else 1 - f.side
	d.slab(x, y, w, head, HudInk.NIGHT, 0.86)
	d.slab(x, y, 5.4 * E, head, c)
	d.text(HudInk.SCORE, str(f.us if ours else f.them), x + 2.7 * E, y + head / 2.0, HudInk.WHITE, 1.0, 0.5, 0.86)
	d.text(HudInk.BOLD, f.view.team_names[team], x + 6.3 * E, y + head / 2.0, c, 1.0, 0.0, 1.1)
	var to := x + w - 0.9 * E
	for i in range(cols.size() - 1, -1, -1):
		d.text(HudInk.TINY, cols[i][0], to, y + head / 2.0, HudInk.SOFT, 1.0, 1.0)
		to -= cols[i][1] * E
	y += head + 0.14 * E
	for seat in rows(ours):
		var q := f.view.seats[seat]
		var me := seat == f.view.me
		var up := q.alive == 1
		var mid := y + h / 2.0
		d.slab(x, y, w, h, Color("2a323a") if me else HudInk.NIGHT, 0.94 if me else 0.76)
		d.slab(x, y, 0.24 * E, h, HudInk.HOT if me else c, 1.0 if up else 0.35)
		var l := x + 0.9 * E
		if not up:
			d.sign_("skull", l + 0.6 * E, mid, 1.15 * E, HudInk.SOFT, 0.9)
			l += 1.6 * E
		var nw := d.text(HudInk.BOLD, f.name_of(seat), l, mid, HudInk.HOT if me else HudInk.INK if up else HudInk.SOFT, 1.0, 0.0, 1.06)
		if f.view.bots.size() > seat and f.view.bots[seat] != 0:
			d.text(HudInk.TINY, "BOT", l + nw + 0.6 * E, mid, HudInk.SOFT, 0.9)
		var at := x + w - 0.9 * E
		for i in range(cols.size() - 1, -1, -1):
			var says: Callable = cols[i][3]
			var soft: bool = cols[i][2]
			d.text(HudInk.BODY if soft else HudInk.BOLD, says.call(q) if says.is_valid() else _ping(seat), at, mid, HudInk.SOFT if soft else HudInk.WHITE, 1.0, 1.0, 0.95 if soft else 1.06)
			at -= cols[i][1] * E
		y += h + 0.14 * E
	return y

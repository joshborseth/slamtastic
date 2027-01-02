class_name HudRadar
extends HudPart
## The place from above: the small map in its corner, turning with the player or with north up, or the whole of it beside the scoreboard. client/hud/radar.ts.
## Friends are arrows. Enemies are a red dot where they fired, which fades, and nothing else ever shows them.

## How large the small map is in steps, and a metre on it.
const WIDE := 16.4
const HIGH := 12.0
const METRE := 0.34
## For so long a shot can be seen, in seconds.
const LOUD := 1.6

## Somebody who fired, where they stood when they did.
class Shot:
	var seat: int
	var x: float
	var y: float
	var z: float
	var age: float = 0.0

## Where one of ours fell.
class Fall:
	var x: float
	var z: float
	var age: float = 0.0

## What both maps know. The small one counts the time for both.
class News:
	var shots: Array[Shot] = []
	var falls: Array[Fall] = []
	## For each seat, seconds since a friend fired and since one was hit.
	var fired: Dictionary = {}
	var hurt: Dictionary = {}
	## Where one of ours came back last.
	var home: Variant = null
	var plan: Texture2D
	var plan_of: SlamMapData

	func clear() -> void:
		shots.clear()
		falls.clear()
		fired.clear()
		hurt.clear()
		home = null

	func heard(e: SlamEvent, f: HudFrame) -> void:
		match e.kind:
			SlamK.E_SHOT:
				if e.a >= SlamK.SEATS:
					return
				var q := f.view.seats[e.a]
				if q.team == f.side:
					fired[e.a] = 0.0
					return
				var s: Shot = null
				for o in shots:
					if o.seat == e.a:
						s = o
				if s == null:
					s = Shot.new()
					s.seat = e.a
					shots.append(s)
				s.x = q.x
				s.y = q.y
				s.z = q.z
				s.age = 0.0
			SlamK.E_HIT:
				if f.team_of(e.b) == f.side:
					hurt[e.b] = 0.0
			SlamK.E_KILL:
				if f.team_of(e.b) != f.side:
					shots = shots.filter(func(o: Shot) -> bool: return o.seat != e.b)
				else:
					var n := Fall.new()
					n.x = e.x
					n.z = e.z
					falls.append(n)
			SlamK.E_SPAWN:
				if f.team_of(e.a) == f.side:
					home = Vector2(e.x, e.z)
			SlamK.E_ROUND:
				clear()

	func pass_by(dt: float) -> void:
		for s in shots:
			s.age += dt
		for q in falls:
			q.age += dt
		shots = shots.filter(func(o: Shot) -> bool: return o.age < LOUD)
		falls = falls.filter(func(o: Fall) -> bool: return o.age < 3.0)
		for k: int in fired:
			fired[k] += dt
		for k: int in hurt:
			hurt[k] += dt

var news: News
## Up is where we look, or north.
var turns: bool = true
## All of it, north up, instead of the small one.
var whole: bool = false
## Where it stands on the screen.
var box := Rect2()
var _inside: HudPart
var _over: HudPart
## Where a place of the world stands on the screen: its middle there and here, how far it is turned, and how long a metre is.
var _at := Vector2.ZERO
var _mid := Vector2.ZERO
var _turn: float = 0.0
var _m: float = 1.0

func _init(frame: HudFrame, known: News) -> void:
	# It is small, and three sheets with everybody on them: more often is not worth the time.
	super(frame, 1.0 / 60.0)
	news = known
	_inside = _Layer.new(frame, _things)
	_inside.clip_contents = true
	_inside.set_anchors_preset(Control.PRESET_TOP_LEFT)
	_over = _Layer.new(frame, _signs)
	add_child(_inside)
	add_child(_over)

class _Layer extends HudPart:
	var how: Callable
	func _init(frame: HudFrame, h: Callable) -> void:
		super(frame, 1.0 / 60.0)
		how = h
	func paint(_dt: float) -> void:
		how.call(d)

## Whom the map shows of the other side, as seats: only who has just fired.
func foes() -> PackedInt32Array:
	var out: PackedInt32Array = []
	for s in news.shots:
		if s.age < LOUD:
			out.append(s.seat)
	return out

func tick(dt: float, a: float = 1.0) -> void:
	super(dt, a)
	if not visible:
		return
	var E := HudInk.E
	if whole:
		if f.map == null:
			visible = false
			return
		var b := f.map.bounds
		_m = minf(box.size.x / b.size.x, box.size.y / b.size.y)
		_at = b.get_center()
		_turn = 0.0
		_mid = box.get_center()
	else:
		box = Rect2(HudInk.X, HudInk.Y, roundf(WIDE * E), roundf(HIGH * E))
		_m = METRE * E
		_at = Vector2(f.p.x, f.p.z) if f.p != null else f.map.bounds.get_center() if f.map != null else Vector2.ZERO
		_turn = f.p.yaw if turns and f.p != null else 0.0
		_mid = Vector2(box.get_center().x, box.position.y + box.size.y * (0.6 if turns else 0.5))
	_inside.position = box.position
	_inside.size = box.size
	_inside.d.from = box.position
	_inside.tick(dt)
	_over.tick(dt)

func _xy(x: float, z: float) -> Vector2:
	return _mid + (Vector2(x, z) - _at).rotated(_turn) * _m

func paint(_dt: float) -> void:
	var cut := 0.0 if whole else 1.1 * HudInk.E
	var b := box
	var at: PackedVector2Array = [b.position, Vector2(b.end.x - cut, b.position.y), Vector2(b.end.x, b.position.y + cut), b.end, Vector2(b.position.x + cut, b.end.y), Vector2(b.position.x, b.end.y - cut)]
	if whole:
		at = [b.position, Vector2(b.end.x, b.position.y), b.end, Vector2(b.position.x, b.end.y)]
	d.shape(at, HudInk.NIGHT, 0.9 if whole else 0.74)
	if news.plan == null or f.map == null:
		return
	# Only the map itself: whatever lies beyond its edge would be that edge, smeared.
	var size_ := HudPlan.size_of(f.map)
	var land := f.map.bounds.grow(-0.15)
	var ground: PackedVector2Array = [_xy(land.position.x, land.position.y), _xy(land.end.x, land.position.y), _xy(land.end.x, land.end.y), _xy(land.position.x, land.end.y)]
	var cuts := Geometry2D.intersect_polygons(at, ground)
	if cuts.is_empty():
		return
	at = cuts[0]
	var uv: PackedVector2Array = []
	for q in at:
		uv.append((((q - _mid) / _m).rotated(-_turn) + _at - f.map.bounds.position) * HudPlan.K / size_ + Vector2(HudPlan.RIM, HudPlan.RIM) / size_)
	# In pieces of up to four corners, for the reason at the top of ink.gd.
	for i in range(1, at.size() - 1, 2):
		if i + 2 < at.size():
			draw_primitive([at[0], at[i], at[i + 1], at[i + 2]], [Color(1, 1, 1, d.fade)], [uv[0], uv[i], uv[i + 1], uv[i + 2]], news.plan)
		else:
			draw_primitive([at[0], at[i], at[i + 1]], [Color(1, 1, 1, d.fade)], [uv[0], uv[i], uv[i + 1]], news.plan)

## What moves and what happened, cut off at the edge of the map.
func prepare() -> void:
	var E := HudInk.E
	# The ring where somebody fell grows, and a smoke is as wide as it is on this map.
	for i in 65:
		var g := (0.45 + 2.0 * i / 64.0) * E
		HudInk.ring(g - 0.1 * E, g + 0.1 * E, 4.0)
	HudInk.ring(0.0, SlamK.SMOKE_WIDE * (_m if whole else METRE * E), 4.0, 0.35 * E)

func _things(o: HudInk) -> void:
	var E := HudInk.E
	var k := 1.25 if whole else 1.0
	for q in f.places:
		if q.on > 0 or whole:
			var c := HudInk.HOT if q.on == 1 and q.tone != HudFrame.FIGHT else HudMarks.tone_color(q.tone)
			var at := _xy(q.x, q.z)
			o.quad(at.x, at.y, q.w * _m, q.d * _m, _turn, c, 1.0 if q.on > 0 else 0.6, 0.34 if q.on == 2 else 0.1, maxf(HudInk.real, 0.12 * E))
	if whole:
		_names(o)
	if news.home != null and not f.rounds:
		var at := _xy(news.home.x, news.home.y)
		o.sign_("home", at.x, at.y, 1.35 * E * k, HudInk.ours, 0.8, 0.8)
	for q in f.view.projs:
		if q.on == 1 and q.kind == SlamK.T_CLOUD:
			var at := _xy(q.x, q.z)
			o.arc(at.x, at.y, 0.0, SlamK.SMOKE_WIDE * _m, 0.0, 4.0, Color("e6ebee"), 0.72, 0.35 * E)
	for i in SlamK.SEATS:
		var q := f.view.seats[i]
		if q.active == 1 and q.alive == 1 and q.team == f.side and i != f.eyes:
			var at := _xy(q.x, q.z)
			o.cone(at.x, at.y, 2.6 * E * k, _turn - q.yaw - PI / 2.0, 0.62, HudInk.ours, 0.4)
	var me := f.p if f.eyes >= 0 and f.p != null and f.p.alive == 1 else null
	if me != null:
		var at := _xy(me.x, me.z)
		o.cone(at.x, at.y, 4.4 * E * k, _turn - me.yaw - PI / 2.0, 0.62, HudInk.INK, 0.4)
	for q in news.falls:
		var at := _xy(q.x, q.z)
		var r := 0.25 * E
		var a := 1.0 - q.age / 3.0
		for w: Array in [[0.24 * E, HudInk.NIGHT, 0.7], [0.11 * E, HudInk.ours, 1.0]]:
			o.line(at.x - r, at.y - r, at.x + r, at.y + r, w[0], w[1], a * w[2])
			o.line(at.x + r, at.y - r, at.x - r, at.y + r, w[0], w[1], a * w[2])
		# One ring, as somebody falls.
		if q.age < 0.8:
			var g := (0.45 + 2.0 * HudInk.ease_(q.age / 0.8)) * E
			o.arc(at.x, at.y, g - 0.1 * E, g + 0.1 * E, 0.0, 4.0, HudInk.ours, 1.0 - q.age / 0.8)
	for i in SlamK.SEATS:
		var q := f.view.seats[i]
		if q.active == 0 or q.alive == 0 or q.team != f.side or i == f.eyes:
			continue
		# A friend flashes white when shooting and in the colour of the enemy when hit. Whoever carries the bomb has its sign on the map already.
		var shot := maxf(0.0, 1.0 - news.fired.get(i, 9.0) / 0.45)
		var hurt := maxf(0.0, 1.0 - news.hurt.get(i, 9.0) / 0.65)
		var c := HudInk.ours.lerp(HudInk.theirs if hurt > shot else HudInk.WHITE, maxf(shot, hurt))
		var at := _xy(q.x, q.z)
		o.sign_("dart", at.x, at.y, (0.9 + 0.3 * maxf(shot, hurt)) * E * k, c, 1.0, 1.0, _turn - q.yaw)
	for s in news.shots:
		var at := _xy(s.x, s.z)
		var loud := 1.0 - s.age / LOUD
		var a := minf(1.0, loud * 1.6)
		var r := (0.36 + 0.2 * maxf(0.0, loud - 0.8)) * E * k
		o.arc(at.x, at.y, 0.0, r + 0.1 * E, 0.0, 4.0, HudInk.NIGHT, 0.7 * a)
		o.arc(at.x, at.y, 0.0, r, 0.0, 4.0, HudInk.theirs, a)
		# An arrow says higher or lower than we are.
		if me != null and absf(s.y - me.y) > 2.0:
			var up := s.y > me.y
			o.sign_("down", at.x, at.y + (-0.82 if up else 0.82) * E * k, 0.42 * E * k, HudInk.WHITE, a, 1.0, PI if up else 0.0)

## What places are called: below the sign that stands there, and below the name of a place under or over this one.
func _names(o: HudInk) -> void:
	if f.map == null:
		return
	var E := HudInk.E
	var laid: Array[Vector3] = []
	for c in f.map.calls:
		if not c.main:
			continue
		var at := _xy(c.at.x, c.at.z)
		var w := HudInk.wide(HudInk.TINY, c.name)
		for q in f.places:
			var r := _xy(q.x, q.z)
			if absf(r.x - at.x) < 3.2 * E and absf(r.y - at.y) < 1.5 * E:
				at.y = r.y + 1.7 * E
		for l in laid:
			if absf(l.x - at.x) < (l.z + w) / 2.0 and absf(l.y - at.y) < 1.05 * E:
				at.y = l.y + 1.05 * E
		laid.append(Vector3(at.x, at.y, w))
		o.text(HudInk.TINY, c.name, at.x, at.y, HudInk.INK, 0.85, 0.5)

## Where something stands, or the nearest place on the edge.
func _near(x: float, z: float) -> Vector2:
	var r := 1.05 * HudInk.E
	var at := _xy(x, z) - _mid
	var b := box.grow(-r)
	var far := maxf(at.x / (b.end.x - _mid.x) if at.x > 0.0 else at.x / (b.position.x - _mid.x), at.y / (b.end.y - _mid.y) if at.y > 0.0 else at.y / (b.position.y - _mid.y))
	return _mid + (at / far if far > 1.0 else at)

func _signs(o: HudInk) -> void:
	var E := HudInk.E
	var up := f.eyes >= 0 and f.p != null and f.p.alive == 1
	var me := _xy(f.p.x, f.p.z) if up else Vector2.INF
	if turns and not whole and f.p != null:
		var way := Vector2(sin(_turn), -cos(_turn))
		var b := box.grow(-0.7 * E)
		var r := 1.0 / maxf(absf(way.x) / (b.size.x / 2.0), -way.y / (_mid.y - b.position.y) if way.y < 0.0 else way.y / (b.end.y - _mid.y))
		o.text(HudInk.TINY, "N", _mid.x + way.x * r, _mid.y + way.y * r, HudInk.SOFT, 1.0, 0.5, 0.9, 1.0)
	# Places that count stay on the edge when they are farther away, by their number or letter. The one we stand on makes room for us.
	for q in f.places:
		if q.on > 0 or whole:
			var at := _xy(q.x, q.z) if whole else _near(q.x, q.z)
			if up and absf(at.x - me.x) < 1.2 * E and absf(at.y - me.y) < 1.3 * E:
				at.y = me.y - 1.45 * E
			_badge(o, q, at, 1.2 if whole else 1.0)
	for q in f.marks:
		if not q.area:
			var at := _xy(q.at.x, q.at.z) if whole else _near(q.at.x, q.at.z)
			o.sign_(q.icon, at.x, at.y, 1.5 * E, HudMarks.tone_color(q.tone), 1.0, 1.0)
	# We ourselves stand over every sign, or we would lose ourselves on the hill.
	if up:
		o.sign_("dart", me.x, me.y, (1.3 if whole else 1.05) * E, HudInk.WHITE, 1.0, 1.0, _turn - f.p.yaw)
	if whole:
		return
	if f.place != "":
		var w := HudInk.wide(HudInk.BOLD, f.place) + 1.5 * E
		var y := box.end.y + maxf(HudInk.real, roundf(0.11 * E))
		o.plate(box.position.x, y, w, 1.7 * E, HudInk.NIGHT, 0.74, 0.0, 0.3 * E)
		o.text(HudInk.BOLD, f.place, box.position.x + 0.65 * E, y + 0.85 * E, HudInk.INK)

## Its number or letter: on its colour while it counts, else in a frame.
func _badge(o: HudInk, q: HudFrame.Place, at: Vector2, k: float) -> void:
	var r := 0.68 * HudInk.E * k
	var c := HudInk.HOT if q.on == 1 and q.tone != HudFrame.FIGHT else HudMarks.tone_color(q.tone)
	var full := q.on == 2
	at = Vector2(HudInk.snap(at.x), HudInk.snap(at.y))
	o.slab(at.x - r, at.y - r, 2.0 * r, 2.0 * r, c if full else HudInk.DARK, 1.0 if full else 0.85)
	if not full:
		o.quad(at.x, at.y, r, r, 0.0, c if q.on > 0 else HudInk.SOFT, 1.0 if q.on > 0 else 0.7, 0.0, HudInk.px())
	o.text(HudInk.BOLD, q.label, at.x, at.y, HudInk.DARK if full else c if q.on > 0 else HudInk.INK, 1.0, 0.5, k, 0.0)

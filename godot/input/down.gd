class_name EyesDown
extends RefCounted
## The camera while we are down: pulls clear of walls and roofs to frame our body and who did it. client/match/down.ts, without what only the picture knows there
## (crates and props that no rule has, and where the ragdoll's head lies): `SlamWorld` is all it asks.

const NEAR: float = 1.6
## The most a free view and free room beside the camera can count for.
const VIEW: float = 31.0
const ROOM: float = 0.4
const SIDE: float = 0.25
const THROW: float = 1.2
const ANGLES: PackedFloat64Array = [0.0, 0.42, -0.42, 0.85, -0.85, 1.3, -1.3, 1.8, -1.8, 2.35, -2.35, PI]
const TIERS: PackedVector2Array = [Vector2(1.35, 2.55), Vector2(2.25, 3.2), Vector2(3.35, 3.85), Vector2(4.3, 3.2)]
const CONE: PackedVector2Array = [Vector2(0, 0), Vector2(0.28, 0), Vector2(-0.28, 0), Vector2(0, 0.18), Vector2(0, -0.18), Vector2(0, -0.26)]
const SIDES: PackedVector3Array = [Vector3.RIGHT, Vector3.LEFT, Vector3.BACK, Vector3.FORWARD]
## The time one frame may spend on the search, in microseconds.
const BUDGET: int = 800
const PAST: int = SlamK.THIN | SlamK.CLIP

var time := 0.0
## Across the picture, for the field of view.
var wide := 92.0

var _w: SlamWorld
var _cam: Camera3D
var _fov := 92.0
var _to := Vector3.ZERO
var _stood := Vector3.ZERO
var _via: Variant = null
var _picked := false
var _recheck := 0.0
var _feet := Vector3.ZERO
var _foe_at := Vector3.ZERO
var _foe := false
var _push := Vector3.ZERO
var _speed := Vector3.ZERO
var _roll := 0.0
var _look := Quaternion.IDENTITY

# What `_consider` weighs, and the best of it so far.
var _body_pt := Vector3.ZERO
var _foe_pt := Vector3.ZERO
var _thrown := Vector3.ZERO
var _lies := Vector3.ZERO
var _pivot := Vector3.ZERO
var _back := Vector3.ZERO
var _launch := Vector3.ZERO
var _room := 0.0
var _last := -1e9
var _next := 1000000
## The first search is over, and this is another one.
var _again := false
var _best := -1e9
var _best_at := Vector3.ZERO
var _best_via := Vector3.ZERO
var _best_round := false

## Lets go of the eyes of `cam`, which are so many degrees across. `p` is who fell, `foe` who did it or null, `push` which way the shot threw us, `fov` the player's setting.
func _init(cam: Camera3D, world: SlamWorld, p: SlamPlayer, foe: SlamPlayer, push: Vector3, yaw: float, across: float, fov: float) -> void:
	_cam = cam
	_w = world
	wide = across
	_fov = fov - 8.0
	var at := cam.position
	_speed = Vector3(p.vx, p.vy, p.vz) * 0.25
	_push = Vector3(push.x, 0.0, push.z)
	_push = _push.normalized() if _push.length_squared() > 1e-4 else Vector3(sin(yaw), 0.0, cos(yaw))
	_roll = clampf((push.x * cos(yaw) - push.z * sin(yaw)) * -0.06, -0.1, 0.1)
	_look = cam.quaternion
	var fl := _floor(at)
	_feet = Vector3(at.x, maxf(fl, at.y - 1.66) if fl > -900.0 else at.y - 1.5, at.z)
	_foe = foe != null
	if _foe:
		_foe_at = Vector3(foe.x, foe.y, foe.z)

## Where the camera goes.
func place() -> Vector3:
	return _to

## How far it is to the next wall along `dir`, or 1e9 for none within `most`.
func _cast(from: Vector3, dir: Vector3, most: float) -> float:
	if _w == null:
		return 1e9
	var h := SlamWorld.cast(_w, from.x, from.y, from.z, dir.x, dir.y, dir.z, most, PAST)
	return h.t if h.hit != 0 else 1e9

func _open(from: Vector3, dir: Vector3, most: float) -> float:
	return maxf(0.0, minf(most, _cast(from, dir, most)))

## The floor below a place, never from above a roof or a ledge.
func _floor(at: Vector3) -> float:
	var d := _cast(at + Vector3.UP * 0.08, Vector3.DOWN, 8.0)
	return at.y + 0.08 - d if d < 8.0 else -999.0

func _clear(a: Vector3, b: Vector3, pad: float = 0.3) -> bool:
	var w := b - a
	var l := w.length()
	return l < 0.05 or _open(a, w / l, l) > l - pad

## A look that frames both our body and whoever did it.
func _aim(cam: Vector3, body: Vector3, foe: Vector3) -> Vector3:
	var b := body - cam
	b = b.normalized() if b.length_squared() > 1e-4 else Vector3.DOWN
	if not _foe or (foe - cam).length_squared() < 1e-4:
		return b
	var k := (foe - cam).normalized()
	var dot := clampf(b.dot(k), -1.0, 1.0)
	# Favour the killer slightly while keeping our body in the lower foreground whenever both fit.
	var want := 0.56 if dot > 0.65 else (lerpf(0.66, 0.56, (dot - 0.3) / 0.35) if dot > 0.3 else lerpf(0.84, 0.66, clampf((dot + 0.4) / 0.7, 0.0, 1.0)))
	# But never so far that our body leaves the picture: less room above and below than at the sides.
	var off := sqrt(1.0 - dot * dot)
	var flat := minf(1.0, Vector2(k.x - b.x * dot, k.z - b.z * dot).length() / off) if off > 1e-3 else 0.0
	var room := tan(ROOM + SIDE * pow(flat, 4.0))
	var out := b.lerp(k, minf(want, room / maxf(1e-3, off + room * (1.0 - dot))))
	return out.normalized() if out.length_squared() > 1e-4 else k

static func _right(fwd: Vector3) -> Vector3:
	var r := fwd.cross(Vector3.UP)
	return r.normalized() if r.length_squared() > 1e-4 else Vector3.RIGHT

## Six rays into the picture, one of them low for roofs right below the lens: (the middle one, the shortest, how many are blocked).
func _cone(at: Vector3, fwd: Vector3) -> Vector3:
	var right := _right(fwd)
	var up := right.cross(fwd).normalized()
	var out := Vector3(4.5, 4.5, 0.0)
	for i in CONE.size():
		var d := _open(at, (fwd + right * CONE[i].x + up * CONE[i].y).normalized(), 4.5)
		if i == 0:
			out.x = d
		out.y = minf(out.y, d)
		if d < NEAR:
			out.z += 1.0
	return out

## Whether a point lies comfortably inside a 16:9 picture from `at` along `fwd`.
func _shown(at: Vector3, fwd: Vector3, point: Vector3) -> bool:
	var right := _right(fwd)
	var up := right.cross(fwd).normalized()
	var v := point - at
	var z := v.dot(fwd)
	if z <= 0.35:
		return false
	var high := tan(deg_to_rad(Eyes.upright(_fov)) / 2.0)
	return absf(v.dot(right) / z) < high * 16.0 / 9.0 * 0.86 and absf(v.dot(up) / z) < high * 0.86

## Begins to search behind, beside and above the body for a free place that shows it and whoever did it.
func _pick(body: Vector3) -> void:
	_lies = body
	_room = _cast(body + Vector3.UP * 0.35, Vector3.UP, 6.0)
	_pivot = body + Vector3.UP * minf(1.25, maxf(0.45, _room - 0.35))
	_back = Vector3(body.x - _foe_pt.x, 0.0, body.z - _foe_pt.z) if _foe else Vector3.ZERO
	_back = _back.normalized() if _back.length_squared() > 1e-3 else _push
	# How far the shot will still throw the body. The camera goes along, so a place has to be good there too.
	_thrown = Vector3.ZERO
	if not _picked and _foe:
		_thrown = _push * maxf(0.0, minf(THROW, _cast(body + Vector3.UP * 0.4, _push, THROW + 0.4) - 0.4))
	_best = -1e9
	_last = -1e9
	_next = 0
	if not _picked:
		_to = _pivot + Vector3.UP * 0.5
		_via = null
		_stood = body

## Goes on with that for a moment, so that nobody's picture stands still in the frame they fall in. The original does it all at once, which takes ten times as long here.
## The first time the camera already goes to the best place so far; later it waits until all are known.
func _search() -> void:
	var until := Time.get_ticks_usec() + BUDGET
	var all := TIERS.size() * ANGLES.size()
	while _next < all and Time.get_ticks_usec() < until:
		var tier := TIERS[_next / ANGLES.size()]
		var n := _next % ANGLES.size()
		if n == 0:
			var y := _lies.y + minf(tier.x, maxf(0.75, _room - 0.4))
			if y - _last < 0.4:
				_next += ANGLES.size()
				continue
			_last = y
			_launch = Vector3(_lies.x, y, _lies.z)
			var up := y - _pivot.y
			if up > 0.05:
				var free_up := _open(_pivot, Vector3.UP, up + 0.3) - 0.3
				if free_up < up:
					_launch.y = _pivot.y + maxf(0.0, free_up)
		_next += 1
		var dir := _back.rotated(Vector3.UP, ANGLES[n])
		var free := minf(tier.y, _open(_launch, dir, tier.y + 0.48) - 0.48)
		if free < 0.85:
			continue
		_consider(_launch + dir * free, _launch, ANGLES[n], tier.x)
		if free > 2.4:
			_consider(_launch + dir * free * 0.62, _launch, ANGLES[n], tier.x)
	if _next < all and _again:
		return
	if _best > -1e8:
		_to = _best_at
		_via = _best_via if _best_round else null
	elif _next >= all:
		_to = _pivot + Vector3.UP * 0.5
		_via = null
	_stood = _lies
	if _next >= all:
		_again = true

func _consider(p: Vector3, via: Vector3, a: float, rise: float) -> void:
	# Clear of side walls, floor and ceiling without ever stepping onto a roof overhead.
	for s in SIDES:
		var d := _cast(p, s, 0.42)
		if d < 0.42:
			p += s * (d - 0.42)
	var fl := _floor(p)
	var low := fl + 0.6 if fl > -900.0 else -99.0
	p.y = maxf(p.y, low)
	var ceiling := _cast(p, Vector3.UP, 1.0)
	if ceiling < 0.35:
		p.y -= 0.35 - ceiling
	if p.y < low - 0.05:
		return
	var fwd := _aim(p, _body_pt, _foe_pt)
	# What costs nothing is counted first, then what decides most. A place that cannot win any more is given up at once: all this happens in the one picture somebody falls in.
	var far := p.distance_to(_body_pt)
	var body_in := _shown(p, fwd, _body_pt)
	var foe_in := _foe and _shown(p, fwd, _foe_pt)
	var flat := Vector2(p.x - _body_pt.x, p.z - _body_pt.z).length()
	var score := (12.0 if body_in else 0.0) + (28.0 if foe_in else 0.0) - absf(a) * 1.3 - maxf(0.0, rise - 1.9) * 1.6
	# Never low over a roof or a container above where our body lies.
	if fl > _lies.y + 0.9 and p.y - fl < 1.35:
		score -= 35.0
	if flat < 1.1:
		score -= (1.1 - flat) * 28.0
	var both := 24.0 if body_in and foe_in else 0.0
	var foe := 38.0 if _foe else 0.0
	if score + 35.0 + foe + both + VIEW <= _best or not _clear(via, p, 0.25):
		return
	score += 30.0 + (5.0 if far >= 1.4 and far <= 4.8 else 0.0) + both if far > 0.45 and _clear(p, _body_pt, 0.35) else -85.0
	if score + foe + VIEW <= _best:
		return
	if _foe:
		var to := _foe_pt - p
		var l := to.length()
		var hit := l if l < 0.4 else _open(p, to / l, l)
		score += 38.0 if l < 0.5 or hit > l - 0.55 else minf(hit / maxf(l, 1.0), 1.0) * 12.0
		if score + VIEW <= _best:
			return
	if _thrown.length_squared() > 0.01:
		var later := p + _thrown
		var lies := _body_pt + _thrown
		if not (_clear(p, later, 0.02) and _clear(later, lies, 0.35)) or (_foe and not _shown(later, _aim(later, lies, _foe_pt), _foe_pt)):
			score -= 25.0
	var c := _cone(p, fwd)
	score += -140.0 - (NEAR - c.x) * 90.0 if c.x < NEAR else minf(c.x, 4.0) * 3.0
	score += -35.0 * c.z - (NEAR - c.y) * 45.0 if c.y < NEAR else minf(c.y, 3.0) * 4.5
	var beside := 0.9
	for s in SIDES:
		beside = minf(beside, _cast(p, s, 0.9))
	score += -40.0 if beside < 0.35 else beside * 3.0
	var direct := _clear(_cam.position, p, 0.28)
	if direct:
		score += 2.5
	if score > _best:
		_best = score
		_best_at = p
		_best_via = via
		_best_round = not direct

## Clear of floor, ceiling and walls on the way.
func _safe(from: Vector3, at: Vector3) -> Vector3:
	var out := at - from
	var l := out.length()
	if l > 1e-3:
		var free := _open(from, out / l, l + 0.32) - 0.32
		if free < l:
			at = from + out / l * maxf(0.0, free)
	for s in SIDES:
		var d := _cast(at, s, 0.36)
		if d < 0.36:
			at += s * (d - 0.36)
	var fl := _floor(at)
	var low := fl + 0.55 if fl > -900.0 else -99.0
	at.y = maxf(at.y, low)
	var ceiling := _cast(at, Vector3.UP, 1.0)
	if ceiling < 0.32:
		at.y = maxf(low, at.y - (0.32 - ceiling))
	return at

## One frame. `body` is where our body lies, if somebody knows it (a place on the floor), else null; `foe` is who did it, as they are now, or null.
func frame(dt: float, body: Variant, foe: SlamPlayer) -> void:
	time += dt
	# Out of the sight we may have looked through, to a little closer than usual.
	wide = lerpf(wide, _fov, EyesFeel.part(dt, 9.0))
	var at: Vector3 = body if body != null else _feet
	if _foe and foe != null and foe.alive == 1:
		_foe_at = Vector3(foe.x, foe.y, foe.z)
	_body_pt = at + Vector3.UP * 0.5
	_foe_pt = _foe_at + Vector3.UP * 1.2
	if not _picked:
		_pick(at)
		_picked = true
		_search()
		var pull: Vector3 = (_via if _via != null else _to) - _cam.position
		var l := pull.length()
		_speed = pull / l * (minf(6.0, l * 2.2) + maxf(0.0, _speed.dot(pull / l))) if l > 0.1 else Vector3.ZERO
	elif _next < TIERS.size() * ANGLES.size():
		_search()
	elif _recheck > 0.0:
		_recheck -= dt
	elif time > 0.28:
		# Again if a wall came too close before the lens, or our body slid out of the picture or behind something.
		var f := _aim(_cam.position, _body_pt, _foe_pt)
		if _cone(_cam.position, f).x < NEAR or not _shown(_cam.position, f, _body_pt) or not _clear(_cam.position, _body_pt, 0.35):
			_pick(at)
			_recheck = 0.3
	# The shot throws our body away from whoever fired it, and so towards the camera behind it: the camera makes room as far as the body goes.
	var goal := _to + Vector3(at.x - _stood.x, minf(0.0, at.y - _stood.y + 1.2), at.z - _stood.z)
	if _via != null and (_cam.position.distance_to(_via) < 0.45 or _clear(_cam.position, goal, 0.25)):
		_via = null
	var was := _cam.position
	_cam.position = _safe(was, _glide(was, _via if _via != null else goal, dt))
	var fwd := _aim(_cam.position, _body_pt, _foe_pt)
	if absf(fwd.y) < 0.9999:
		_look = _look.slerp(Basis.looking_at(fwd).get_rotation_quaternion(), EyesFeel.part(dt, 18.0))
	# On a long way round the shortest turn leans. Only the hit may tilt the picture.
	var e := _look.get_euler(EULER_ORDER_YXZ)
	_look = Quaternion.from_euler(Vector3(e.x, e.y, 0.0))
	_cam.rotation = Vector3(e.x, e.y, _roll * smoothstep(0.0, 1.0, time / 0.1) * exp(-time * 5.0))

## Towards `to` without a jerk, however far it has to go.
func _glide(p: Vector3, to: Vector3, dt: float) -> Vector3:
	const K := 11.0
	var left := minf(dt, 0.1)
	while left > 0.0:
		var h := minf(left, 0.008)
		_speed = (_speed + (to - p) * K * K * h) * exp(-2.0 * K * h)
		p += _speed * h
		left -= 0.008
	return p

class_name Eyes
extends Camera3D
## The camera: at the eyes of `view.eyes`, turned by where they look plus the kick of the gun, because that is where the shots go. client/match/eyes.ts, pov.ts and down.ts.
##
## Each frame it does one of three things:
##   - `view.eyes` is my own seat and I am up: my eyes, with the yaw and pitch the `Pilot` has right now, so looking around has no delay. Without a pilot, those of the seat.
##   - `view.eyes` is somebody else who is up: their eyes, with the small steps in which their head arrives taken out.
##   - anything else, and I have fallen: looks at my body and at who did it. Otherwise it stays where it is.
## The client sets `view.eyes = eyes.choose()` before it fills the seats: that is the original's rule of whose eyes to take, and it lets the player switch.
## The hands read `feel.beat` (the stride) and `ads`, and whoever wants a real place for the body of the fallen sets `body_of`.

## Seconds of looking back before we join a mate, where there is no coming back.
const LOOK: float = 2.6
## Settings count a field of view across a 16:9 picture, whatever the screen: a wider one shows more at the sides.
const WIDE: float = 16.0 / 9.0

var view: MatchView
var feel := EyesFeel.new()
## How hard the ground trembles, 0 to 1. Blasts set it here by themselves.
var quaking: float = 0.0
## Returns where the body of a seat lies, as a Vector3 on the floor: `func(seat: int) -> Variant`. Without it the camera looks at where they fell.
var body_of: Callable

var _ways := PilotWays.new()
var _down: EyesDown = null
var _whose := -1         # whose body the picture shows then
var _by := -1            # who did it, with which push, and how long ago that was told
var _push := Vector3.ZERO
var _told := 9.0
var _seat := -1          # whose eyes these were in the last frame
var _yaw := 0.0
var _pitch := 0.0
var _across := 100.0
var _watch := -1
var _up_before := false

func _init() -> void:
	near = 0.06
	far = 900.0
	keep_aspect = Camera3D.KEEP_HEIGHT

func _ready() -> void:
	_read()
	PilotWays.listen(func(_key: Variant = null) -> void: _read())
	_wide(_ways.fov)

func _read() -> void:
	_ways.read()

func attach(to: MatchView) -> void:
	if view != null:
		view.happened.disconnect(_happened)
		view.began.disconnect(_anew)
	view = to
	view.happened.connect(_happened)
	view.began.connect(_anew)
	_anew()
	make_current()

func _anew() -> void:
	_down = null
	_by = -1
	_told = 9.0
	_seat = -1
	_watch = -1
	_up_before = false
	quaking = 0.0
	feel.still()

## From bottom to top, for so many degrees across, and `zoom` times closer.
static func upright(across: float, zoom: float = 1.0) -> float:
	return rad_to_deg(2.0 * atan(tan(deg_to_rad(across) / 2.0) / WIDE / zoom))

func _wide(across: float, zoom: float = 1.0) -> void:
	_across = across
	fov = clampf(upright(across, zoom), 1.0, 170.0)

## Whose eyes the camera should have now, for `view.eyes`: my own while I am up, nobody's for a moment after I fell, and then a team mate's where there is no coming back
## before the next round. Whoever is down goes on to the next one with `Pilot.watched`.
func choose() -> int:
	if view == null or view.me < 0:
		return -1
	if view.mine().alive == 1:
		_watch = -1
		return view.me
	# The picture is still to go down with us.
	if _up_before:
		return -1
	if view.m.mode != SlamK.M_FUSE or (view.m.phase != 3 and _down != null and _down.time <= LOOK and _watch < 0):
		return -1
	var mates: PackedInt32Array = []
	for i in SlamK.SEATS:
		var o := view.seats[i]
		if i != view.me and o.active == 1 and o.alive == 1 and o.team == view.mine().team:
			mates.append(i)
	if mates.is_empty() or (view.m.phase == 3 and _watch < 0):
		_watch = -1
		return -1
	var step := Pilot.now.watched() if Pilot.now != null else 0
	var at := mates.find(_watch)
	_watch = mates[0] if at < 0 else mates[posmod(at + step, mates.size())]
	return _watch

func _process(dt: float) -> void:
	if view == null:
		return
	quaking *= exp(-dt * 5.0)
	_told += dt
	var i := view.eyes
	var p: SlamPlayer = view.seats[i] if i >= 0 and i < view.seats.size() else null
	if p != null and p.alive == 1:
		_out_of(dt, i, p)
		return
	# The news of it and the body that is down need not come in the same frame.
	if _down == null and view.me >= 0 and _up_before and view.mine().alive == 0:
		_fall(view.me, _by if _told < 1.0 else -1, _push if _told < 1.0 else Vector3.ZERO)
	_up_before = view.me >= 0 and view.mine().alive == 1
	# Whoever we watched has left the match: back to where we fell.
	if _down != null and _seat >= 0 and _seat != _whose:
		position = _down.place()
	_seat = -1
	if _down != null:
		var body: Variant = body_of.call(_whose) if body_of.is_valid() else null
		_down.frame(dt, body, view.seats[_by] if _by >= 0 else null)
		_wide(_down.wide)

func _out_of(dt: float, i: int, p: SlamPlayer) -> void:
	var own := i == view.me
	if i != _seat:
		feel.still()
		_yaw = p.yaw
		_pitch = p.pitch
		_seat = i
	if own:
		_down = null
		_up_before = true
		if Pilot.now != null:
			_yaw = Pilot.now.yaw
			_pitch = Pilot.now.pitch
		else:
			_yaw = p.yaw
			_pitch = p.pitch
	else:
		if _down != null:
			_down.time += dt
		# Heard over the wire the head turns in small steps. This takes them out without falling behind the aim.
		_yaw = lerp_angle(_yaw, p.yaw, EyesFeel.part(dt, 45.0))
		_pitch = lerpf(_pitch, p.pitch, EyesFeel.part(dt, 32.0))
	feel.step(dt, p, quaking, _ways.bob, _ways.shake)
	feel.see(self, p, _yaw + p.kick_y, _pitch + p.kick_p)
	_wide(_ways.fov + feel.fov, lerpf(1.0, p.gun().zoom, smoothstep(0.0, 1.0, p.ads)))

## Where in the picture the shots go, from -1 to 1 both ways with y up: the crosshair belongs there. The head nods and trembles, the gun does not follow it.
func spot() -> Vector2:
	if view == null or _seat < 0:
		return Vector2.ZERO
	var p := view.seats[_seat]
	var y := _yaw + p.kick_y
	var x := _pitch + p.kick_p
	var seen := Vector3(-sin(y) * cos(x), sin(x), -cos(y) * cos(x)) * quaternion
	var size := get_viewport().get_visible_rect().size
	var k := 1.0 / (tan(deg_to_rad(fov) / 2.0) * maxf(0.1, -seen.z))
	return Vector2(seen.x * k / (size.x / size.y), seen.y * k)

## `who` fell, whose eyes these were, by the hand of seat `by`, or nobody's with -1.
func _fall(who: int, by: int, push: Vector3) -> void:
	_whose = who
	_by = by if by != who and by >= 0 and by < SlamK.SEATS else -1
	var across := rad_to_deg(2.0 * atan(tan(deg_to_rad(fov) / 2.0) * WIDE))
	_down = EyesDown.new(self, view.map.world if view.map != null else null, view.seats[who], view.seats[_by] if _by >= 0 else null, push, _yaw, across, _ways.fov)

func _quake(at: Vector3, much: float) -> void:
	quaking = maxf(quaking, minf(1.0, much / maxf(1.0, global_position.distance_to(at))))

func _happened(e: SlamEvent) -> void:
	var at := Vector3(e.x, e.y, e.z)
	match e.kind:
		SlamK.E_BLAST:
			_quake(at, 7.0)
			return
		SlamK.E_POP:
			if e.b == SlamK.STUN: _quake(at, 3.0)
			return
		SlamK.E_BOOM:
			quaking = 1.0
			return
		SlamK.E_DAZE:
			if e.b == _seat: quaking = maxf(quaking, 0.35)
			return
		SlamK.E_KILL:
			var mine := e.b == view.me and view.me >= 0
			if mine or (e.b == _seat and _seat >= 0):
				var by := view.seats[e.a] if e.a < SlamK.SEATS and e.a != e.b else null
				# As hard as a round throws somebody: client/match/news.ts `PUSH`.
				var away := Vector3(at.x - by.x, 0.0, at.z - by.z).normalized() * 3.0 if by != null else Vector3.ZERO
				if mine:
					_by = e.a if by != null else -1
					_push = away
					_told = 0.0
				else:
					# The one we watched fell. If nobody else is left to look out of, the picture shows them and who did it.
					_fall(e.b, e.a, away)
					_down.time = LOOK + 0.01
					_seat = -1
			elif e.a == view.me and _seat == view.me and view.me >= 0 and not view.friend(e.b):
				feel.punch()
			return
		SlamK.E_HIT:
			if e.b == _seat and _seat >= 0 and (_seat == view.me or e.ny != 1.0):
				var side := 0.0
				if e.a != e.b and e.a < SlamK.SEATS:
					var from := view.seats[e.a]
					var p := view.seats[_seat]
					side = sin(atan2(p.x - from.x, p.z - from.z) - _yaw)
				feel.struck(side, clampf(e.v / 60.0, 0.15, 0.8))
			return
	if e.a != _seat or _seat < 0:
		return
	var me := view.seats[_seat]
	match e.kind:
		SlamK.E_SHOT:
			feel.fired(me)
			if e.b == SlamK.VERDICT and _seat == view.me: quaking = maxf(quaking, 0.3 - me.ads * 0.1)
		SlamK.E_JUMP: feel.hop()
		SlamK.E_LAND: feel.landed(e.v / 10.0)
		SlamK.E_SLIDE: feel.slid(me.vx * cos(_yaw) - me.vz * sin(_yaw))
		SlamK.E_CANCEL:
			if e.v != 2: feel.cancelled()
		SlamK.E_MELEE: feel.swung()

class_name SoldierFeet
extends RefCounted
## Keeps the feet of a soldier where they came down. The browser's feet.ts, laid over clips: the clip says what a stride looks like, this says where in the world a foot stands.
##
## A foot is down for the part of the stride in which its clip has it on the ground (`beats`, which make_clips.gd reads out of the clips). For that long it stays at one spot of the world, whatever the body
## does meanwhile. Through the air it goes back to where the clip has it, and comes down on the ground that is really there: on ramps, stairs and the edges of things.
## Whoever stands has both feet down, and takes a step when they are too far from where they belong.
##
## Everything here is in the world. Brace asks it once a frame, after the clips are mixed and before it bends the legs.

## How high the ball of a foot is while the sole lies flat.
const FLAT: float = 0.006
## So far from where the stride has it a foot that stands lets go and takes a quick step.
const ASTRAY: float = 0.34
## The same for somebody who stands, in metres and in turn, and from how far on they do not wait for the other foot.
const OFF: float = 0.13
const TURNED: float = 0.6
const FAR: float = 0.45
## How far up and down from where somebody stands a foot looks for ground.
const UP: float = 0.5
const DEEP: float = 0.5
## How far the toes reach beyond the ball.
const TOES: float = 0.08
## A foot goes at least so high over the ground on its way, however small the step.
const CLEARS: float = 0.04
## How much sooner it rises than it goes ahead, up a step.
const UPHILL: float = 2.2
## Where there is a hole between two treads, the foot goes to the one before or behind it, no further off than this.
const BESIDE: Array[float] = [0.09, -0.09, 0.17, -0.17]

enum { HANGS, STANDS, WALKS }

class Foot:
	var down: bool = false
	## The ball of it, and which way the soldier looked when it came down.
	var at := Vector3.ZERO
	var yaw: float = 0.0
	## How the ground under it is tilted.
	var tilt := Quaternion.IDENTITY
	## On its way: how far from the clip it was when it left, how high the ground was there and is where it will land.
	var off := Vector2.ZERO
	var turn: float = 0.0
	var lean := Quaternion.IDENTITY
	var low: float = 0.0
	var to: float = 0.0
	var to_lean := Quaternion.IDENTITY
	## Where it left the ground and where it will meet it. `to` follows `high`, which may change on the way.
	var from := Vector2.ZERO
	var goal := Vector2.ZERO
	var high: float = 0.0
	## How far on its way: by the stride, from `first` on, or by the clock, in `long` seconds.
	var k: float = 1.0
	var first: float = 0.0
	var long: float = 0.0
	var asked: int = 0
	## Where the clip had it when it last came down, seen from the soldier: the next time will be much the same.
	var lands := Vector3.ZERO

var feet: Array[Foot] = [Foot.new(), Foot.new()]
## Goes up by one each time a foot comes down.
var steps: int = 0
## The ground, if somebody has told us.
var world: SlamWorld

var _mode: int = -1
var _high: float = 0.0
var _rate: float = 0.0

func reset() -> void:
	_mode = -1

## Looks for the ground at a place near `y`, for `f` to stand on there: how high it is and how it is tilted. Level with `y` where there is none within a step.
func _ground(x: float, y: float, z: float, f: Foot, way := Vector2.ZERO) -> void:
	f.high = y
	f.to_lean = Quaternion.IDENTITY
	f.goal = Vector2(x, z)
	if world == null:
		return
	var h := world._cast(x, y + UP, z, 0.0, -1.0, 0.0, UP + DEEP, 0)
	if h.t <= 0.02 or h.t >= UP + DEEP:
		return
	f.high = y + UP - h.t
	if h.ny < 0.995 and h.ny > 0.6:
		f.to_lean = Quaternion(Vector3.UP, Vector3(h.nx, h.ny, h.nz))
		# Under the treads of a stair lies the slope that bodies walk on. It shows between them.
		if way != Vector2.ZERO:
			var up := Vector2(-h.nx, -h.nz).normalized()
			for d in BESIDE:
				var g := world._cast(x + up.x * d, y + UP, z + up.y * d, 0.0, -1.0, 0.0, UP + DEEP, 0)
				var high := y + UP - g.t
				if g.ny > 0.995 and g.t > 0.02 and absf(high - f.high) < 0.3:
					f.high = high
					f.to_lean = Quaternion.IDENTITY
					f.goal += up * d
					break
	# Toes do not go through the edge of the next tread.
	if way != Vector2.ZERO and f.to_lean == Quaternion.IDENTITY and absf(_rate) > 0.3:
		var on := way.normalized() * TOES
		var g := world._cast(f.goal.x + on.x, f.high + UP, f.goal.y + on.y, 0.0, -1.0, 0.0, UP, 0)
		if g.t > 0.02 and g.t < UP - 0.05 and g.ny > 0.995:
			f.goal -= on

## One frame. `mode` is one of the three above. `home` is where the soldier stands, `yaw` where they look, `going` how fast they go over the ground, all in the world.
## `ball` is where the clip has the balls of the feet, seen from the soldier. `beat` says for the right and the left when they come down and go up, in parts of a stride; `phase` where the stride is,
## and `cycle` how many seconds a whole one takes.
func frame(mode: int, dt: float, home: Vector3, yaw: float, going: Vector3, ball: Array[Vector3], beat: Vector4, phase: float, cycle: float) -> void:
	var was := _mode
	_mode = mode
	_rate = 0.0 if was < 0 or dt <= 0.0 else lerpf(_rate, clampf((home.y - _high) / dt, -7.0, 7.0), 1.0 - exp(-dt * 12.0))
	_high = home.y
	var facing := Basis(Vector3.UP, yaw)
	for i in 2:
		var f := feet[i]
		var spot := home + facing * ball[i]
		var lift := maxf(ball[i].y - FLAT, 0.0)
		if was < 0:
			f.at = spot
			f.yaw = yaw
			f.long = 0.0
			f.k = 1.0
			f.first = 0.0
			f.off = Vector2.ZERO
			f.turn = 0.0
			f.lands = Vector3(ball[i].x, 0.0, 0.0)
			_ground(spot.x, home.y, spot.z, f)
			f.to = f.high
			f.low = f.to
			f.from = f.goal
			f.tilt = f.to_lean
			f.lean = f.to_lean
		if mode == HANGS:
			# What is left of where it stood goes by.
			if was != HANGS:
				_lift(f, spot, yaw, 0.12)
			f.down = false
			f.k = minf(f.k + dt / f.long, 1.0) if f.long > 0.0 else 1.0
			var k := 1.0 - smoothstep(0.0, 1.0, f.k)
			f.at = Vector3(spot.x + f.off.x * k, spot.y + (f.low - home.y) * k, spot.z + f.off.y * k)
			f.yaw = yaw + f.turn * k
			f.tilt = f.lean.slerp(Quaternion.IDENTITY, 1.0 - k)
			continue
		if was == HANGS:
			# Out of the air or a slide they come along to the very ground.
			_lift(f, spot, yaw, 0.1)
			f.low = minf(f.low, home.y)
		# How far it is through the air, or below nothing while it is down.
		var u := -1.0
		if mode == WALKS:
			var on := beat[i * 2]
			# Uphill a foot leaves sooner, or the leg would have to grow.
			var span := beat[i * 2 + 1] * (1.0 - clampf(_rate * 0.14, 0.0, 0.45))
			var rel := fposmod(phase - on, 1.0)
			if rel >= span:
				u = (rel - span) / maxf(1.0 - span, 0.05)
		var gone := Vector2(f.at.x - spot.x, f.at.z - spot.z)
		if f.down:
			if mode == WALKS:
				if u >= 0.0:
					_lift(f, spot, yaw, 0.0 if u < 0.8 else 0.08)
					f.first = u
				elif gone.length() > ASTRAY or absf(f.at.y - FLAT - home.y) > DEEP + 0.05:
					_lift(f, spot, yaw, 0.11)
			else:
				var far := gone.length()
				var turned := absf(wrapf(f.yaw - yaw, -PI, PI))
				if (feet[1 - i].down or far > FAR) and (far > OFF or turned > TURNED):
					_lift(f, spot, yaw, 0.16 if far > 0.4 or turned > 1.2 else 0.23)
			if f.down:
				# A toe that rolls over the ground goes up with its clip.
				f.at.y = move_toward(f.at.y, f.to + FLAT + lift, dt * 1.5)
				continue
		# The stride takes a foot along that went by the clock, and the clock one whose stride is over.
		if mode == WALKS and f.long > 0.0 and u >= 0.0 and u < 0.8:
			_lift(f, spot, yaw, 0.0)
			f.first = u
		elif f.long <= 0.0 and (mode == STANDS or u < 0.0 and f.k < 0.75):
			_lift(f, spot, yaw, 0.17 if mode == STANDS else 0.09)
		var left: float
		if f.long > 0.0:
			f.k = minf(f.k + dt / f.long, 1.0)
			left = (1.0 - f.k) * f.long
		else:
			f.k = 1.0 if u < 0.0 else clampf((u - f.first) / maxf(1.0 - f.first, 0.01), 0.0, 1.0)
			left = 0.0 if u < 0.0 else (1.0 - u) * (1.0 - beat[i * 2 + 1]) * cycle
		var k := f.k
		if f.asked == 0 or f.asked == 1 and k > 0.35 or f.asked == 2 and k > 0.7:
			f.asked += 1
			var there := spot if f.long > 0.0 else home + facing * f.lands
			if f.long <= 0.0 or mode == STANDS:
				there += going * left
			_ground(there.x, home.y + clampf(_rate * left, -0.5, 0.5), there.z, f, Vector2(going.x, going.z))
			if f.asked == 1:
				f.to = f.high
		f.to = lerpf(f.to, f.high, 1.0 - exp(-dt * 25.0))
		var s := smoothstep(0.0, 1.0, minf(k * 1.15, 1.0))
		var at := Vector2(spot.x, spot.z)
		if f.long > 0.0 and mode == STANDS:
			# By the clock from rest to rest: to where it belongs when the step is over.
			at = f.from.lerp(at + Vector2(going.x, going.z) * left, s)
		else:
			at += f.off * (1.0 - s)
			# In the middle of its way a foot goes as in the clip. Near the ground it goes from rest to rest: between two clips, or at half their pace, theirs would scrape.
			var free := smoothstep(0.0, 0.3, k) * (1.0 - smoothstep(0.65, 1.0, k))
			var end := f.goal if k < 0.65 else at + (f.goal - at).limit_length(0.25)
			if f.long <= 0.0:
				at = f.from.lerp(end, s).lerp(at, free)
		# Up a step it rises first and then goes ahead, and the other way round down one, or toes would go through the edge.
		var all := f.from.distance_to(f.goal)
		var done := maxf(clampf(1.0 - at.distance_to(f.goal) / all, 0.0, 1.0) if all > 0.05 else s, s * s * s)
		var d := f.to - f.low
		var over := lerpf(done, 1.0 - pow(1.0 - done, UPHILL) if d > 0.0 else pow(done, 1.7), minf(absf(d) / 0.15, 1.0))
		var high := maxf(lift, sin(k * PI) * CLEARS)
		if f.long > 0.0:
			high = maxf(lift * k, sin(k * PI) * (0.03 + 0.09 * clampf(f.off.length() / 0.4, 0.0, 1.0)))
		f.at = Vector3(at.x, f.low + d * over + FLAT + high, at.y)
		f.yaw = yaw + f.turn * (1.0 - s)
		f.tilt = f.lean.slerp(f.to_lean, s)
		if k >= 1.0:
			f.down = true
			f.long = 0.0
			f.lands = ball[i]
			if at.distance_to(f.goal) > 0.05:
				_ground(at.x, home.y, at.y, f)
			f.to = f.high
			f.low = f.to
			steps += 1

func _lift(f: Foot, spot: Vector3, yaw: float, long: float) -> void:
	f.down = false
	f.off = Vector2(f.at.x - spot.x, f.at.z - spot.z)
	f.turn = wrapf(f.yaw - yaw, -PI, PI)
	f.lean = f.tilt
	f.low = f.at.y - FLAT
	f.from = Vector2(f.at.x, f.at.z)
	f.k = 0.0
	f.first = 0.0
	f.long = long
	f.asked = 0

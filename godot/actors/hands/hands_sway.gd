class_name HandsSway
extends RefCounted
## Where the gun hangs in front of the eye: hip or sights, and everything that pushes it about. Layers on springs, so no two seconds look the same.
## client/gfx/hands/sway.ts, without water.

## The frame the hands' moves play in: place and turn in front of the eye.
var at := Vector3.ZERO
var turn := Quaternion.IDENTITY
## The turn while it is being put together: pitch, yaw, roll.
var e := Vector3.ZERO
## How far the sights are up.
var aim := 0.0
## Run, slide, and out of it.
var gait := HandsGait.new()
## How far the gun is brought up to be worked on.
var shown := 0.0
## What the head feels of it, for the camera: pitch, roll and height.
var head_pitch := 0.0
var head_roll := 0.0
var head_y := 0.0
## Where chance comes from: a number from 0 to 1. Tests put something steady here.
var luck: Callable = randf

var _x := HandsSwing.Spring.new(110, 15)
var _y := HandsSwing.Spring.new(110, 15)
var _roll := HandsSwing.Spring.new(80, 11)
var _lean := HandsSwing.Spring.new(75, 11)
var _ahead := HandsSwing.Spring.new(75, 11)
var _air := HandsSwing.Spring.new(80, 13)
var _back := HandsSwing.Snap.new()
var _up := HandsSwing.Snap.new()
var _side := HandsSwing.Snap.new()
var _twist := HandsSwing.Snap.new()
var _jar := HandsSwing.Snap.new(90)
var _reel := HandsSwing.Snap.new(70)
var _shove := HandsSwing.Spring.new(110, 14)
var _swing := HandsSwing.Spring.new(150, 13)
var _dip := HandsSwing.Spring.new(130, 13)
var _nod := HandsSwing.Spring.new(150, 17)
var _tip := HandsSwing.Spring.new(170, 17)
var _time := 0.0
var _streak := 0
var _rest := 9.0
var _sights := 0.0
var _low := 0.0
var _stun := 0.0
var _move := 0.0
var _busy := 0.0
var _fall := 0.0
var _out: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO]
var _lag: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO]

## On the way up the sights are before the eye early, and then come closer until they are there, exactly when the rules say so. On the way down they leave at once.
static func _before(a: float, falling: float) -> float:
	return lerpf(HandsSwing.ease_(a * (2.0 - a)), HandsSwing.ease_(a), falling)

## Smooth noise that never repeats soon.
static func _drift(t: float, k: float) -> float:
	return sin(t * 1.13 + k) * 0.5 + sin(t * 2.37 + k * 2.1) * 0.3 + sin(t * 4.71 + k * 3.7) * 0.2

## A shot. The gun jumps at once and is home before the next one. It wanders the way the recoil of these rules does: the same swing, to the same side, so the hand can learn it.
func fired(h: HandsGun, aimed: float, g: SlamGun) -> void:
	var k := h.kick
	var odd: float = 0.88 + luck.call() * 0.24
	var n := _streak - 4
	_streak += 1
	var way := g.drift * (0.12 if n < 0 else lerpf(sin(n * g.wave + 0.12), 1.0, g.lean))
	_rest = 0.0
	_back.hit(k.back * odd)
	_up.hit(k.up * odd)
	_side.hit(k.side * way)
	_twist.hit(k.twist * signf(way) * (odd if luck.call() < 0.75 else -odd))
	_shove.v += k.push * 17.0
	_tip.v -= signf(way) * k.back * lerpf(3.6, 2.4, aimed)

func landed(hard: float) -> void:
	var h := clampf(hard / 10.0, 0.15, 1.7)
	_dip.v -= h * 1.5
	_nod.v -= h * 0.34
	_tip.v += (luck.call() - 0.5) * h * 0.25

## The body goes with the arm that cuts, to one side or the other.
func swung(way: float) -> void:
	_tip.v += way * 0.42
	_nod.v -= 0.16
	_swing.v += way * 1.2

func hop() -> void:
	_dip.v += 0.42
	_nod.v += 0.05

## A slide begins, or is broken off. `much` is how much of the swinging the player wants to see.
func slid(much: float) -> void:
	gait.slide(lerpf(0.4, 1.0, much))

func cancelled(much: float) -> void:
	gait.cancel(lerpf(0.4, 1.0, much))

## A wound jerks the hands, from one side or the other. On the sights the gun rolls about them, so it still points where the rules say.
func struck(side: float, k: float) -> void:
	_jar.hit(k)
	_reel.hit(k * (signf(side) if absf(side) > 0.2 else (-1.0 if luck.call() < 0.5 else 1.0)))

## `busy` is how much the hands have something else to do, `show` where the gun is brought to be worked on: a place and a turn, or nothing.
func step(dt: float, s: HandsState, h: HandsGun, busy: float, show: Array) -> void:
	_time += dt
	var t := _time
	var much := s.bob
	_low += ((0.0 if s.slide else s.low) - _low) * HandsSwing.part(dt, 9.0)
	_stun += (s.stun - _stun) * HandsSwing.part(dt, 9.0)
	_busy += (busy - _busy) * HandsSwing.part(dt, 14.0)
	_move += (clampf(s.speed / 7.6, 0.0, 1.0) * (1.0 if s.ground else 0.12) * (0.0 if s.slide else 1.0) * much - _move) * HandsSwing.part(dt, 12.0)
	# The rules say how far the sights are up. Only a jump in what they say is rounded off.
	var was := _sights
	_sights += clampf(s.ads - was, -dt * 12.0, dt * 12.0)
	_fall += ((1.0 if _sights < was else 0.0) - _fall) * HandsSwing.part(dt, 30.0)
	aim = _before(_sights, _fall)
	var a := aim
	var near := HandsSwing.ease_(_sights)
	var free := 1.0 - a
	var loose := lerpf(1.0, 0.05, a)
	gait.step(dt, s, free, _busy)

	# The gun follows the eye a little late, leans into where we go, and swings on when we stop.
	var w := 1.0 / dt if dt > 0.0 else 0.0
	_x.to = clampf(s.turnX * w, -7.0, 7.0) * 0.075
	_y.to = clampf(s.turnY * w, -6.0, 6.0) * 0.07
	_roll.to = clampf(s.turnX * w, -7.0, 7.0) * 0.09
	_lean.to = clampf(s.side / 6.0, -1.0, 1.0)
	_ahead.to = clampf(s.ahead / 7.0, -1.0, 1.0)
	_air.to = 0.0 if s.ground else clampf(-s.up / 9.0, -0.8, 1.2)
	var x := _x.step(dt)
	var y := _y.step(dt)
	var roll := _roll.step(dt)
	var lean := _lean.step(dt)
	var air := _air.step(dt)
	var dip := _dip.step(dt)
	var nod := _nod.step(dt)
	var tip := _tip.step(dt)
	var swing := _swing.step(dt)
	var shove := _shove.step(dt)
	_ahead.step(dt)
	var pull := clampf(_ahead.v, -4.0, 4.0)
	var veer := clampf(_lean.v, -4.0, 4.0)
	var home: float = h.kick.home
	_rest += dt
	if _rest > home * 1.6:
		_streak = 0
	var back := _back.step(dt, home)
	var up := _up.step(dt, home)
	var side := _side.step(dt, home)
	var twist := _twist.step(dt, home * 1.15)

	var sight: Vector3 = h.at.eye
	at = Vector3(lerpf(h.hip.x, -sight.x, a), lerpf(h.hip.y, -sight.y - h.dot, a), lerpf(h.hip.z, -h.eye - sight.z, near))
	e = Vector3(h.turn.x * free, h.turn.y * free, h.turn.z * free - sin(a * PI) * 0.07)
	at.y -= sin(a * PI) * 0.01

	# Steps: the feet of the body we stand in set the beat, the gun follows a little after the head and is lowest just after a foot comes down.
	var p := s.beat - 0.5
	var m := _move
	var step_ := sin(p)
	var late := sin(p - 0.6)
	var two := sin(p * 2.0 - 0.4)
	var rise := absf(step_) - 0.6
	at.x += (step_ * 0.0105 * m + x * 0.026 + lean * 0.011 * free - veer * 0.0022) * loose
	at.y += (rise * 0.0125 * m + _drift(t, 0.0) * 0.0016 * free + y * 0.022 + dip * 0.11 + air * 0.021 - _low * 0.012) * lerpf(1.0, 0.1, a)
	at.z += (absf(late) * 0.004 * m + _low * 0.008 + absf(lean) * 0.004 + pull * 0.0045) * loose
	e.x += (-y * 0.095 + two * 0.0085 * m + dip * 0.55 + _drift(t, 2.0) * 0.004 * free - air * 0.07 + pull * 0.0075) * loose
	e.y += (-x * 0.115 + late * 0.014 * m + _drift(t, 4.0) * 0.0035 * free + veer * 0.006) * loose
	e.z += (roll * 0.13 - late * 0.022 * m - lean * 0.075 + _drift(t, 6.0) * 0.004 * free) * loose - lean * 0.022 * a + swing * 0.35 * lerpf(1.0, 0.35, a)
	# The shot: on the sights it comes straight back at the eye and hardly climbs, for the view itself climbs with the rules. The lens there makes everything larger: whoever changes the lens or `eye` has to go over these again.
	var calm: float = h.kick.calm
	at.z += back * lerpf(1.0, 0.36, a) + shove
	at.y += up * a * calm * 0.1
	e.x += up * lerpf(1.0, calm, a) + shove * 1.6 * free
	e.y += side * lerpf(1.0, 0.095, a)
	e.z += twist * lerpf(1.0, 0.55, a)

	var jar := _jar.step(dt, 0.26)
	var reel := _reel.step(dt, 0.34)
	at.z += jar * 0.02
	at.y -= jar * lerpf(0.012, 0.0024, a)
	at.x += reel * 0.012 * free
	e.z += reel * lerpf(0.12, 0.075, a)
	e.x -= jar * 0.05 * free
	e.y += reel * 0.04 * free

	e.z += _low * 0.07 * free + gait.lain * a * 0.06
	# Dazed, the hands sink and wander. The sights stay where the rules have them.
	if _stun > 0.01:
		var k := _stun * free
		at.y -= k * (0.034 + sin(t * 2.3) * 0.008)
		at.x += k * sin(t * 1.7) * 0.014
		e.x -= k * (0.1 + sin(t * 2.9) * 0.05)
		e.z += k * (0.16 + sin(t * 1.9) * 0.09)
		e.y += k * sin(t * 2.2) * 0.07

	var slow := HandsSwing.part(dt, 30.0 if show.is_empty() and (s.ads > 0.0 or s.shot < 0.25) else 11.0)
	shown += ((0.0 if show.is_empty() else 1.0) - shown) * slow
	# With the sights up a bolt is worked without losing them.
	var k_ := lerpf(1.0, shown * 0.07, a)
	for i in 2:
		_lag[i] += ((Vector3.ZERO if show.is_empty() else show[i] as Vector3) - _lag[i]) * slow
		_out[i] += (_lag[i] - _out[i]) * HandsSwing.part(dt, 24.0)
	at += _out[0] * k_
	e += _out[1] * k_
	gait.lie(self, h, free, m, s.beat, much)
	turn = Quaternion.from_euler(e)
	# On the sights the gun turns about them and not about the grip: whatever shakes it, they stay where they are.
	var about := sight * a
	at += about - turn * about
	head_pitch = nod * 0.25 + dip * 0.12
	head_roll = tip + late * 0.0022 * m
	head_y = dip * (0.95 if dip < 0.0 else 0.4)

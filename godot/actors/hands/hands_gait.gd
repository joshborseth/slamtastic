class_name HandsGait
extends RefCounted
## What the legs make of a gun: low across the body in a run, laid over in a slide, and the snap with which it is back when that is broken off. client/gfx/hands/gait.ts,
## without tactical sprint (the gun up beside the head), which these rules do not have.

## How long the gun shows itself ready after a slide is broken off, before the next run takes it up again.
const READY := 0.07

## How much we run and how much we slide, and the same slide with the sights up.
var run := 0.0
var slid := 0.0
var lain := 0.0
var _way := HandsSwing.Glide.new()
var _lay := HandsSwing.Glide.new()
var _peak := 1.0
var _wait := 0.0
var _since := 9.0
var _broke := false
## What is left of the snap: how far up, back, over and round the gun still is.
var _pop := HandsSwing.Spring.new(420, 27)
var _roll := HandsSwing.Spring.new(520, 26)
var _nose := HandsSwing.Spring.new(380, 25)
var _pull := HandsSwing.Spring.new(300, 24)

## A slide begins: the gun comes down hard and is caught.
func slide(much: float) -> void:
	_pop.v -= 0.34 * much
	_nose.v -= 1.1 * much
	_broke = false
	_since = 0.0

## It is broken off: up, level and into the shoulder at once.
func cancel(much: float) -> void:
	_wait = READY
	_broke = true
	_pop.v += 0.46 * much
	_roll.v -= 3.4 * much
	_nose.v += 1.5 * much
	_pull.v += 0.5 * much

## `free` is what the sights leave of it, `busy` how much the hands have something else to do.
func step(dt: float, s: HandsState, free: float, busy: float) -> void:
	var raw := s.sprint
	_wait = maxf(0.0, _wait - dt)
	_since += dt
	if not s.slide:
		_since = 9.0
	# Into a run in our own time, but out of it with the rules: when they let us shoot again, the gun points where we look. In a slide it is there sooner still.
	_peak = raw if raw >= 1.0 else maxf(1.0, _peak if _way.t > 0.0 else 1.0)
	var most := minf(clampf(raw / _peak, 0.0, 1.0), maxf(0.0, 1.0 - _since / 0.085) if s.slide else 1.0)
	run = _way.step(dt, most > 0.0 and _wait <= 0.0, 0.17, 0.12, most) * free * (1.0 - busy)
	lain = _lay.step(dt, s.slide, 0.1, 0.085 if _broke else 0.24)
	slid = lain * free
	_pop.step(dt)
	_roll.step(dt)
	_nose.step(dt)
	_pull.step(dt)

## Lays it all over a gun that hangs at `w.at`, turned by `w.e`. `beat` comes from the feet: from side to side, and up.
func lie(w: HandsSway, h: HandsGun, free: float, m: float, beat: float, shiver: float) -> void:
	# One can shoot in a slide, so it is added to whatever else moves the gun.
	if slid > 0.001:
		var p: Vector3 = h.lain[0]
		var q: Vector3 = h.lain[1]
		var j := slid * shiver
		w.at += Vector3(p.x - h.hip.x, p.y - h.slid - h.hip.y, p.z - h.hip.z) * slid + Vector3(sin(_since * 71.0) * 0.0011, sin(_since * 97.0) * 0.0014, 0.0) * j
		w.e += (q - h.turn) * slid + Vector3(0.0, 0.0, sin(_since * 53.0) * 0.006 * j)
	if run > 0.001:
		var p: Vector3 = h.across[0]
		var q: Vector3 = h.across[1]
		var step_ := sin(beat)
		var late := sin(beat - 0.6)
		var two := sin(beat * 2.0 - 0.4)
		var rise := absf(step_) - 0.6
		w.at = w.at.lerp(p + Vector3(step_ * 0.04, rise * 0.036, late * 0.014) * m, run)
		w.e = w.e.lerp(q + Vector3(two * 0.05, late * 0.075, -step_ * 0.08) * m, run)
	w.at.y += _pop.x * free
	w.at.z += _pull.x * free
	w.e.z += _roll.x * free
	w.e.x += _nose.x * free

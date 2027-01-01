class_name EyesFeel
extends RefCounted
## What a body does to the eye: steps, landings, slides, leans, shakes, and a field of view that breathes with speed. Used for our own eyes and for anyone we look out of.
## None of it moves the aim: the crosshair stays where the shots go while the head nods, and with the sights up, which are part of the picture, the view no longer turns at all
## and hardly sinks: the eye is where the bullets come from.
## All of it is as much as the player wants: `bob` for what swings, `shake` for what trembles. client/match/feel.ts, and the part of client/gfx/hands/sway.ts
## that the hands do to the head.

## To add to the eye: metres, radians, and degrees of view across the picture.
var y := 0.0
var pitch := 0.0
var yaw := 0.0
var roll := 0.0
var fov := 0.0
## Where the legs are in their stride, in radians: a foot comes down at every whole half turn.
var beat := 0.0

var _time := 0.0
var _wide := 0.0
var _hang := 0.0
var _leave := 0.0
var _way := 1.0
var _dazed := 0.0
## How high the eyes are, and what is left of a step or curb that was climbed at once.
var _tall := 0.0
var _stairs := 0.0
var _floor := NAN
var _knee := EyesSpring.new(135, 14)
var _nod := EyesSpring.new(105, 13)
var _tilt := EyesSpring.new(95, 12)
var _lens := EyesSpring.new(170, 17)
var _lean := EyesSpring.new(210, 25)
# What the arms do to the head: client/gfx/hands/sway.ts `head`.
var _dip := EyesSpring.new(130, 13)
var _neck := EyesSpring.new(150, 17)
var _tip := EyesSpring.new(170, 17)
var _move := 0.0
var _streak := 0
var _rest := 9.0
var _cuts := 0

## How far each gun comes back at the hand, and how long until it is home: client/gfx/hands/holds.ts.
const _KICK: Dictionary = {SlamK.RIPSAW: [0.025, 0.083], SlamK.HORNET: [0.018, 0.067], SlamK.VERDICT: [0.075, 0.42], SlamK.SIDEKICK: [0.022, 0.14]}

static func part(dt: float, rate: float) -> float:
	return 1.0 - exp(-dt * rate)

## Smooth noise that does not repeat soon, about -1 to 1.
static func _noise(t: float, k: float) -> float:
	return sin(t * 61.0 + k) * 0.5 + sin(t * 97.0 + k * 2.3) * 0.3 + sin(t * 151.0 + k * 4.1) * 0.2

func still() -> void:
	for s: EyesSpring in [_knee, _nod, _tilt, _lens, _lean, _dip, _neck, _tip]:
		s.still()
	_wide = 0.0; _hang = 0.0; _leave = 0.0; _stairs = 0.0; _tall = 0.0; _dazed = 0.0; _move = 0.0
	_streak = 0
	_rest = 9.0
	_floor = NAN

## Feet meet the floor, at so many metres a second.
func landed(speed: float) -> void:
	var h := clampf((speed - 2.0) / 9.0, 0.0, 1.6)
	_knee.v -= h * 1.9
	_nod.v -= h * 0.42
	_tilt.v += (-1.0 if randf() < 0.5 else 1.0) * h * 0.16
	_lens.v += h * 16.0
	h = clampf(speed / 10.0, 0.15, 1.7)
	_dip.v -= h * 1.5
	_neck.v -= h * 0.34
	_tip.v += (randf() - 0.5) * h * 0.25

func hop() -> void:
	_knee.v += 0.28
	_dip.v += 0.42
	_neck.v += 0.05

## Down on one hip: the head leans to the side we drift to.
func slid(side: float) -> void:
	_way = -1.0 if side > 1.2 else 1.0
	_knee.v -= 0.5
	_nod.v -= 0.1

## And up out of it: a hair too far, and there. The view stays wide for a moment, so a chain of slides does not pump it.
func cancelled() -> void:
	_knee.v += 0.42
	_nod.v += 0.13
	_lean.v -= _way * 0.34
	_hang = 0.22

## Something of ours went well: the view closes in for a blink.
func punch(k: float = 1.0) -> void:
	_lens.v -= 52.0 * k
	_nod.v += 0.05 * k

## A blow from one side, -1 left to 1 right. Only the head tips: what moves the aim comes from the rules.
func struck(side: float, k: float) -> void:
	_tilt.v += side * k * 0.75

## A shot rolls the head a hair, to the side the gun wanders to.
func fired(p: SlamPlayer) -> void:
	var g := p.gun()
	var k: Array = _KICK.get(p.gun_id(), _KICK[SlamK.RIPSAW])
	var n := _streak - 4
	_streak += 1
	_rest = 0.0
	var way := g.drift * (0.12 if n < 0 else lerpf(sin(n * g.wave + 0.12), 1.0, g.lean))
	_tip.v -= signf(way) * k[0] * lerpf(3.6, 2.4, p.ads)

## The body goes with the arm that cuts, to one side or the other.
func swung() -> void:
	_cuts += 1
	_tip.v += (-1.0 if _cuts % 2 != 0 else 1.0) * 0.42
	_neck.v -= 0.16

## One frame of the body `p`. `quaking` is how hard the ground trembles, 0 to 1. `bob` and `shake` are the settings.
func step(dt: float, p: SlamPlayer, quaking: float, bob: float, shake: float) -> void:
	_time += dt
	var t := _time
	var ads := p.ads
	var calm := 1.0 - ads * 0.88
	var free := 1.0 - ads
	var slide := p.slide_t > 0.0
	var ground := p.ground != 0
	var speed := SlamK.len2(p.vx, p.vz)
	var side := p.vx * cos(p.yaw) - p.vz * sin(p.yaw)
	var stun := clampf(p.stun_t * 2.0, 0.0, 1.0)
	if ground and not slide:
		beat = fmod(beat + dt * speed * 0.72 * PI, TAU)
	_climb(dt, p.y, ground, p.vy)
	_tall = lerpf(_tall, p.height, part(dt, lerpf(55.0, 170.0, ads))) if _tall != 0.0 and absf(p.height - _tall) < 0.7 else p.height
	_dazed += (stun - _dazed) * part(dt, 14.0 if stun > _dazed else 5.0)
	_hang = maxf(0.0, _hang - dt)
	_lean.to = _way * 0.055 if slide else clampf(-side * 0.0024, -0.018, 0.018)
	for s: EyesSpring in [_knee, _nod, _tilt, _lens, _lean, _dip, _neck, _tip]:
		s.step(dt)
	_rest += dt
	if _rest > _KICK.get(p.gun_id(), _KICK[SlamK.RIPSAW])[1] * 1.6:
		_streak = 0

	# The faster we go, the more we see. It opens quickly and closes slowly.
	var want := clampf(p.sprint, 0.0, 1.0) * 3.0 + (8.0 if slide else 0.0) + clampf((-p.vy - 7.0) / 12.0, 0.0, 1.0) * 5.0
	if want > _wide or _hang <= 0.0:
		_wide += (want - _wide) * part(dt, 9.0 if want > _wide else 4.5)
	# The sights close all of it as they come up, so the view stands still once one looks through them.
	fov = (_wide * calm + _lens.x * lerpf(1.0, 0.6, ads) + _dazed * sin(t * 2.1) * 1.5) * bob

	# Going up lifts the chin a little, dropping lowers it.
	_leave += ((0.0 if ground else clampf(p.vy / 12.0, -1.0, 1.0)) - _leave) * part(dt, 6.0)
	var walk := bob * calm * clampf(speed / 7.0, 0.0, 1.0) if ground and not slide else 0.0
	var foot := absf(sin(beat))
	var k := shake * (maxf(quaking, 0.13 * clampf(speed / 9.0, 0.0, 1.0)) if slide else quaking)
	var quake := k * k * 0.05 * (1.0 - ads * 0.6) + k * 0.0016
	var daze := _dazed * bob
	y = (foot * 0.027 - 0.014) * walk + _knee.x * bob * calm + _noise(t, 1.0) * quake * 0.25
	pitch = ((_nod.x + _leave * 0.012) * bob + sin(t * 1.9) * 0.011 * daze + _noise(t, 3.0) * quake) * free
	yaw = (sin(t * 1.3) * 0.012 * daze + _noise(t, 5.0) * quake * 0.8) * free
	roll = (_lean.x * lerpf(1.0, 0.45, ads) + _tilt.x) * bob + sin(beat) * 0.0042 * walk + sin(t * 1.55) * 0.045 * daze * lerpf(1.0, 0.3, ads) + _noise(t, 7.0) * quake * 0.9

	# The head goes with the hands.
	_move += (clampf(speed / 7.6, 0.0, 1.0) * (1.0 if ground else 0.12) * (0.0 if slide else 1.0) * bob - _move) * part(dt, 12.0)
	y += _dip.x * (0.95 if _dip.x < 0.0 else 0.4) * bob * calm
	pitch += (_neck.x * 0.25 + _dip.x * 0.12) * bob * free
	roll += (_tip.x + sin(beat - 1.1) * 0.0022 * _move) * bob * (1.0 - ads * 0.7)

## Steps and curbs are climbed at once by the rules, and smoothly by the eye. `up` is how fast the body rises by itself.
func _climb(dt: float, at: float, ground: bool, up: float) -> void:
	var rise := 0.0 if is_nan(_floor) else at - _floor
	_floor = at
	if ground and absf(rise) > 0.05 and absf(rise) < 0.6 and absf(rise) > absf(up) * dt * 2.0:
		_stairs -= rise
	_stairs *= exp(-dt * 14.0)

## Puts the camera where these eyes are: the feet at x, y, z, looking along `to_yaw` and `to_pitch`, kick included.
func see(cam: Camera3D, p: SlamPlayer, to_yaw: float, to_pitch: float) -> void:
	cam.position = Vector3(p.x, p.y + _tall - SlamK.EYE + _stairs + y, p.z)
	cam.rotation = Vector3(to_pitch + pitch, to_yaw + yaw, roll)

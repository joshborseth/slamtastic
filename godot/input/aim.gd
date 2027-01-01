class_name PilotAim
extends RefCounted
## How far the view turns: for a move of the mouse, and for a stick held somewhere. client/input/aim.ts, line for line.

## Degrees for each count of a mouse at speed 1, the scale many shooters share.
const COUNT: float = 0.022
const RAD: float = PI / 180.0
## From which zoom on a sight counts as a short scope, and as a long one. Each has its own speed.
const SHORT: float = 1.7
const LONG: float = 3.0

static func _sight(full: float, low: float, mid: float, far: float) -> float:
	return low if full < SHORT else (mid if full < LONG else far)

## What a sight does to the speed of the hand, so a move means the same with it as without. At `coef` 0 that is so right at the crosshair, further out the larger it is.
static func scale(zoom: float, coef: float, across: float) -> float:
	if coef <= 0.0:
		return 1.0 / zoom
	var up := tan(across * RAD / 2.0) * (9.0 / 16.0) * coef
	return atan(up / zoom) / atan(up)

## How much of the speed of a sight counts already. `aiming` is whether the hand asks for the sights right now.
static func _timed(w: PilotWays, ads: float, aiming: bool) -> float:
	match w.ads_timing:
		1: return 1.0 if aiming and ads > 0.0 else 0.0
		2: return 1.0 if ads > 0.995 else 0.0
	return ads

## How far the view turns for a move of the mouse by (x, y) counts, as (yaw, pitch). `ads` is how far aimed in, `zoom` how much closer that gets once it is all the way.
static func mouse_turn(w: PilotWays, x: float, y: float, ads: float, zoom: float, aiming: bool) -> Vector2:
	var t := _timed(w, ads, aiming)
	var speed := _sight(zoom, w.sens_ads, w.sens_mid, w.sens_far) * (scale(zoom, w.coef, w.fov) if w.relative else 1.0)
	var k := COUNT * RAD * w.sens * (1.0 + (speed - 1.0) * t)
	return Vector2(-x * k, -y * k * w.sens_y * (-1.0 if w.invert else 1.0))

## The way a mouse goes for one whole turn, in centimetres, and the speed that makes it so.
static func cm_per_turn(sens: float, dpi: int) -> float:
	return 360.0 / (COUNT * sens) / dpi * 2.54

static func sens_for(cm: float, dpi: int) -> float:
	return 360.0 / (COUNT * cm) / dpi * 2.54

## How far it turns with the stick, for how far the stick is past its dead zone.
static func bend(w: PilotWays, k: float) -> float:
	if w.curve == 0:
		return k
	if w.curve == 1:
		return k * k
	var b := 0.62 * pow(k, 1.25) + 0.05 * k
	return b if k < 0.5 else b + 0.33 * pow((k - 0.5) / 0.5, 1.6)

## A stick as the game takes it, both ways from -1 to 1.
static func stick(w: PilotWays, x: float, y: float, look: bool) -> Vector2:
	var l := sqrt(x * x + y * y)
	var d := w.dead if look else w.dead_move
	if l <= d:
		return Vector2.ZERO
	var k := minf(1.0, (l - d) / maxf(0.05, w.edge - d))
	var b := bend(w, k) if look else k
	return Vector2(x / l * b, y / l * b)

## How far the view turns with the stick in `dt` seconds, as (yaw, pitch). `slow` is what aim assist makes of it.
static func pad_turn(w: PilotWays, x: float, y: float, ads: float, zoom: float, dt: float, slow: float, aiming: bool) -> Vector2:
	var r := stick(w, x, y, true)
	var t := _timed(w, ads, aiming)
	var near := 1.0 + (_sight(zoom, w.pad_ads, w.pad_mid, w.pad_far) / maxf(1.0, zoom) - 1.0) * t
	# Toward the very edge of the stick the turn speeds up, but not while aiming.
	var edge := 1.0 + 0.35 * (1.0 - t) * maxf(0.0, (r.length() - 0.85) / 0.15)
	var k := RAD * 40.0 * near * dt * slow
	return Vector2(-r.x * w.pad_x * k * edge, -r.y * w.pad_y * 0.82 * k * (-1.0 if w.pad_invert else 1.0))

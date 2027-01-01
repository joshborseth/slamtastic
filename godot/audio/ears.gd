class_name SoundEars
extends RefCounted
## Where a sound comes from, made plain. client/sound/ears.ts `bend`, and in place of the browser's HRTF, which Godot does not have, what that one does to each ear:
## measured in Chromium with its own panner, per direction, over 400 to 5000 Hz. The far ear hears it later and quieter; Godot's filters cannot make it duller for one ear alone.

## Eyes are this far above the feet, and a storey begins with this much between two pairs of feet. A jump or a crouch is less.
const EYES: float = 1.66
const STOREY_A: float = 1.5
const STOREY_B: float = 2.7
## From straight ahead to the side, every 15 degrees: what the near and the far ear hear of it in dB, and by how many ms the far one is late.
const NEAR: PackedFloat32Array = [-1.9, -0.2, 0.7, 1.3, 1.5, 1.4, 1.2]
const FAR: PackedFloat32Array = [-1.9, -4.0, -5.6, -7.2, -8.5, -8.5, -8.5]
const LATE: PackedFloat32Array = [0.0, 0.17, 0.28, 0.44, 0.56, 0.68, 0.81]
## The shadow of the ears themselves for what is right behind, in dB above 3 kHz: this was in the HRTF, and comes on top of what `bend` adds.
const BEHIND: float = -3.0

## How high it seems to be, how much of its chest and its edge is added in dB, and for each ear the level in dB and the delay in ms. `side` is -1 left to 1 right.
var y: float
var body: float
var air: float
var side: float
var left: float
var right: float
var left_ms: float
var right_ms: float

static func ramp(x: float, a: float, b: float) -> float:
	return smoothstep(0.0, 1.0, (x - a) / (b - a))

static func _table(t: PackedFloat32Array, k: float) -> float:
	var f := clampf(k, 0.0, 1.0) * (t.size() - 1)
	var i := mini(t.size() - 2, int(f))
	return lerpf(t[i], t[i + 1], f - i)

## `look` is which way we look, `feet` whether it comes from the ground somebody stands on, `phones` whether each ear hears only its own side.
func hear(ear: Vector3, look: Vector3, at: Vector3, feet: bool, phones: bool) -> void:
	var x := at.x - ear.x
	var z := at.z - ear.z
	var flat := Vector2(x, z).length()
	var ahead_l := Vector2(look.x, look.z).length()
	if ahead_l < 0.0001:
		ahead_l = 1.0
	var up := at.y - ear.y + (EYES if feet else 0.0)
	var other := signf(up) * ramp(absf(up), STOREY_A, STOREY_B)
	var k := other * (1.0 - 0.4 * ramp(flat, 14.0, 36.0))
	# Right above or below there is no front. A step or two away it begins.
	var ahead := (x * look.x + z * look.z) / (ahead_l * (flat if flat > 0.0 else 1.0))
	var much := ramp(flat, 0.6, 2.5) * (1.0 - 0.5 * absf(k))
	var front := ramp(ahead, 0.05, 0.8) * much
	var back := ramp(-ahead, 0.05, 0.8) * much
	# Feet on our own floor sound level with the ears. Those on another are put further up or down than they are.
	y = ear.y + other * (absf(up) + 0.35 * flat) if feet else at.y
	# Overhead: a heel on boards, thin and sharp. Below: a thud through the floor, with nothing sharp left. Behind: the shadow of our own ears, which face the front.
	body = -9.0 * k if k > 0.0 else -7.0 * k
	air = (6.0 if k > 0.0 else 13.0) * k + 2.5 * front - 8.5 * back
	# What the browser's panner did from here on.
	var far := Vector3(x, y - ear.y, z).length()
	side = clampf((x * -look.z + z * look.x) / (ahead_l * far), -1.0, 1.0) if far > 0.05 else 0.0
	var turn := asin(absf(side)) / (PI / 2.0)
	var n: float
	var f: float
	var late := 0.0
	if phones:
		air += BEHIND * back
		n = _table(NEAR, turn)
		f = _table(FAR, turn)
		late = _table(LATE, turn)
	else:
		var a := (1.0 + turn) * PI / 4.0
		n = linear_to_db(sin(a))
		f = linear_to_db(maxf(0.01, cos(a)))
	left = n if side < 0.0 else f
	right = f if side < 0.0 else n
	left_ms = late if side > 0.0 else 0.0
	right_ms = late if side < 0.0 else 0.0

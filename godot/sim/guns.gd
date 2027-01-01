class_name SlamGuns
extends SlamK
## What each gun does: core/guns.blood. Damage falls from `near` to `far` between the two ranges.
## Four guns, as issued: no kits and no perks, so `fit` and `suit` are gone and `gun` hands out the same record every time.

static var _table: Dictionary = {}

static func _make(near: float, far: float, range_a: float, range_b: float, head: float, legs: float,
		gap: float, mag: int, reload: float, ads: float, hip: float, aimed: float,
		kick_p: float, kick_y: float, auto: int, move_by: float, out: float, zoom: float,
		raise: float, each: int, pellets: int, calm: float, drift: float, lean: float, wave: float, aim_by: float, seat: float, pierce: float) -> SlamGun:
	var g := SlamGun.new()
	g.near = near; g.far = far; g.range_a = range_a; g.range_b = range_b; g.head = head; g.legs = legs
	g.gap = gap; g.mag = mag; g.reload = reload; g.ads = ads; g.hip = hip; g.aimed = aimed
	g.kick_p = kick_p; g.kick_y = kick_y; g.auto = auto; g.move_by = move_by; g.out = out; g.zoom = zoom
	g.raise = raise; g.each = each; g.pellets = pellets; g.calm = calm; g.drift = drift; g.lean = lean; g.wave = wave; g.aim_by = aim_by; g.seat = seat; g.pierce = pierce
	return g

static func _fill() -> void:
	# Ripsaw: the anchor's rifle. Six to the body up close and seven far out, four to the head, and the steadiest of the automatic ones out there.
	_table[RIPSAW] = _make(18.0, 15.0, 26.0, 42.0, 1.4, 0.9,
		0.08, 32, 1.9, 0.24, 0.046, 0.0012,
		0.005, 0.0038, 1, 1.0, 0.175, 1.3,
		0.42, 0, 1, 0.7, -1.0, 0.0, 0.3, 0.58, 0.69, 0.25)
	# Hornet: the submachine gun. Fast hands, best from the hip, fades past a room.
	_table[HORNET] = _make(17.0, 11.2, 10.5, 21.0, 1.36, 0.9,
		0.068, 36, 1.6, 0.175, 0.029, 0.0022,
		0.0051, 0.0048, 1, 1.07, 0.115, 1.2,
		0.38, 0, 1, 0.7, 1.0, 0.18, 0.42, 0.8, 0.74, 0.12)
	# Verdict: the bolt-action. One shot above the waist, but slow to come up.
	_table[VERDICT] = _make(105.0, 105.0, 90.0, 120.0, 1.5, 0.72,
		1.15, 5, 2.6, 0.54, 0.13, 0.0,
		0.05, 0.012, 0, 0.95, 0.23, 4.2,
		0.46, 0, 1, 0.72, -1.0, 0.0, 0.32, 0.42, 0.74, 0.45)
	# Sidekick: the pistol. Quicker to draw than anything is to load.
	_table[SIDEKICK] = _make(21.0, 14.5, 12.0, 26.0, 1.4, 0.9,
		0.14, 12, 1.25, 0.12, 0.028, 0.0018,
		0.016, 0.006, 0, 1.08, 0.1, 1.15,
		0.25, 0, 1, 0.72, -1.0, 0.0, 0.32, 0.84, 0.65, 0.1)

## The gun with this number. Anything that is no gun is the Sidekick, as in the original.
static func gun(id: int) -> SlamGun:
	if _table.is_empty():
		_fill()
	return _table.get(id, _table[SIDEKICK])

static func damage_at(g: SlamGun, d: float) -> float:
	var k := cap((d - g.range_a) / (g.range_b - g.range_a), 0.0, 1.0)
	return g.near + (g.far - g.near) * k

## What a gun that a slide or a jump has thrown off adds to its cone, in radians, and what it does to the cone from the hip.
const OFF: float = 0.014
const OFF_HIP: float = 0.7

## How wide the shots of this gun go right now, in radians: what the crosshair shows.
static func cone(p: SlamPlayer, g: SlamGun) -> float:
	return g.hip * (1.0 - p.ads) * (1.0 + len2(p.vx, p.vz) * 0.05) * (1.0 + p.loose * OFF_HIP) + g.aimed + p.loose * OFF * p.ads

## Where pellet `k` of a shot goes: the aim, the kick so far, and for shots from the hip a cone.
static func aim(p: SlamPlayer, g: SlamGun, k: int) -> Vector3:
	var wide := cone(p, g)
	var turn := dice(p.seq * 2 + 1) * 3.1415927
	var out: float = absf(dice(p.seq * 2 + 77))
	if g.pellets > 1:
		turn += 6.2831855 * float(k) / float(g.pellets - 1)
		out = 0.0 if k == 0 else 0.72 + 0.28 * dice(p.seq * 2 + 5 + k * 13)
	var yaw := p.yaw + p.kick_y + cos(turn) * out * wide
	var pitch := cap(p.pitch + p.kick_p + sin(turn) * out * wide, -1.55, 1.55)
	var c := cos(pitch)
	return Vector3(-sin(yaw) * c, sin(pitch), -cos(yaw) * c)

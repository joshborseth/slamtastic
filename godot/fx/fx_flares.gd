class_name FxFlares
extends RefCounted
## Short-lived lights: flashes, blasts, sparks. The strongest few are real lamps without shadows, and everything in the air is told of them. client/gfx/fx/flares.ts.

const KNOWN := 24
const MOST := 8
## What the browser calls light, as Godot's lamps count it: both spread it over half a ball.
const AS_ENERGY := 0.318

var nodes: Array[OmniLight3D] = []
## What burns in this frame, for the shaders: place and reach, and light.
var many: int = 0
var at: PackedVector4Array
var tint: PackedVector3Array

var _p: PackedVector3Array
var _c: PackedVector3Array
var _reach: PackedFloat32Array
var _born: PackedFloat32Array
var _life: PackedFloat32Array
var _next: int = 0
var _until: float = -1.0
## The time, which the kit sets.
var now: float = 0.0
var _was: int = 0

func _init(under: Node3D) -> void:
	_p.resize(KNOWN)
	_c.resize(KNOWN)
	_reach.resize(KNOWN)
	_born.resize(KNOWN)
	_born.fill(-99.0)
	_life.resize(KNOWN)
	at.resize(MOST)
	tint.resize(MOST)
	for i in MOST:
		var l := OmniLight3D.new()
		l.name = "Flare%d" % i
		l.visible = false
		l.shadow_enabled = false
		l.light_bake_mode = Light3D.BAKE_DISABLED
		# A blast is no lamp that a wet floor should mirror as one hard white dot.
		l.light_specular = 0.1
		l.omni_attenuation = 2.0
		under.add_child(l)
		nodes.append(l)

## A light that dies away over `life` seconds. Zero lasts for one picture.
func add(p: Vector3, c: Vector3, reach: float, life: float = 0.0) -> void:
	# What has burnt out makes room first: lights that are told anew in every frame would push a blast out otherwise.
	var i := _next
	for n in KNOWN:
		var at_ := (_next + n) % KNOWN
		if now > _born[at_] + _life[at_]:
			i = at_
			break
	_next = (i + 1) % KNOWN
	_p[i] = p
	_c[i] = c
	_reach[i] = reach
	_born[i] = now
	_life[i] = life
	_until = maxf(_until, now + life)

func clear() -> void:
	_born.fill(-99.0)
	_until = -1.0

func _strength(i: int) -> float:
	var age := now - _born[i]
	if _life[i] > 0.0:
		return pow(1.0 - age / _life[i], 2.0) if age < _life[i] and age >= 0.0 else 0.0
	return 1.0 if age <= 0.0 else 0.0

func update(eye: Vector3) -> void:
	many = 0
	if now <= _until:
		# What is weak or far from the eye gives way first.
		var said: PackedFloat32Array = []
		said.resize(KNOWN)
		for i in KNOWN:
			var k := _strength(i)
			said[i] = k * (_c[i].x + _c[i].y + _c[i].z) * _reach[i] / (4.0 + _p[i].distance_to(eye)) if k > 0.0 else 0.0
		while many < MOST:
			var best := 0
			for i in KNOWN:
				if said[i] > said[best]:
					best = i
			if said[best] <= 0.0:
				break
			said[best] = 0.0
			var c := _c[best] * _strength(best)
			at[many] = Vector4(_p[best].x, _p[best].y, _p[best].z, _reach[best])
			tint[many] = c
			var l := nodes[many]
			var top := maxf(c.x, maxf(c.y, c.z))
			l.position = _p[best]
			l.omni_range = _reach[best]
			l.light_color = Color(c.x / top, c.y / top, c.z / top).linear_to_srgb()
			l.light_energy = top * AS_ENERGY
			l.visible = true
			many += 1
	for i in range(many, _was):
		nodes[i].visible = false
	_was = many

class_name FxGround
extends Node3D
## One place that is marked on the ground: the border of the hill, the next one, a zone of Control or a bomb site. client/gfx/things/ground.ts.

enum { HILL, NEXT, ZONE, SITE }

const NOBODY := Vector3(0.75, 0.75, 0.72)
const FOUGHT := Vector3(1.0, 0.62, 0.05)
const HIGH := 1.7
const STEP := 0.35
const FENCE := 0.6
const KNOWN := 64

var kind: int
var half: Vector3

var _look: ShaderMaterial
var _fence: ShaderMaterial
var _was := NOBODY
var _fresh := true
var _lit := 1.0
var _kick := 0.0
var _fight := 0.0
var _done := 0.0
var _dim := 1.0
var _turn := NAN
var _to := 0.0

## `at` is the middle on the floor, `size` how far it reaches, `letter` 1 for A and 2 for B.
static func make(k: FxKit, what: int, at: Vector3, size: Vector3, letter: int = 0) -> FxGround:
	var g := FxGround.new()
	g.kind = what
	g.half = size
	g.position = at
	g.visible = false
	g.name = ["Hill", "Next", "Zone", "Site"][what]
	var way := _round(k, at, size.x, size.z)
	var whole := 4.0 * (size.x + size.z)
	var floors: PackedVector4Array = []
	var row := Vector4.ZERO
	for i in KNOWN:
		var t := whole * i / KNOWN
		var b := 1
		while b < way.size() - 1 and way[b].w <= t:
			b += 1
		var gap := way[b].w - way[b - 1].w
		row[i % 4] = lerpf(way[b - 1].y, way[b].y, clampf((t - way[b - 1].w) / gap, 0.0, 1.0) if gap > 0.0001 else 0.0)
		if i % 4 == 3:
			floors.append(row)
	g._look = ShaderMaterial.new()
	g._look.shader = preload("res://fx/shaders/ground.gdshader")
	g._look.render_priority = 1
	for pair: Array in [["kind", what], ["middle", at], ["half_", size], ["floors", floors], ["letter_", float(letter)]]:
		g._look.set_shader_parameter(pair[0], pair[1])
	var box := BoxMesh.new()
	box.size = Vector3(2.0 * size.x + 1.4, HIGH + 1.2, 2.0 * size.z + 1.4)
	var room := _airy(box, g._look)
	room.position = Vector3(0, HIGH / 2.0 - 0.5, 0)
	g.add_child(room)
	if what == HILL or what == ZONE:
		g._fence = ShaderMaterial.new()
		g._fence.shader = preload("res://fx/shaders/fence.gdshader")
		g._fence.render_priority = 2
		g.add_child(_airy(_ribbon(way), g._fence))
	return g

static func _airy(mesh: Mesh, look: Material) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	m.mesh = mesh
	m.material_override = look
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	m.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	m.ignore_occlusion_culling = true
	return m

## Once round the border, beginning at a corner: where it is, how high the floor lies there, and in `w` how far one has come.
static func _round(k: FxKit, at: Vector3, x: float, z: float) -> Array[Vector4]:
	var way: Array[Vector4] = []
	var corners: Array[Vector2] = [Vector2(-x, -z), Vector2(x, -z), Vector2(x, z), Vector2(-x, z)]
	var run := 0.0
	for s in 4:
		var a := corners[s]
		var b := corners[(s + 1) % 4]
		var l := a.distance_to(b)
		var parts := ceili(l / STEP)
		for i in parts + 1:
			var p := a.lerp(b, float(i) / parts)
			var t := k.cast(at + Vector3(p.x, 1.4, p.y), Vector3.DOWN, 4.0)
			way.append(Vector4(p.x, 1.4 - t if t < 4.0 else 0.0, p.y, run + l * i / parts))
		run += l
	# It climbs steps and slopes, but not what stands on the border: over a crate it would shine between the goods. There it goes on along the ground, from one side to the other.
	var first := 0
	for i in way.size():
		if absf(way[i].y) < absf(way[first].y):
			first = i
	var last := way[first].y
	var on := false
	for i in way.size():
		var o := (first + i) % way.size()
		on = way[o].y > 0.3 and way[o].y - last > (0.3 if on else 0.6)
		if on:
			way[o].y = last
		else:
			last = way[o].y
	return way

static func _ribbon(way: Array[Vector4]) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in way.size() - 1:
		var a := way[i]
		var b := way[i + 1]
		# At a corner the same place comes twice.
		if absf(a.x - b.x) + absf(a.z - b.z) < 0.001:
			continue
		for c: Array in [[a, 0], [b, 0], [b, 1], [a, 0], [b, 1], [a, 1]]:
			var w: Vector4 = c[0]
			var h := FENCE if c[1] == 1 else -0.3
			st.set_uv(Vector2(w.w, h))
			st.add_vertex(Vector3(w.x, w.y + h, w.z))
	return st.commit()

## Who has it now. The old colour goes out before the new one flares up: mixed on the way, blue and red would be pink.
func tint(c: Vector3, dt: float) -> void:
	if _fresh:
		_fresh = false
		_was = c
		_lit = 1.0
		_kick = 0.0
	if c == _was:
		_lit = minf(1.0, _lit + dt * 11.0)
	else:
		_lit = maxf(0.0, _lit - dt * 13.0)
		if _lit == 0.0:
			_was = c
			_kick = 1.0
	_kick *= exp(-dt * 2.6)
	_fight += ((1.0 if c == FOUGHT else 0.0) - _fight) * (1.0 - exp(-dt * 10.0))

## Control: from 0 to 1, how much of it the side of colour `c` has taken from the other, whose colour is `own`. `fought` when both are in it. What is taken for good is only a shade of itself.
func taken(done: float, own: Vector3, c: Vector3, fought: bool, dt: float) -> void:
	if floori(done * 3.0 + 1e-3) > floori(_done * 3.0 + 1e-3):
		flare()
	_done = done
	_was = own
	_kick *= exp(-dt * 2.6)
	_fight += ((1.0 if fought and done < 1.0 else 0.0) - _fight) * (1.0 - exp(-dt * 10.0))
	_dim += ((1.0 if done < 1.0 else 0.3) - _dim) * (1.0 - exp(-dt * 3.0))
	_look.set_shader_parameter("done", done)
	_look.set_shader_parameter("theirs", c)

## Something happened here: it flares up.
func flare(k: float = 1.4) -> void:
	_kick = k

## Puts the frame on the screen. `eye` is where we look from: the sign in the middle turns to the side we stand on.
func put(now: float, dt: float, eye: Vector3, men: PackedVector4Array, bomb := Vector4.ZERO) -> void:
	var a := atan2(position.x - eye.x, position.z - eye.z)
	if is_nan(_turn) or absf(wrapf(a - _to, -PI, PI)) > PI * 0.3:
		_to = roundf(a / (PI / 2.0)) * PI / 2.0
	if is_nan(_turn):
		_turn = _to
	_turn += wrapf(_to - _turn, -PI, PI) * (1.0 - exp(-dt * 9.0))
	_look.set_shader_parameter("up_", Vector2(sin(_turn), cos(_turn)))
	_look.set_shader_parameter("men", men)
	if kind == SITE:
		_look.set_shader_parameter("bomb", bomb)
	for m: ShaderMaterial in [_look, _fence]:
		if m == null:
			continue
		m.set_shader_parameter("now", now)
		m.set_shader_parameter("ink", _was)
		m.set_shader_parameter("kick", _kick)
		m.set_shader_parameter("fight", _fight)
		m.set_shader_parameter("dim", _dim)
		m.set_shader_parameter("lit", _lit)

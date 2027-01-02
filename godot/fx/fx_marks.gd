class_name FxMarks
extends RefCounted
## What stays on surfaces: holes, blood, soot. The oldest makes room for the newest. client/gfx/fx/marks.ts.
## They are decals, so they follow the surface they lie on and get its light and its shadow.

## Cells of the sheet, by what they show: the first, and how many.
const CELLS := {
	"stone": [0, 4], "plaster": [4, 2], "metal": [8, 3], "dent": [11, 1], "wood": [12, 4], "dirt": [18, 2], "glass": [20, 2], "cloth": [22, 2],
	"splat": [24, 5], "drops": [29, 3], "drips": [32, 4], "pool": [36, 2], "scorch": [40, 3],
}
const SIDE := 256
## Everything but people: they are on layer 1 with the props, so this is not perfect. A mark is thin enough that only a boot can catch one.
const DEPTH := 0.14
## Seconds a mark takes to go.
const FADE := 2.0

static var _looks: Array[Texture2D] = []
static var _slopes: Array[Texture2D] = []
## Decals nobody sees, one for each cell: as long as they are there all pictures stay on the one sheet Godot keeps them on. It would put that together anew, with a jerk, whenever a picture came back.
static var _keepers: Array[RID] = []

var nodes: Array[Decal] = []
## How many have been put in since it was made. Tests ask.
var put_in: int = 0

var _kit: FxKit
var _born: PackedFloat32Array
var _life: PackedFloat32Array
var _grow: PackedFloat32Array
var _size: PackedFloat32Array
var _k: PackedFloat32Array
var _next: int = 0
var _look_at: int = 0

func _init(kit: FxKit, under: Node3D, what: String, most: int) -> void:
	_cut()
	_kit = kit
	_born.resize(most)
	_born.fill(-9999.0)
	_life.resize(most)
	_grow.resize(most)
	_size.resize(most)
	_k.resize(most)
	for i in most:
		var d := Decal.new()
		d.name = "%s%d" % [what, i]
		d.visible = false
		d.texture_albedo = _looks[0]
		d.texture_normal = _slopes[0]
		d.upper_fade = 0.1
		d.lower_fade = 0.1
		d.normal_fade = 0.35
		d.distance_fade_enabled = true
		d.distance_fade_begin = 45.0
		d.distance_fade_length = 15.0
		under.add_child(d)
		nodes.append(d)

## Cuts the sheets into their cells, once.
static func _cut() -> void:
	if not _looks.is_empty():
		return
	var a: Image = (load("res://fx/sheets/marks_a.webp") as Texture2D).get_image()
	var b: Image = (load("res://fx/sheets/marks_b.webp") as Texture2D).get_image()
	a.convert(Image.FORMAT_RGBA8)
	b.convert(Image.FORMAT_RGBA8)
	_looks.resize(64)
	_slopes.resize(64)
	for kind: String in CELLS:
		var wide := 2 if kind == "scorch" else 1
		for n: int in CELLS[kind][1]:
			var cell: int = CELLS[kind][0] + n * wide
			@warning_ignore("integer_division")
			var box := Rect2i((cell % 8) * SIDE, (cell / 8) * SIDE, SIDE * wide, SIDE * wide)
			_looks[cell] = ImageTexture.create_from_image(a.get_region(box))
			var s := b.get_region(box)
			s.resize(128 * wide, 128 * wide, Image.INTERPOLATE_BILINEAR)
			_slopes[cell] = ImageTexture.create_from_image(s)
			var d := RenderingServer.decal_create()
			RenderingServer.decal_set_texture(d, RenderingServer.DECAL_TEXTURE_ALBEDO, _looks[cell].get_rid())
			RenderingServer.decal_set_texture(d, RenderingServer.DECAL_TEXTURE_NORMAL, _slopes[cell].get_rid())
			_keepers.append(d)
	# They go with the game itself, or it complains of them at the end.
	(Engine.get_main_loop() as SceneTree).root.tree_exiting.connect(_let_go)

static func _let_go() -> void:
	for d in _keepers:
		RenderingServer.free_rid(d)
	_keepers.clear()
	_looks.clear()
	_slopes.clear()

## `n` is the way the surface faces, `up` which way the top of the picture points (zero: any), `grow` the seconds it takes to spread.
func put(p: Vector3, n: Vector3, size: float, kind: String, life: float, tint: Color, up: Vector3 = Vector3.ZERO, grow: float = 0.0) -> void:
	var cells: Array = CELLS[kind]
	var cell: int = cells[0] + randi() % int(cells[1]) * (2 if kind == "scorch" else 1)
	var i := _next
	_next = (i + 1) % nodes.size()
	put_in += 1
	var u := up - n * up.dot(n)
	if u.length_squared() < 0.001:
		u = Vector3(randf() - 0.5, randf() - 0.5, randf() - 0.5)
		u = (u - n * u.dot(n))
		if u.length_squared() < 0.0001:
			u = n.cross(Vector3.RIGHT if absf(n.x) < 0.9 else Vector3.UP)
	u = u.normalized()
	var d := nodes[i]
	# The picture lies across y, its top toward -z.
	d.global_transform = Transform3D(Basis(n.cross(-u), n, -u), p)
	d.texture_albedo = _looks[cell]
	d.texture_normal = _slopes[cell]
	d.modulate = tint
	d.visible = true
	_born[i] = _kit.now
	_life[i] = life
	_grow[i] = grow
	_size[i] = size
	_k[i] = tint.a
	_dress(i, 0.0)

func _dress(i: int, age: float) -> void:
	var s := _size[i]
	if _grow[i] > 0.0:
		s *= 0.25 + 0.75 * (1.0 - exp(-age / _grow[i] * 2.2))
	var d := nodes[i]
	d.size = Vector3(s, maxf(DEPTH, s * 0.16), s)
	d.modulate.a = _k[i] * clampf((_life[i] - age) / FADE, 0.0, 1.0)

## A few of them in every frame: nobody sees a mark go in steps of a tenth of a second.
func update() -> void:
	var now := _kit.now
	for _n in mini(24, nodes.size()):
		var i := _look_at
		_look_at = (i + 1) % nodes.size()
		if not nodes[i].visible:
			continue
		var age := now - _born[i]
		if age > _life[i]:
			nodes[i].visible = false
		elif age > _life[i] - FADE or age < _grow[i] * 2.0 + 0.1:
			_dress(i, age)

func alive() -> int:
	var n := 0
	for d in nodes:
		if d.visible:
			n += 1
	return n

func clear() -> void:
	for d in nodes:
		d.visible = false
	_next = 0

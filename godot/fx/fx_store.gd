class_name FxStore
extends RefCounted
## Many small things drawn at once. Each is written down once, when it is born, as a row of numbers in a picture, and the card works out where it is in every
## frame after that. So a firefight costs a few numbers a shot: no nodes, no particles to step, and one draw call for everything of a kind.
## The oldest makes room for the newest. A store that is full never grows.

const ROWS := 64

var node: MultiMeshInstance3D
var material: ShaderMaterial
var most: int
## The rows, one after the other.
var f: PackedFloat32Array
## When the last of them is over.
var last: float = 0.0
## How many have been put in since it was made. Tests ask.
var put: int = 0

var _words: int
var _next: int = 0
var _high: int = 0
var _layers: Texture2DArray
var _dirty: PackedByteArray
var _stale: bool = false

## `words` is how many numbers a row has, four to a texel.
func _init(what: String, mesh: Mesh, shader: Shader, many: int, words: int, priority: int) -> void:
	most = many
	_words = words
	@warning_ignore("integer_division")
	var layers := (many + ROWS - 1) / ROWS
	f.resize(layers * ROWS * words)
	_dirty.resize(layers)
	for i in many:
		f[i * words + 3] = -99.0
	var pages: Array[Image] = []
	for i in layers:
		pages.append(_page(i))
	_layers = Texture2DArray.new()
	_layers.create_from_images(pages)
	material = ShaderMaterial.new()
	material.shader = shader
	material.render_priority = priority
	material.set_shader_parameter("rows", _layers)
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = many
	# Nobody sees where they stand: the shader puts them where they belong. So they all stand in the middle.
	var flat: PackedFloat32Array = []
	flat.resize(many * 12)
	for i in many:
		flat[i * 12] = 1.0
		flat[i * 12 + 5] = 1.0
		flat[i * 12 + 10] = 1.0
	mm.buffer = flat
	mm.custom_aabb = AABB(Vector3.ONE * -2000.0, Vector3.ONE * 4000.0)
	mm.visible_instance_count = 1
	node = MultiMeshInstance3D.new()
	node.name = what
	node.multimesh = mm
	node.material_override = material
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	node.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	node.extra_cull_margin = 16000.0
	node.ignore_occlusion_culling = true

func _page(i: int) -> Image:
	var size := ROWS * _words
	@warning_ignore("integer_division")
	return Image.create_from_data(_words / 4, ROWS, false, Image.FORMAT_RGBAF, f.slice(i * size, (i + 1) * size).to_byte_array())

## Where in `f` the next one is written. `over` is when it will be gone.
func take(over: float) -> int:
	var i := _next
	_next = (i + 1) % most
	_high = maxi(_high, i + 1)
	_dirty[i >> 6] = 1
	_stale = true
	put += 1
	if over > last:
		last = over
	return i * _words

func clear() -> void:
	for i in most:
		f[i * _words + 3] = -99.0
	_dirty.fill(1)
	_stale = true
	_next = 0
	_high = 0
	last = 0.0

## How many are there at the time `now`. For tests and the demo, not for a frame.
func alive(now: float) -> int:
	var n := 0
	for i in most:
		var o := i * _words
		if f[o + 3] > -90.0 and now < f[o + 3] + f[o + 7]:
			n += 1
	return n

## Sends what was born since the last picture to the card.
func flush(now: float) -> void:
	if _stale:
		_stale = false
		for i in _dirty.size():
			if _dirty[i] == 1:
				_dirty[i] = 0
				_layers.update_layer(_page(i), i)
	var on := now < last
	if on:
		material.set_shader_parameter("now", now)
		node.multimesh.visible_instance_count = _high
	elif _next > 0:
		# With nothing left in the air, the next one starts at the front again.
		_next = 0
		_high = 0
	node.visible = on

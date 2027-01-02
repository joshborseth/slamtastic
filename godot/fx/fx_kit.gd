class_name FxKit
extends RefCounted
## Everything effects are made with, in one hand: what floats, flies, glows, lies and shines. client/gfx/fx/kit.ts.
## Its clock only moves when somebody calls `step`, so a picture can be taken of any moment.

## First cells of the sheets, by what they show. Below 100 is the book of blasts, from 100 that of smoke, from 400 what is wet; light has a sheet of its own.
const BLAST := 0
const PUFF: Array[int] = [100, 132]
const JETS: Array[int] = [164, 196]
const WISP := 228
const FLAME := 260
const SPIKES: Array[int] = [292, 308]
const KICK := 324
const BURST := 400
const SPRAY := 416
const DROP := 448
const THREAD := 454
const SIDE := 0
const WIDE := 4
const BIG := 6
const FRONT := 8
const SOFT := 12
const GLINT := 13
const SHOCK := 15
const SPARK := 16
const RING := 18
const SHARD := 20
const ARC := 21
const EMBER := 23
const SPECK := 27
const RAYS := 29
const STAR := 30

const CELL := 0.7
## What `cast` and `floor_at` answer where there is nothing.
const NOTHING := 9999.0
const NO_FLOOR := -99.0

var now: float = 0.0
var eye := Vector3.ZERO
var smoke: FxBits
var glow: FxBits
## The same for what happens at the end of our own gun. Its place is counted from the muzzle, with the barrel along -z.
var near_smoke: FxBits
var near_glow: FxBits
var beams: FxBeams
var chips: FxChips
var holes: FxMarks
var stains: FxMarks
var brass: FxBrass
var flares: FxFlares
var world: SlamWorld
## Which way the last thing `cast` met faces.
var n := Vector3.UP

var _stores: Array[FxStore]
var _materials: Array[ShaderMaterial]
var _sunny: Dictionary = {}
var _sun_way := Vector3.UP
## What is still to come: a mark that blood leaves a moment later, and the like. [time, what to call]
var _waits: Array = []
var _lamps_were: int = -1
var _warm: int = 0

func _init(under: Node3D) -> void:
	var matter := preload("res://fx/shaders/matter.gdshader")
	var light := preload("res://fx/shaders/light.gdshader")
	smoke = FxBits.new(self, "Smoke", matter, 1536, 5, true)
	glow = FxBits.new(self, "Glow", light, 1536, 6, false)
	near_smoke = FxBits.new(self, "NearSmoke", preload("res://fx/shaders/matter_held.gdshader"), 64, 7, true)
	near_glow = FxBits.new(self, "NearGlow", preload("res://fx/shaders/light_held.gdshader"), 128, 8, false)
	beams = FxBeams.new(self)
	chips = FxChips.new(self)
	_stores = [smoke, glow, near_smoke, near_glow, beams, chips]
	for s in _stores:
		under.add_child(s.node)
		_materials.append(s.material)
	var lasting := Node3D.new()
	lasting.name = "Marks"
	under.add_child(lasting)
	holes = FxMarks.new(self, lasting, "Hole", 160)
	stains = FxMarks.new(self, lasting, "Stain", 64)
	var lamps := Node3D.new()
	lamps.name = "Flares"
	under.add_child(lamps)
	flares = FxFlares.new(lamps)
	brass = FxBrass.new(self, under)
	_materials.append(brass.material)
	for s: FxBits in [smoke, near_smoke]:
		for sheet: String in ["blast_a", "blast_b", "smoke_a", "smoke_b", "wet"]:
			s.material.set_shader_parameter(sheet, load("res://fx/sheets/%s.webp" % sheet))
	for s: FxBits in [glow, near_glow]:
		s.material.set_shader_parameter("spark", load("res://fx/sheets/spark.webp"))
	sky(null)
	sunlight(Vector3(0.58, 0.67, 0.47), Vector3(2.0, 1.9, 1.7))

## For the end. Its parts hold it and it holds them: without this none of them would ever go, and every match would leave one behind.
func end() -> void:
	_waits.clear()
	for s: Object in [smoke, glow, near_smoke, near_glow, beams, chips]:
		s.set("kit", null)
	for s: Object in [holes, stains, brass]:
		s.set("_kit", null)

func tell(what: String, value: Variant) -> void:
	for m in _materials:
		m.set_shader_parameter(what, value)

func sunlight(way: Vector3, tint: Vector3) -> void:
	_sun_way = way.normalized()
	_sunny.clear()
	tell("sun_way", _sun_way)
	tell("sun_tint", tint)

## The baked probes of a map (maps/foundry/probes.gd), or nothing for an even light. They stand in rows, x first, then y, then z.
func sky(probes: Resource) -> void:
	if probes == null:
		tell("plain_sky", Vector3(0.9, 0.95, 1.0))
		return
	var points: PackedVector3Array = probes.get("points")
	var sh: PackedColorArray = probes.get("sh")
	var nx := 1
	while nx < points.size() and points[nx].x > points[nx - 1].x:
		nx += 1
	var ny := 1
	while ny * nx < points.size() and points[ny * nx].y > points[(ny - 1) * nx].y:
		ny += 1
	@warning_ignore("integer_division")
	var nz := points.size() / (nx * ny)
	var cells := nx * ny * nz
	# As look_build.gd packed them: the mean light, then how it grows along y, z and x.
	var out: Array[PackedFloat32Array] = [PackedFloat32Array(), PackedFloat32Array(), PackedFloat32Array()]
	for c in 3:
		out[c].resize(cells * 4)
	for i in cells:
		var mean := sh[i * 9] * 0.886227
		var y := sh[i * 9 + 1] * 0.511664
		var z := sh[i * 9 + 2] * 0.511664
		var x := sh[i * 9 + 3] * 0.511664
		for c in 3:
			out[c][i * 4] = mean[c]
			out[c][i * 4 + 1] = x[c]
			out[c][i * 4 + 2] = y[c]
			out[c][i * 4 + 3] = z[c]
	for c in 3:
		var slices: Array[Image] = []
		var size := nx * ny * 4
		for k in nz:
			var im := Image.create_from_data(nx, ny, false, Image.FORMAT_RGBAF, out[c].slice(k * size, (k + 1) * size).to_byte_array())
			im.convert(Image.FORMAT_RGBAH)
			slices.append(im)
		var t := ImageTexture3D.new()
		t.create(Image.FORMAT_RGBAH, nx, ny, nz, false, slices)
		tell(["sky_r", "sky_g", "sky_b"][c], t)
	tell("plain_sky", Vector3.ZERO)
	tell("grid_from", points[0])
	tell("grid_step", points[cells - 1] - points[0] if cells == 1 else (points[cells - 1] - points[0]) / Vector3(maxi(nx - 1, 1), maxi(ny - 1, 1), maxi(nz - 1, 1)))
	tell("grid_count", Vector3(nx, ny, nz))

## How far it is to the next wall, and `n` is how that faces.
func cast(from: Vector3, way: Vector3, most: float) -> float:
	if world == null:
		return NOTHING
	var h := SlamWorld.cast(world, from.x, from.y, from.z, way.x, way.y, way.z, most, SlamK.THIN | SlamK.CLIP)
	if h.hit == 0:
		return NOTHING
	n = Vector3(h.nx, h.ny, h.nz)
	return h.t

## The height of the floor below.
func floor_at(p: Vector3, deep: float = 9.0) -> float:
	var t := cast(p + Vector3(0, 0.1, 0), Vector3.DOWN, deep)
	return p.y + 0.1 - t if t < deep else NO_FLOOR

## 1 where the sun shines, next to nothing in the shade. Asked for once for every bit of the place, and remembered: neither walls nor the sun move.
func sun(p: Vector3) -> float:
	var key := Vector3i((p / CELL).floor())
	var s: float = _sunny.get(key, -1.0)
	if s < 0.0:
		if _sunny.size() > 9000:
			_sunny.clear()
		var was := n
		s = 0.06 if cast(p + Vector3(0, 0.08, 0), _sun_way, 80.0) < 80.0 else 1.0
		n = was
		_sunny[key] = s
	return s

## How much of an effect is worth drawing at this distance.
func some(p: Vector3, many: float) -> int:
	return maxi(1, roundi(many * clampf(1.25 - eye.distance_to(p) / 60.0, 0.3, 1.0)))

## Does something later on the same clock.
func later(wait: float, run: Callable) -> void:
	_waits.append([now + wait, run])

## Empties the air.
func cut() -> void:
	_waits.clear()
	for s in _stores:
		s.clear()
	flares.clear()

func clear() -> void:
	cut()
	holes.clear()
	stains.clear()
	brass.clear()

## Goes on by `dt`. `show` after that puts the moment on the screen; what is told between the two is seen at once.
func step(dt: float) -> void:
	now += dt
	flares.now = now
	for i in range(_waits.size() - 1, -1, -1):
		if _waits[i][0] <= now:
			var run: Callable = _waits[i][1]
			_waits.remove_at(i)
			run.call()
	brass.step(dt)
	holes.update()
	stains.update()

func show() -> void:
	flares.update(eye)
	if flares.many > 0 or _lamps_were != 0:
		_lamps_were = flares.many
		tell("lamps", flares.many)
		if flares.many > 0:
			tell("lamp_at", flares.at)
			tell("lamp_tint", flares.tint)
	for s in _stores:
		s.flush(now)
	# Everything is drawn once at the start, where nobody sees it, or the first shot of a match would wait for the card to learn how.
	if _warm < 3:
		_warm += 1
		for s in _stores:
			s.node.visible = true
		brass.node.visible = true

static func any(x: float) -> float:
	return randf_range(-x, x)

static func any3(x: float) -> Vector3:
	return Vector3(randf_range(-x, x), randf_range(-x, x), randf_range(-x, x))

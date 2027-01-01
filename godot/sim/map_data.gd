class_name SlamMapData
extends RefCounted
## A map as the rules and the match need it: the world to walk and shoot in, the places that matter, and what they are called.
## Read from `res://maps/<id>/<id>.sim.json`, which tools/godot/sim_map.ts writes from shared/maps.

var id: String = ""
var name: String = ""
var world: SlamWorld
var spots: Array[SlamSpot] = []
## The part worth drawing on the minimap: x0, z0, x1, z1.
var bounds: Rect2
## What the places are called: the hills of Hardpoint, the two bomb sites, the two zones of Control.
var zones: PackedStringArray = []
var sites: PackedStringArray = []
var points: PackedStringArray = []
## Every place by the name a team calls it: { name, at: Vector3, size: Vector3, main: bool }. `at` is the middle of its floor, `size` half its width, its height and half its depth.
var calls: Array[Dictionary] = []

var _mats: PackedStringArray = []
var _mat: PackedInt32Array = []
var _tint: PackedInt32Array = []

static var _known: Dictionary = {}

## The map with this id, or null if there is none. Building one takes a moment, so everybody gets the same: nobody changes it, but for `spots`, of which whoever wants to should `clone()` their own.
static func load_map(id: String) -> SlamMapData:
	if not _known.has(id):
		var m := read("res://maps/%s/%s.sim.json" % [id, id])
		if m == null:
			return null
		_known[id] = m
	return _known[id]

## Reads such a file, packed (`.gz`) or not.
static func read(path: String) -> SlamMapData:
	if not FileAccess.file_exists(path):
		push_error("There is no map at %s" % path)
		return null
	var bytes := FileAccess.get_file_as_bytes(path)
	if path.ends_with(".gz"):
		bytes = bytes.decompress_dynamic(-1, FileAccess.COMPRESSION_GZIP)
	var all: Variant = JSON.parse_string(bytes.get_string_from_utf8())
	if not all is Dictionary:
		push_error("%s is no map" % path)
		return null
	return SlamMapData.new()._fill(all)

func _fill(all: Dictionary) -> SlamMapData:
	id = all.id
	name = all.name
	var b: Array = all.bounds
	bounds = Rect2(b[0], b[1], b[2] - b[0], b[3] - b[1])
	zones = PackedStringArray(all.zones)
	sites = PackedStringArray(all.sites)
	points = PackedStringArray(all.points)
	for s: Dictionary in all.spots:
		var spot := SlamSpot.new()
		spot.kind = int(s.kind)
		spot.team = int(s.team)
		spot.x = SlamWorld._f32(s.at[0])
		spot.y = SlamWorld._f32(s.at[1])
		spot.z = SlamWorld._f32(s.at[2])
		spot.yaw = SlamWorld._f32(s.yaw)
		spot.sx = SlamWorld._f32(s.size[0])
		spot.sy = SlamWorld._f32(s.size[1])
		spot.sz = SlamWorld._f32(s.size[2])
		spots.append(spot)
	for c: Dictionary in all.calls:
		calls.append({ "name": c.name, "at": Vector3(c.at[0], c.at[1], c.at[2]), "size": Vector3(c.size[0], c.size[1], c.size[2]), "main": c.main })
	_mats = PackedStringArray(all.mats)
	var solids: Array[SlamBrush] = []
	for r: Array in all.solids:
		var s := SlamBrush.new()
		s.x0 = r[0]
		s.y0 = r[1]
		s.z0 = r[2]
		s.x1 = r[3]
		s.y1 = r[4]
		s.z1 = r[5]
		s.kind = int(r[6])
		s.flags = int(r[7])
		s.yaw = r[8]
		solids.append(s)
		_mat.append(int(r[9]))
		_tint.append(int(r[10]))
	var area := { "x0": b[0], "z0": b[1], "x1": b[2], "z1": b[3] }
	if all.water != null:
		area.water = all.water
	var heights: PackedFloat32Array = []
	if all.ground != null:
		var g: Dictionary = all.ground
		area.merge({ "gx": g.x0, "gz": g.z0, "step": g.step, "gnx": int(g.nx), "gnz": int(g.nz) })
		for h: Variant in g.h:
			heights.append(NAN if h == null else h)
	world = SlamWorld.pack(solids, heights, area)
	return self

## What solid `i` is made of ("concrete", "corrugated", ...). Empty for what is not drawn, for SlamWorld.ON_GROUND and ON_NOTHING, and for bodies: so `v` of an E_SHOT can go straight in.
func mat_of(solid: int) -> String:
	if solid < 0 or solid >= _mat.size():
		return ""
	var m := _mats[_mat[solid]]
	return "" if m == "none" else m

## The paint on solid `i`, white for what has none.
func tint_of(solid: int) -> Color:
	return Color.hex((_tint[solid] << 8) | 0xFF) if solid >= 0 and solid < _tint.size() else Color.WHITE

## What somebody with their feet at (x, y, z) stands on, or nothing. Sound and effects ask this.
func floor_mat(x: float, y: float, z: float) -> String:
	var h := SlamWorld.cast(world, x, y + 0.4, z, 0.0, -1.0, 0.0, 1.0, SlamK.THIN | SlamK.CLIP)
	return mat_of(h.brush) if h.hit == 1 else ""

## The name of the place at a point, as a team calls it: the smallest that holds it, or else the nearest. shared/map.ts `callAt`.
func call_at(x: float, y: float, z: float) -> String:
	var best := ""
	var least := INF
	for c in calls:
		var at: Vector3 = c.at
		var size: Vector3 = c.size
		var dx := maxf(0.0, absf(x - at.x) - size.x)
		var dy := maxf(0.0, maxf(at.y - 0.6 - y, y - at.y - size.y)) * 2.0
		var dz := maxf(0.0, absf(z - at.z) - size.z)
		# Inside, the smaller one wins; outside, any distance counts more than any size.
		var far := sqrt(dx * dx + dy * dy + dz * dz) * 10000.0 + sqrt(size.x * size.z)
		if far < least:
			least = far
			best = c.name
	return best

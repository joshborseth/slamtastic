extends SceneTree
## Which props need throw no shadow, because nobody could ever see it:  godot --headless --path godot --script "$PWD/tools/godot/props_shade.gd" -- foundry
## Run by props.py. Writes godot/maps/<map>/props/shade.json, [the numbers of those props in place.json], for props.gd.
##
## The sun of the map never moves. What the sun cannot reach past the walls and roofs of the map (the brushes) throws no shadow of its own: theirs already lies there. And what
## throws its shadow only outside, where nobody gets and few can see, need not either. Every triangle of each prop is asked, in steps of STEP.

const STEP: float = 0.5
## Props move (chains, fans), and the sun's shadows have soft edges: so light may come this close, in metres.
const LOOSE: float = 0.15
## How far outside the map a shadow still counts.
const OUTSIDE: float = 14.0

var _rays: int = 0

func _init() -> void:
	var where: String = OS.get_cmdline_user_args()[0]
	var dir := "res://maps/%s/" % where
	var scene: Node = (load(dir + where + ".tscn") as PackedScene).instantiate()
	var to_sun: Vector3 = (scene.get_node("Sun") as Node3D).transform.basis.z.normalized()
	scene.free()
	var walls: TriangleMesh = (load(dir + "brushes.res") as Mesh).generate_triangle_mesh()
	var side := to_sun.cross(Vector3.UP).normalized() * LOOSE
	var up := to_sun.cross(side).normalized() * LOOSE
	var place: Dictionary = (load(dir + "props/place.json") as JSON).data
	var b: Array = (JSON.parse_string(FileAccess.get_file_as_string(dir + where + ".sim.json")) as Dictionary).bounds
	var inside := Rect2(b[0], b[1], b[2] - b[0], b[3] - b[1]).grow(OUTSIDE)
	var points := {}
	var out: Array[int] = []
	for i: int in place.props.size():
		var p: Dictionary = place.props[i]
		if not points.has(p.name):
			points[p.name] = _points(MapProps._meshes(load("res://props/%s.glb" % p.name)).near, MapProps._v(p.size))
		var at := Transform3D(Basis.from_euler(MapProps._v(p.turn), EULER_ORDER_YXZ).scaled_local(MapProps._v(p.size)), MapProps._v(p.at))
		if not _seen(points[p.name], at, to_sun, walls, [Vector3.ZERO, side, -side, up, -up], inside):
			out.append(i)
	var f := FileAccess.open(dir + "props/shade.json", FileAccess.WRITE)
	f.store_string(JSON.stringify(out) + "\n")
	print("props: %d of %d need throw no shadow (%d rays)" % [out.size(), place.props.size(), _rays])
	quit()

## Whether the sun reaches any of it, and the shadow of that comes down where it counts.
func _seen(l: PackedVector3Array, at: Transform3D, to_sun: Vector3, walls: TriangleMesh, about: Array, inside: Rect2) -> bool:
	for q in l:
		var v := at * q
		var foot := v - to_sun * (v.y / to_sun.y)
		if not inside.has_point(Vector2(foot.x, foot.z)) and not inside.has_point(Vector2(v.x, v.z)):
			continue
		for o: Vector3 in about:
			_rays += 1
			if walls.intersect_ray(v + o, to_sun).is_empty():
				return true
	return false

## Points on a shape, never farther apart than STEP. Those that fall together count once.
static func _points(mesh: Mesh, size: Vector3) -> PackedVector3Array:
	var out := {}
	var f := mesh.get_faces()
	for i in range(0, f.size(), 3):
		var long := maxf(((f[i + 1] - f[i]) * size).length(), maxf(((f[i + 2] - f[i]) * size).length(), ((f[i + 2] - f[i + 1]) * size).length()))
		var n := clampi(ceili(long / STEP), 1, 60)
		for a in n + 1:
			for b in n + 1 - a:
				var v := f[i] + (f[i + 1] - f[i]) * (float(a) / n) + (f[i + 2] - f[i]) * (float(b) / n)
				out[(v * size / 0.1).round()] = v
	return PackedVector3Array(out.values())

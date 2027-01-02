class_name FxChips
extends FxStore
## Solid bits that fly, tumble, bounce and lie: gravel, splinters, shards, scraps. client/gfx/fx/chips.ts, and `chip` of impacts.ts.

enum { LUMP, SPLINTER, SHARD, FLAKE, GRAIN }

var kit: FxKit

func _init(of: FxKit) -> void:
	super("Chips", _lump(), preload("res://fx/shaders/chips.gdshader"), 512, 20, 0)
	kit = of

## A lump with flat faces: twenty of them, each corner pushed in by its own amount.
static func _lump() -> ArrayMesh:
	var g := (1.0 + sqrt(5.0)) / 2.0
	var c: Array[Vector3] = [Vector3(-1, g, 0), Vector3(1, g, 0), Vector3(-1, -g, 0), Vector3(1, -g, 0), Vector3(0, -1, g), Vector3(0, 1, g), Vector3(0, -1, -g), Vector3(0, 1, -g), Vector3(g, 0, -1), Vector3(g, 0, 1), Vector3(-g, 0, -1), Vector3(-g, 0, 1)]
	var ix: PackedInt32Array = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1]
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)
	for t in range(0, ix.size(), 3):
		# Godot sees the front of what runs clockwise.
		for i: int in [ix[t], ix[t + 2], ix[t + 1]]:
			st.add_vertex(c[i].normalized() * 0.5 * (0.72 + float((i * 7919 + 37) % 100) / 180.0))
	st.generate_normals()
	return st.commit()

func add(p: Vector3, v: Vector3, life: float, fall: float, drag: float, ground: float, bounce: float, size: Vector3, spin: float, c: Vector3, shine: float = 0.0) -> void:
	var i := take(kit.now + life)
	f[i] = p.x
	f[i + 1] = p.y
	f[i + 2] = p.z
	f[i + 3] = kit.now
	f[i + 4] = v.x
	f[i + 5] = v.y
	f[i + 6] = v.z
	f[i + 7] = life
	f[i + 8] = fall
	f[i + 9] = drag
	f[i + 10] = ground
	f[i + 11] = bounce
	f[i + 12] = size.x
	f[i + 13] = size.y
	f[i + 14] = size.z
	f[i + 15] = spin
	f[i + 16] = c.x
	f[i + 17] = c.y
	f[i + 18] = c.z
	f[i + 19] = shine + (0.0 if kit.sun(p) > 0.5 else 10.0)

func chip(kind: int, p: Vector3, v: Vector3, c: Vector3, ground: float, big: float = 1.0) -> void:
	c *= randf_range(0.55, 1.1)
	match kind:
		SPLINTER:
			var l := randf_range(0.05, 0.15) * big
			add(p, v, randf_range(1.6, 3.4), 11.0, 0.5, ground + 0.006, 0.3, Vector3(l, l * 0.13, l * 0.08), randf_range(9.0, 26.0), c * Vector3(1.3, 1.25, 1.15))
		SHARD:
			var l := randf_range(0.018, 0.06) * big
			add(p, v, randf_range(1.4, 3.0), 12.0, 0.3, ground + 0.004, 0.25, Vector3(l, l * 0.8, 0.003), randf_range(10.0, 30.0), Vector3(0.35, 0.45, 0.48) * randf_range(0.55, 1.1), 1.0)
		FLAKE:
			var l := randf_range(0.02, 0.07) * big
			add(p, v * 0.7, randf_range(1.6, 3.2), 8.0, 1.4, ground + 0.004, 0.18, Vector3(l, l * 0.75, l * 0.18), randf_range(6.0, 18.0), c * 1.25)
		_:
			var l := (randf_range(0.008, 0.028) if kind == GRAIN else randf_range(0.014, 0.05)) * big
			add(p, v, randf_range(1.0, 2.8), 12.0, 0.35, ground + l * 0.35, 0.12 if kind == GRAIN else 0.36, Vector3(l, l * randf_range(0.6, 1.0), l * randf_range(0.5, 0.9)), randf_range(8.0, 30.0), c)

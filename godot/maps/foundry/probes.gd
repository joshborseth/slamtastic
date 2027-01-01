extends Resource
## The baked probes of a map, as Godot's LightmapGIData wants them. They are kept here because Godot cannot save that class without a graphics card.
## Written by tools/godot/look.ts. `data()` hands them to a LightmapGI.

@export var bounds: AABB
@export var points: PackedVector3Array
## Nine colours a point, the first four in use.
@export var sh: PackedColorArray
@export var tetrahedra: PackedInt32Array
@export var bsp: PackedInt32Array

func data() -> LightmapGIData:
	var d := LightmapGIData.new()
	d.set("probe_data", {"bounds": bounds, "points": points, "tetrahedra": tetrahedra, "bsp": bsp, "sh": sh, "interior": false, "baked_exposure": 1.0, "lightprobe_hash": 0})
	return d

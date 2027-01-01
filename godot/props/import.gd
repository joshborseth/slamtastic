@tool
extends EditorScenePostImport
## Dresses a prop as it comes in: the materials in our glb files are only names, of files in res://props/m or, for surfaces of the map, in res://surfaces.

func _post_import(scene: Node) -> Object:
	for node in scene.get_children():
		var it := node as MeshInstance3D
		if it == null or it.mesh == null: continue
		for i in it.mesh.get_surface_count():
			var mat := it.mesh.surface_get_material(i)
			var path := "res://props/m/%s.tres" % (mat.resource_name if mat else "")
			if not ResourceLoader.exists(path): path = path.replace("props/m", "surfaces")
			if ResourceLoader.exists(path): it.mesh.surface_set_material(i, load(path))
			else: push_error("%s: no material %s" % [get_source_file(), path])
	return scene

@tool
extends EditorScenePostImport
## Dresses a prop as it comes in: the names of the materials in our glb files are the names of files in res://props/m/ (tools/godot/props.py writes both).

func _post_import(scene: Node) -> Object:
	for node in scene.get_children():
		var it := node as MeshInstance3D
		if it == null or it.mesh == null: continue
		for i in it.mesh.get_surface_count():
			var mat := it.mesh.surface_get_material(i)
			var path := "res://props/m/%s.tres" % (mat.resource_name if mat else "")
			if ResourceLoader.exists(path): it.mesh.surface_set_material(i, load(path))
			else: push_error("%s: no material %s" % [get_source_file(), path])
	return scene

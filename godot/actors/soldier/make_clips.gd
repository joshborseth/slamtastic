extends SceneTree
## Makes the AnimationLibraries of the soldiers out of what tools/godot/soldier/clips.ts has written down. Run by tools/godot/soldier/build.sh:
##   godot --headless --path godot --script res://actors/soldier/make_clips.gd -- <folder with clips_*.json> <res:// folder for the libraries>

func _init() -> void:
	var a := OS.get_cmdline_user_args()
	for part: String in ["legs", "ripsaw", "hornet", "verdict", "sidekick", "fall"]:
		var all: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("%s/clips_%s.json" % [a[0], part]))
		var lib := AnimationLibrary.new()
		for c: Dictionary in all.clips:
			lib.add_animation((c.name as String).get_slice("/", 1), _clip(c))
		if part == "legs":
			lib.set_meta("strides", all.strides)
		for g: String in all.guns:
			lib.set_meta("at", all.guns[g].at)
		var to := "%s/%s.res" % [a[1], part]
		var err := ResourceSaver.save(lib, to, ResourceSaver.FLAG_COMPRESS)
		print(to, " ", lib.get_animation_list().size(), " clips, ", FileAccess.get_file_as_bytes(to).size() / 1024, " KB", "" if err == OK else " FAILED %d" % err)
	quit()

func _clip(c: Dictionary) -> Animation:
	var o := Animation.new()
	o.length = maxf(c.long, 0.001)
	o.loop_mode = Animation.LOOP_LINEAR if c.loop else Animation.LOOP_NONE
	o.step = 1.0 / 30.0
	var frames: int = c.frames
	for name: String in c.tracks:
		var v: Array = c.tracks[name]
		var turns := name.ends_with(":t")
		var t := o.add_track(Animation.TYPE_ROTATION_3D if turns else Animation.TYPE_POSITION_3D)
		o.track_set_path(t, "Skeleton3D:" + name.get_slice(":", 0))
		o.track_set_interpolation_loop_wrap(t, false)
		for f in frames:
			var at: float = o.length * f / maxf(frames - 1, 1)
			if turns:
				o.rotation_track_insert_key(t, at, Quaternion(v[f * 4], v[f * 4 + 1], v[f * 4 + 2], v[f * 4 + 3]).normalized())
			else:
				o.position_track_insert_key(t, at, Vector3(v[f * 3], v[f * 3 + 1], v[f * 3 + 2]))
	o.optimize(0.001, 0.001, 4)
	return o

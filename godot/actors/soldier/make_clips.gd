extends SceneTree
## Makes the AnimationLibraries of the soldiers out of what tools/godot/soldier/clips.ts has written down. Run by tools/godot/soldier/build.sh:
##   godot --headless --path godot --script res://actors/soldier/make_clips.gd -- <folder with clips_*.json> <res:// folder for the libraries>

## The middle of everything a joint does, as a sum of its turns.
var _middle: Dictionary = {}

func _init() -> void:
	var a := OS.get_cmdline_user_args()
	for part: String in ["legs", "ripsaw", "hornet", "verdict", "sidekick", "fall"]:
		var all: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("%s/clips_%s.json" % [a[0], part]))
		var lib := AnimationLibrary.new()
		for c: Dictionary in all.clips:
			lib.add_animation((c.name as String).get_slice("/", 1), _clip(c))
			if part != "fall":
				_gather(c)
		if part == "legs":
			lib.set_meta("strides", all.strides)
			lib.set_meta("beats", all.beats)
		for g: String in all.guns:
			lib.set_meta("at", all.guns[g].at)
		var to := "%s/%s.res" % [a[1], part]
		var err := ResourceSaver.save(lib, to, ResourceSaver.FLAG_COMPRESS)
		print(to, " ", lib.get_animation_list().size(), " clips, ", FileAccess.get_file_as_bytes(to).size() / 1024, " KB", "" if err == OK else " FAILED %d" % err)
	# Godot mixes turns as they are seen from a rest, and always the short way round. Seen from a straight leg a deep knee with a twist is half a turn
	# away, and then two clips that are nearly the same are mixed by opposite ways. So the rest it gets is the middle of what each joint does.
	var rest := Animation.new()
	rest.length = 0.001
	for name: String in _middle:
		var t := rest.add_track(Animation.TYPE_ROTATION_3D)
		rest.track_set_path(t, "Skeleton3D:" + name)
		var q: Vector4 = (_middle[name] as Vector4).normalized()
		rest.rotation_track_insert_key(t, 0.0, Quaternion(q.x, q.y, q.z, q.w))
	var only := AnimationLibrary.new()
	only.add_animation("RESET", rest)
	print("rest: ", error_string(ResourceSaver.save(only, a[1] + "/rest.res", ResourceSaver.FLAG_COMPRESS)))
	quit()

func _gather(c: Dictionary) -> void:
	for track: String in c.tracks:
		var name := track.get_slice(":", 0)
		if not track.ends_with(":t") or name in ["waist", "ribs", "gun"]:
			continue
		var v: Array = c.tracks[track]
		for f in range(0, v.size(), 4):
			var q := Vector4(v[f], v[f + 1], v[f + 2], v[f + 3])
			var m: Vector4 = _middle.get(name, Vector4.ZERO)
			_middle[name] = m + (q if m.dot(q) >= 0.0 else -q)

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

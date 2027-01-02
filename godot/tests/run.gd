extends Node
## Runs every test under res://tests and leaves with 0 if all passed. See tests/slam_test.gd.

func _ready() -> void:
	var only: Array = Array(OS.get_cmdline_user_args())
	var files: Array[String] = []
	_find("res://tests", files)
	files.sort()
	var bad := 0
	var ran := 0
	var none := 0
	for f in files:
		if not only.is_empty() and not only.any(func(o: String) -> bool: return f.contains(o)):
			continue
		var script: GDScript = load(f)
		# One that does not parse is there, but empty.
		if script == null or not script.get_script_method_list().any(func(m: Dictionary) -> bool: return m.name.begins_with("test_")):
			print("FAIL  %s does not load, or has no tests" % f)
			bad += 1
			continue
		for method in script.get_script_method_list():
			var name: String = method.name
			if not name.begins_with("test_"):
				continue
			var t: SlamTest = script.new()
			var began := Time.get_ticks_msec()
			await t.call(name)
			ran += 1
			var took := Time.get_ticks_msec() - began
			if t.failed.is_empty() and t.checks == 0:
				# Something it needs is not there, or it is one of the long ones: that is no "ok".
				none += 1
				print("skip  %s %s looked at nothing" % [f.get_file(), name])
			elif t.failed.is_empty():
				print("ok    %s %s (%d checks, %d ms)" % [f.get_file(), name, t.checks, took])
			else:
				bad += 1
				print("FAIL  %s %s" % [f.get_file(), name])
				for line in t.failed.slice(0, 12):
					print("        ", line)
				if t.failed.size() > 12:
					print("        ... and %d more" % (t.failed.size() - 12))
	print("%d tests, %d failed%s" % [ran, bad, ", %d looked at nothing" % none if none > 0 else ""])
	get_tree().quit(1 if bad > 0 or ran == 0 else 0)

func _find(dir: String, out: Array[String]) -> void:
	# ResourceLoader and not DirAccess: in an exported game the files have other names.
	for f in ResourceLoader.list_directory(dir):
		if f.ends_with("/"):
			_find(dir.path_join(f), out)
		elif f.begins_with("test_") and f.ends_with(".gd"):
			out.append(dir.path_join(f))

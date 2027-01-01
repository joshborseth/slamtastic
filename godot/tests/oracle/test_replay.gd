extends SlamTest
## Whole matches of the original, call by call, made again with the rules in GDScript: see replay.gd.
## Here are a few telling seconds of each. The matches from beginning to end are too big for the repository; make them with
##    for m in hardpoint search control team monkeys; do bun tools/godot/oracle.ts match $m; done
## and play them with  SLAM_ORACLE=~/.cache/slamtastic-godot/oracle TEST_TIMEOUT=3600 godot/tools/test.sh replay
## SLAM_ONLY=hardpoint plays only that one, and SLAM_PART=2/8 only every eighth piece from the third on, so that eight can share the work.

func test_hardpoint() -> void:
	_play("hardpoint")

func test_search_and_destroy() -> void:
	_play("search")

func test_control() -> void:
	_play("control")

func test_team_deathmatch() -> void:
	_play("team")

## Nobody thinks here: eight seats press any keys at all, which gets them into every corner.
func test_monkeys() -> void:
	_play("monkeys")

func _play(name: String) -> void:
	var only := OS.get_environment("SLAM_ONLY")
	if only != "" and only != name:
		ok(true)
		return
	var dir := OS.get_environment("SLAM_ORACLE")
	var file := (dir if dir != "" else "res://tests/oracle").path_join("match_%s.bin.gz" % name)
	if not FileAccess.file_exists(file):
		ok(false, "there is no %s" % file)
		return
	# A shell of `drive` that only complains leaves everybody where they are.
	if not _written():
		print("      skipped %s: Slam.drive and Slam.tick are not written yet" % name)
		return
	var r := SlamReplay.new(SlamMapData.load_map("foundry").world)
	var part := OS.get_environment("SLAM_PART").split("/")
	if part.size() == 2:
		r.play(file, int(part[0]), int(part[1]))
	else:
		r.play(file)
	checks += r.calls
	ok(r.calls > 0, "nothing was played")
	# Where a shoulder just touches a wall, or two faces lie in one plane, the last bit of a number decides, and we have more bits. It makes a millimetre, or says which of
	# two bodies in one place a bullet met first. In whole matches that happens now and then, and for some steps in a row to somebody who slides along a turned wall. The
	# short ones have none of it.
	if r.bad > (r.calls / 1000 if dir != "" else 0):
		failed.append_array(r.report())
	else:
		for line in r.report():
			print("      let go: ", line)
	var times := ""
	for k: String in r.spent:
		times += "  %s %.0f us (most %d)" % [k, float(r.spent[k][0]) / r.spent[k][1], r.spent[k][2]]
	print("      %s: %d calls, %d of them not the same,%s" % [name, r.calls, r.bad, times])

func _written() -> bool:
	var src: String = (load("res://sim/slam.gd") as GDScript).source_code
	return not src.contains("is not written yet")

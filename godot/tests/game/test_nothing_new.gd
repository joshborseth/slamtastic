extends SlamTest
## Plays the fight of the benchmark (bench/bench_fight.gd) from end to end and looks at what comes into being in it. Nothing may: whatever is made in the middle of a fight, a mesh, a letter, a scene
## read from the disk, stops the picture of whoever shoots, and it is made behind the loading screen instead (game/warm.gd).
##
## Without a screen Godot has no card and compiles nothing. What can be counted here is what the game itself makes. The card's own side of it, pipelines and memory, is counted by
## `bench/strict.sh`, which plays the same fight with drawing done by the processor.

const LONG: float = 21.0
const STEP: float = 1.0 / 60.0

func test_the_fight_makes_nothing_new() -> void:
	await _play(SlamK.M_ZONE, LONG)

func test_the_bomb_makes_nothing_new() -> void:
	await _play(SlamK.M_FUSE, 7.0)

func _play(mode: int, long: float) -> void:
	var tree := Engine.get_main_loop() as SceneTree
	await tree.process_frame
	var map := SlamMapData.load_map("foundry")
	var f := BenchFight.new(map, mode, long)
	MatchWarm.always = true
	MatchWarm._done.clear()
	var lobby: Dictionary = Net.lobby
	Net.lobby = f.lobby()
	seed(1)
	var game := ClientGame.new()
	tree.root.add_child(game)
	await game.begin(f.info)
	if game.pilot != null:
		game.pilot.free()
		game.pilot = null
	game.client.hold(BenchFight.Replay.new(f.moves))
	game.set_process(false)
	seed(2)
	var was := _count()
	var t := 0.0
	var next := 0
	var told: Array[int] = []
	game.view.happened.connect(func(e: SlamEvent) -> void: told.append(e.kind))
	var new: PackedStringArray = []
	while t < long:
		told.clear()
		t += STEP
		while next < f.news.size() and t >= next * SlamK.DT + (Bench.LINE if next > 0 else 0.0):
			game.client.hear(f.news[next], t)
			next += 1
		if game.client.last != null:
			game.view.eyes = game.eyes.call("choose")
			game.client.frame(t, STEP)
		await tree.process_frame
		var now := _count()
		for k: String in now:
			if now[k] > was[k]:
				new.append("%s: %d more %s (events %s)" % [snappedf(t, 0.01), now[k] - was[k], k, told])
			was[k] = maxi(was[k], now[k])
	eq(new.size(), 0, "made in the middle of it:\n            " + "\n            ".join(new.slice(0, 20)))
	ok(game.client.steps > long * 50.0, "the fight was played: %d steps" % game.client.steps)
	game.free()
	Net.lobby = lobby
	MatchWarm.always = false
	await tree.process_frame

## What there is now of everything that takes a moment to make.
static func _count() -> Dictionary:
	var out := { "shapes of the HUD": HudInk.made, "nodes": int(Performance.get_monitor(Performance.OBJECT_NODE_COUNT)), "files from the disk": int(Performance.get_monitor(Performance.OBJECT_RESOURCE_COUNT)) }
	var ts := TextServerManager.get_primary_interface()
	var letters := 0
	var pages := 0
	for font in HudInk.fonts():
		for rid in font.get_rids():
			for size in ts.font_get_size_cache_list(rid):
				letters += ts.font_get_glyph_list(rid, size).size()
				pages += ts.font_get_texture_count(rid, size)
	out["letters"] = letters
	out["sheets of letters"] = pages
	return out

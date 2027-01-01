extends SlamTest
## What is drawn behind the loading screen: everything once, and afterwards all is as it was.

func test_everything_is_shown_once_and_put_back() -> void:
	var tree := Engine.get_main_loop() as SceneTree
	await tree.process_frame
	MatchWarm.always = true
	MatchWarm._done.clear()
	var game := ClientGame.new()
	var hidden := MeshInstance3D.new()
	hidden.mesh = BoxMesh.new()
	hidden.visible = false
	game.add_child(hidden)
	tree.root.add_child(game)
	await MatchWarm.run(game, "one")
	ok(not hidden.visible, "the node itself was never touched")
	await tree.process_frame
	await tree.process_frame
	ok(game.find_children("*", "MatchWarm", true, false).is_empty() and not game.has_node("Warm"), "nothing of it stays")
	var at := Time.get_ticks_msec()
	await MatchWarm.run(game, "one")
	ok(Time.get_ticks_msec() == at or not game.has_node("Warm"), "the second match on the same map does not wait")
	game.free()
	MatchWarm.always = false

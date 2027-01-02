extends SlamTest
## People who are gone without a word must not keep others out.

## More come and vanish than there is room for on the line, and then somebody who means it knocks.
func test_the_vanished_leave_their_place() -> void:
	var tree := Engine.get_main_loop() as SceneTree
	var s := NetServer.new()
	s.silent_ms = 300
	var port := randi_range(20000, 60000)
	eq(s.listen(port), OK, "a server")
	var kept: Array[ENetMultiplayerPeer] = []
	var got := 0
	for wave in 4:
		var all: Array[ENetMultiplayerPeer] = []
		for i in 8:
			var p := ENetMultiplayerPeer.new()
			p.create_client("127.0.0.1", port, 3)
			all.append(p)
		var in_ := await _until(tree, s, all, 5000)
		got += in_
		# From here on nothing is heard of them, and they hear nothing.
		kept.append_array(all)
		var until := Time.get_ticks_msec() + 2500
		while Time.get_ticks_msec() < until:
			s.step()
			await tree.process_frame
	eq(got, 32, "everybody got a line, also after 24 had vanished")
	for p in kept:
		p.close()
	s.close()

## Says hello for all of them, and how many the server knows in the end.
func _until(tree: SceneTree, s: NetServer, all: Array[ENetMultiplayerPeer], ms: int) -> int:
	var until := Time.get_ticks_msec() + ms
	var said: Array[ENetMultiplayerPeer] = []
	while Time.get_ticks_msec() < until and said.size() < all.size():
		s.step()
		for p in all:
			if p.get_connection_status() == MultiplayerPeer.CONNECTION_DISCONNECTED:
				continue
			p.poll()
			if p.get_connection_status() == MultiplayerPeer.CONNECTION_CONNECTED and not said.has(p):
				said.append(p)
				var b := PackedByteArray([NetServer.TALK])
				b.append_array(var_to_bytes({ "t": "hello", "v": NetServer.VERSION, "wire": MatchWire.VERSION, "made": ProjectSettings.get_setting("application/config/version"), "name": "Gone", "gun": 0 }))
				p.set_target_peer(1)
				p.put_packet(b)
				p.poll()
		await tree.process_frame
	return said.size()

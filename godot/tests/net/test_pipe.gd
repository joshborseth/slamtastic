extends SlamTest
## The pipe alone. Whoever listens may close it and let go of it out of any of its signals, which is what `Net` does when the line is lost:
## the engine is then in the middle of `poll` of the very thing that is closed, and goes on with it afterwards.

## Somebody who holds the only reference to a pipe, as `Net` does, and throws it away when something happens.
class Holder:
	extends RefCounted
	var pipe: NetPipe
	var came: int = 0
	var gone: int = 0
	var got: Array[String] = []
	## Which signal makes it let go: "came", "got", "gone" or "".
	var ends_on: String

	func _init(p: NetPipe, on: String) -> void:
		pipe = p
		ends_on = on
		p.came.connect(func(_id: int) -> void:
			came += 1
			_end("came"))
		p.got.connect(func(_id: int, b: PackedByteArray) -> void:
			got.append(b.get_string_from_utf8())
			_end("got"))
		p.gone.connect(func(_id: int) -> void:
			gone += 1
			_end("gone"))

	func _end(what: String) -> void:
		if what == ends_on and pipe != null:
			var p := pipe
			pipe = null
			p.close()

	func poll() -> void:
		if pipe != null:
			pipe.poll()

func _serve(web: bool) -> Array:
	for i in 50:
		var port := NetStage.a_port()
		var p := NetPipe.serve(port, web)
		if p != null:
			return [p, port]
	return []

func _ends(web: bool, on: String, times: int) -> void:
	var made := _serve(web)
	var server: NetPipe = made[0]
	var at := [0]
	server.came.connect(func(id: int) -> void:
		at[0] = id
		server.send(id, "hello".to_utf8_buffer()))
	var right := 0
	for i in times:
		at[0] = 0
		var h := Holder.new(NetPipe.reach(("ws://127.0.0.1:%d" if web else "127.0.0.1:%d") % made[1]), on)
		var till := Time.get_ticks_msec() + 5000
		var cut := false
		while h.pipe != null and Time.get_ticks_msec() < till:
			server.poll()
			if at[0] != 0 and not cut and on == "gone" and h.got.size() == 1:
				cut = true
				server.drop(at[0])
			h.poll()
			# What has been let go is somebody else's by now.
			var other: Array[PackedByteArray] = []
			for k in 8:
				var b := PackedByteArray()
				b.resize(64 << k)
				b.fill(255)
				other.append(b)
			OS.delay_usec(50)
		if h.pipe == null and h.came == 1 and h.gone == (1 if on == "gone" else 0):
			right += 1
		server.poll()
	eq(right, times, "%s, closed on `%s`" % ["web" if web else "ENet", on])
	server.close()

func test_closed_when_the_line_is_gone() -> void:
	_ends(false, "gone", 150)
	_ends(true, "gone", 50)

func test_closed_as_soon_as_it_is_there() -> void:
	_ends(false, "came", 100)
	_ends(true, "came", 50)

func test_closed_by_what_it_says() -> void:
	_ends(false, "got", 100)
	_ends(true, "got", 50)

## The other end hangs up, and this one has not looked yet and goes on talking.
func test_talking_to_somebody_who_has_hung_up() -> void:
	for web: bool in [false, true]:
		var made := _serve(web)
		var server: NetPipe = made[0]
		var h := Holder.new(NetPipe.reach(("ws://127.0.0.1:%d" if web else "127.0.0.1:%d") % made[1]), "gone")
		var till := Time.get_ticks_msec() + 5000
		while (h.came == 0 or server.ids.is_empty()) and Time.get_ticks_msec() < till:
			server.poll()
			h.poll()
		server.close()
		for i in 200:
			if h.pipe == null:
				break
			h.pipe.send(1, "still there?".to_utf8_buffer(), NetPipe.ANY)
			h.poll()
			OS.delay_msec(1)
		eq([h.came, h.gone, h.pipe], [1, 1, null], "web" if web else "ENet")

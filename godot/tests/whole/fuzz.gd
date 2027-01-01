extends Node
## Clients that have been taken apart, against a server that plays: -- --port 5290 [--seconds 60] [--seed 1]
## They connect, some say who they are and some do not, and then they send whatever comes to mind. tests/whole/server.tscn is the other side, and a robot of tests/whole/client.tscn
## should not notice anything.

var _dice := RandomNumberGenerator.new()
var _port: int
var _bads: Array[Bad] = []
var _end: int = 0
var _left: Dictionary[String, int] = {}
var _sent: int = 0

class Bad:
	extends RefCounted
	var pipe: NetPipe
	var kind: int
	var run: int = -1
	var on: bool = false
	var seq: int = 1
	var till: int

func _ready() -> void:
	var a := OS.get_cmdline_user_args()
	_port = int(a[a.find("--port") + 1])
	_dice.seed = int(a[a.find("--seed") + 1]) if a.has("--seed") else 1
	_end = Time.get_ticks_msec() + 1000 * (int(a[a.find("--seconds") + 1]) if a.has("--seconds") else 60)

static func talk(m: Variant) -> PackedByteArray:
	var out := PackedByteArray([NetServer.TALK])
	out.append_array(var_to_bytes(m))
	return out

func _connect_one(kind: int) -> void:
	var b := Bad.new()
	b.kind = kind
	b.till = Time.get_ticks_msec() + _dice.randi_range(2000, 15000)
	b.pipe = NetPipe.reach(("ws://127.0.0.1:%d" if _dice.randi() % 3 == 0 else "127.0.0.1:%d") % _port)
	if b.pipe == null:
		return
	b.pipe.came.connect(func(_id: int) -> void:
		b.on = true
		if kind != 0:
			b.pipe.send(1, talk({ "t": "hello", "v": NetServer.VERSION, "wire": MatchWire.VERSION, "made": ProjectSettings.get_setting("application/config/version"), "name": "Mal", "gun": _dice.randi() % 9 })))
	b.pipe.got.connect(func(_id: int, bytes: PackedByteArray) -> void:
		if bytes[0] == NetServer.TALK:
			var m: Variant = bytes_to_var(bytes.slice(1))
			if m is Dictionary and m.t == "load":
				b.run = m.run
				b.pipe.send(1, talk({ "t": "loaded", "run": m.run }))
			if m is Dictionary and m.t == "bye":
				_left[m.why] = _left.get(m.why, 0) + 1)
	b.pipe.gone.connect(func(_id: int) -> void: b.till = 0)
	_bads.append(b)

func _junk(n: int) -> PackedByteArray:
	var out := PackedByteArray()
	out.resize(n)
	for i in n:
		out[i] = _dice.randi() & 255
	return out

func _value(deep: int = 0) -> Variant:
	match _dice.randi() % (12 if deep < 4 else 8):
		0: return null
		1: return _dice.randi() - 0x7FFFFFFF
		2: return [NAN, INF, -INF, 1e300, -0.0][_dice.randi() % 5]
		3: return "x".repeat(_dice.randi() % 400)
		4: return Vector3(NAN, 1, 2)
		5: return -9223372036854775807
		6: return true
		7: return NodePath("../../..")
		8: return [_value(deep + 1), _value(deep + 1)]
		9: return { _value(deep + 1): _value(deep + 1) }
		10: return PackedFloat32Array([1, 2])
		_: return { "t": _value(deep + 1), "id": _value(deep + 1) }

func _moves(b: Bad) -> PackedByteArray:
	var l: Array[SlamCmd] = []
	for i in _dice.randi_range(1, 60):
		var c := SlamCmd.new()
		b.seq += [0, 1, 1, 1, 5, -3, 1000000][_dice.randi() % 7]
		c.seq = maxi(0, b.seq)
		c.keys = _dice.randi() & 0xFFFF & ~SlamK.IDLE
		c.mx = _dice.randf_range(-9, 9)
		c.my = _dice.randf_range(-9, 9)
		c.yaw = [0.0, 1e5, -1e5, 3.0, NAN, 1e38][_dice.randi() % 6]
		c.pitch = [0.0, 1e38, -1e38, 1.0, INF][_dice.randi() % 5]
		c.view = [0.0, 1e38, -1e38, 500.0, 4294967296.0][_dice.randi() % 5]
		c.late = _dice.randi()
		l.append(c)
	var out := PackedByteArray([NetServer.MOVES, b.run & 255])
	out.append_array(MatchWire.pack_commands(l))
	return out

## Every other one knows how to write, so that the server does not hang up on them at their first word, and says things that make no sense.
func _one(b: Bad) -> PackedByteArray:
	var what := _dice.randi() % 14
	if b.kind < 2 and [0, 1, 7].has(what):
		what = [2, 6, 13][_dice.randi() % 3]
	match what:
		0: return _junk(_dice.randi() % 64)
		1:
			var j := _junk(_dice.randi() % 1400)
			if not j.is_empty():
				j[0] = NetServer.TALK
			return j
		2: return _moves(b)
		3:
			var m := _moves(b)
			for i in 3:
				m[_dice.randi_range(2, m.size() - 1)] = _dice.randi() & 255
			return m
		4:
			var m := _moves(b)
			return m.slice(0, _dice.randi() % m.size())
		5: return talk(_value())
		6: return talk({ "t": ["name", "team", "ready", "gun", "chat", "loaded", "setup", "bot", "unbot", "move", "kick", "hello", "start"][_dice.randi() % 13], "name": _value(), "team": _value(), "on": _value(), "gun": _value(), "text": _value(), "run": _value(), "changes": _value(), "seat": _value(), "id": _value() })
		7:
			# A list that says it is two thousand million long, and lists in lists in lists.
			var deep := PackedByteArray([NetServer.TALK])
			for i in _dice.randi() % 250:
				deep.append_array(PackedByteArray([28, 0, 0, 0, 255 if i % 2 else 1, 255 if i % 2 else 0, 255 if i % 2 else 0, 127 if i % 2 else 0]))
			return deep
		8: return PackedByteArray([NetServer.PONG, _dice.randi() & 255, _dice.randi() & 255, 0, 0])
		9: return PackedByteArray([NetServer.PONG])
		10: return PackedByteArray([NetServer.NEWS, b.run & 255]) + _junk(200)
		11: return PackedByteArray([NetServer.MOVES])
		12: return PackedByteArray([NetServer.MOVES, b.run & 255]) + _junk(30000 if _dice.randi() % 50 == 0 else 500)
		_: return talk({ "t": "chat", "text": "\u202e" + "a".repeat(_dice.randi() % 1500) })

func _process(_dt: float) -> void:
	var now := Time.get_ticks_msec()
	if now > _end:
		for b in _bads:
			b.pipe.close()
		print("FUZZ %d packets sent, goodbyes %s" % [_sent, _left])
		_end = now + 99999
		get_tree().quit(0)
		return
	if _bads.size() < 6 and _dice.randi() % 10 == 0:
		_connect_one(_dice.randi() % 4)
	# And what belongs to no connection at all.
	var loose := PacketPeerUDP.new()
	loose.set_dest_address("127.0.0.1", _port)
	loose.put_packet(_junk(_dice.randi_range(1, 1200)))
	if _dice.randi() % 30 == 0:
		var tcp := StreamPeerTCP.new()
		tcp.connect_to_host("127.0.0.1", _port)
		tcp.poll()
		if tcp.get_status() == StreamPeerTCP.STATUS_CONNECTED:
			tcp.put_data(_junk(3000))
	for b: Bad in _bads.duplicate():
		b.pipe.poll()
		if now > b.till:
			b.pipe.close()
			_bads.erase(b)
			continue
		if not b.on:
			continue
		# Some of them shout, most only talk nonsense.
		for i in 40 if b.kind == 3 and _dice.randi() % 20 == 0 else 2:
			var bytes := _one(b)
			if not bytes.is_empty():
				b.pipe.send(1, bytes, _dice.randi() % 3)
				_sent += 1

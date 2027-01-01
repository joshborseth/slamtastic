class_name NetBadLine
extends RefCounted
## A line as the internet has it, for one client of a test: UDP packets take `delay` ms each way, give or take `waver`, and some are lost or come twice.

var delay: float = 40.0
var waver: float = 20.0
var loss: float = 0.1
var twice: float = 0.02
var port: int = 0
var lost: int = 0
var carried: int = 0

var _front := PacketPeerUDP.new()
var _back := PacketPeerUDP.new()
var _known: bool = false
## [when, to the server, bytes]
var _under_way: Array[Array] = []
var _dice := RandomNumberGenerator.new()

func _init(server_port: int) -> void:
	_dice.seed = 5
	for i in 20:
		port = randi_range(21000, 59000)
		if _front.bind(port, "127.0.0.1") == OK:
			break
	_back.connect_to_host("127.0.0.1", server_port)
	NetStage.tree().process_frame.connect(_carry)
	NetStage.tree().physics_frame.connect(_carry)

func close() -> void:
	NetStage.tree().process_frame.disconnect(_carry)
	NetStage.tree().physics_frame.disconnect(_carry)
	_front.close()
	_back.close()

func _put(up: bool, bytes: PackedByteArray) -> void:
	carried += 1
	if _dice.randf() < loss:
		lost += 1
		return
	for i in 2 if _dice.randf() < twice else 1:
		_under_way.append([Time.get_ticks_msec() + delay + _dice.randf_range(-waver, waver), up, bytes])

func _carry() -> void:
	while _front.get_available_packet_count() > 0:
		var b := _front.get_packet()
		if not _known:
			_known = true
			_front.set_dest_address(_front.get_packet_ip(), _front.get_packet_port())
		_put(true, b)
	while _back.get_available_packet_count() > 0:
		_put(false, _back.get_packet())
	var now := Time.get_ticks_msec()
	var later: Array[Array] = []
	for p in _under_way:
		if p[0] > now:
			later.append(p)
		elif p[1]:
			_back.put_packet(p[2])
		else:
			_front.put_packet(p[2])
	_under_way = later

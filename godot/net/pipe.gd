class_name NetPipe
extends RefCounted
## One way for packets to travel: ENet (UDP) or WebSocket (TCP, for tunnels that carry nothing else), as the server or as a client.
##
## This uses Godot's `MultiplayerPeer`s, without the remote calls on top of them: a server takes messages from strangers, so the only thing
## they can reach is the one function that reads them, and several clients and a server fit into one process, which is what the tests do.

signal came(id: int)
signal gone(id: int)
signal got(id: int, bytes: PackedByteArray)

const PORT: int = 5290
## Lobby messages have channel 0 to themselves, so a lost one never holds up the match.
const LOOSE: int = 1
## SURE arrives, in order. NEWEST may be lost, and never arrives after a newer one. ANY may be lost and come in any order.
enum { SURE, NEWEST, ANY }
const _MODES: Array[MultiplayerPeer.TransferMode] = [MultiplayerPeer.TRANSFER_MODE_RELIABLE, MultiplayerPeer.TRANSFER_MODE_UNRELIABLE_ORDERED, MultiplayerPeer.TRANSFER_MODE_UNRELIABLE]
## More bytes than this waiting for a slow line: about a tenth of a second of snapshots.
const FULL: int = 8192

var peer: MultiplayerPeer
var web: bool
## Who is at the other end. A client has only the server there, 1.
var ids: Dictionary[int, bool] = {}
var _server: bool
## Who has come and who has gone since that was last told, and whether a client has been told that it is over.
var _new: Array[int] = []
var _old: Array[int] = []
var _over: bool = false

## A server on this port, or null and why not in `error`.
static func serve(port: int, over_web: bool) -> NetPipe:
	var p := NetPipe.new()
	p._server = true
	p.web = over_web
	var err: Error
	if over_web:
		var w := WebSocketMultiplayerPeer.new()
		p.peer = w
		err = w.create_server(port)
	else:
		var e := ENetMultiplayerPeer.new()
		p.peer = e
		err = e.create_server(port, 24, 3)
	return p._ready(err)

## The way to a server at `address` as somebody types it. Null if that is no address.
static func reach(address: String) -> NetPipe:
	var to := read_address(address)
	if to.is_empty():
		return null
	var p := NetPipe.new()
	p.web = to.web
	var err: Error
	if p.web:
		var w := WebSocketMultiplayerPeer.new()
		p.peer = w
		w.handshake_timeout = 10.0
		err = w.create_client(to.url)
	else:
		var e := ENetMultiplayerPeer.new()
		p.peer = e
		err = e.create_client(to.host, to.port, 3)
	return p._ready(err)

func _ready(err: Error) -> NetPipe:
	if err != OK:
		return null
	peer.peer_connected.connect(_on_came)
	peer.peer_disconnected.connect(_on_gone)
	return self

## What somebody types or pastes: "192.168.1.5", "host:5290", "[::1]:5290", "ws://host:5290", "wss://...", or the https link of a tunnel.
## ws:// without a port means ours, wss:// the usual one of a tunnel. {} if it is nothing of the kind.
static func read_address(address: String) -> Dictionary:
	var a := address.strip_edges()
	for pair: Array in [["https://", "wss://"], ["http://", "ws://"]]:
		if a.to_lower().begins_with(pair[0]):
			a = pair[1] + a.substr(pair[0].length())
	if a == "" or a.contains(" ") or a.contains("\n"):
		return {}
	var scheme := a.get_slice("://", 0).to_lower() if a.contains("://") else ""
	if scheme != "" and scheme != "ws" and scheme != "wss":
		return {}
	var rest := a.substr(scheme.length() + 3) if scheme != "" else a
	var path := ""
	if rest.contains("/"):
		path = rest.substr(rest.find("/"))
		rest = rest.substr(0, rest.find("/"))
	var host := rest
	var port := -1
	var colon := rest.rfind(":")
	if rest.begins_with("["):
		if not rest.contains("]"):
			return {}
		colon = rest.find("]:") + 1 if rest.contains("]:") else -1
	elif rest.count(":") > 1:
		colon = -1
	if colon >= 0:
		host = rest.substr(0, colon)
		var said := rest.substr(colon + 1)
		if not said.is_valid_int() or int(said) < 1 or int(said) > 65535:
			return {}
		port = int(said)
	if host.trim_prefix("[").trim_suffix("]") == "":
		return {}
	if scheme == "":
		return { "web": false, "host": host.trim_prefix("[").trim_suffix("]"), "port": port if port > 0 else PORT }
	if port < 0 and scheme == "ws":
		port = PORT
	return { "web": true, "url": "%s://%s%s%s" % [scheme, host, ":%d" % port if port > 0 else "", path if path != "" else "/"] }

## The engine says these two in the middle of its `poll`. Whoever hears of it may close the pipe and let go of it, and then the engine would go on in something that is no longer there,
## which takes the whole program down. So what it says is only written down here, and told in `poll` when the engine has come back from its own.
func _on_came(id: int) -> void:
	ids[id] = true
	_new.append(id)
	if web:
		# Small packets go at once instead of waiting for more.
		(peer as WebSocketMultiplayerPeer).get_peer(id).set_no_delay(true)
	else:
		var e := (peer as ENetMultiplayerPeer).get_peer(id)
		# ENet throws loose packets away by itself when a line wavers. The match is made for losses, but not for made ones.
		e.throttle_configure(5000, 32, 0)
		# Whoever loads a map says nothing for a while. Who is really gone is for the server and the client to say.
		e.set_timeout(64, 50000, 60000)

func _on_gone(id: int) -> void:
	if ids.erase(id):
		_old.append(id)

## Hands on everything that has come in: who is there, what they have said, and who is gone. Any of it may lead to this being closed, and then nothing more is told.
func poll() -> void:
	# Held here, so that it is there until the end whoever lets go of it.
	var p := peer
	if p == null:
		return
	p.poll()
	var new := _new
	var old := _old
	_new = []
	_old = []
	for id in new:
		if peer == p:
			came.emit(id)
	while peer == p and p.get_connection_status() != MultiplayerPeer.CONNECTION_DISCONNECTED and p.get_available_packet_count() > 0:
		var from := p.get_packet_peer()
		var bytes := p.get_packet()
		if ids.has(from) or old.has(from):
			got.emit(from, bytes)
	for id in old:
		if peer == p:
			gone.emit(id)
	# A client is told once that there is no server, also if it never got there.
	if peer == p and not _server and not _over and p.get_connection_status() == MultiplayerPeer.CONNECTION_DISCONNECTED:
		_over = true
		ids.clear()
		if not old.has(1):
			gone.emit(1)

## Whether a client is still on its way to the server.
func trying() -> bool:
	return peer != null and peer.get_connection_status() == MultiplayerPeer.CONNECTION_CONNECTING

func send(id: int, bytes: PackedByteArray, how: int = SURE) -> void:
	if peer == null or not ids.has(id) or peer.get_connection_status() != MultiplayerPeer.CONNECTION_CONNECTED:
		return
	# The other end may have hung up already, which is told with the next poll.
	if web and (peer as WebSocketMultiplayerPeer).get_peer(id).get_ready_state() != WebSocketPeer.STATE_OPEN:
		return
	peer.set_target_peer(id)
	peer.transfer_mode = _MODES[how]
	peer.transfer_channel = 0 if how == SURE else LOOSE
	peer.put_packet(bytes)

## Whether so much waits to go out that another snapshot would only come late. Only TCP piles things up.
func full(id: int) -> bool:
	return web and ids.has(id) and (peer as WebSocketMultiplayerPeer).get_peer(id).get_current_outbound_buffered_amount() > FULL

## Sends what has been put in right away, not with the next poll.
func flush() -> void:
	if peer != null and not web and not ids.is_empty():
		(peer as ENetMultiplayerPeer).host.flush()

## Cuts somebody off. Nothing more is heard of them, and what was sent last may not arrive.
func drop(id: int) -> void:
	if ids.erase(id) and peer != null:
		if not web:
			# The engine waits for them to agree, for as long as it waits for anything of theirs. Somebody who has vanished never does, and until then they have one of our few places.
			(peer as ENetMultiplayerPeer).get_peer(id).set_timeout(8, 500, 1500)
		peer.disconnect_peer(id, true)

func close() -> void:
	if peer == null:
		return
	flush()
	var p := peer
	peer = null
	ids.clear()
	p.close()
	# Whoever listens holds this pipe in turn, and two that hold each other are never let go.
	for sig: Signal in [came, gone, got, p.peer_connected, p.peer_disconnected]:
		for c in sig.get_connections():
			sig.disconnect(c.callable)

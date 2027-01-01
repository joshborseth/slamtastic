class_name MatchWire
extends RefCounted
## What goes over the line while a match is on: shared/net.ts, for a line that loses packets, doubles them and mixes them up (ENet, unreliable).
## All numbers are little-endian.
##
## MOVES, client to server, one packet for each step of the client:
##   u8   MOVES
##   u8   how many (n)
##   u32  the number of the last event the client has heard
##   n *  u32 seq, u16 keys, i8 mx * 127, i8 my * 127, f32 yaw, f32 pitch, f32 view
## The client puts its last `REPEAT` moves into every packet, the oldest first, so one that is lost costs nothing: the server takes those it does not know yet.
## Since a `SlamCmd` has a field `late` that only the server ever fills in, the number of the last event heard travels in there: the client sets
## `late` of the last move of the list to its `heard` before `pack_commands`, and `MatchHost.input` reads it out of what `read_commands` gives.
## A client plays its own moves as `round_off` leaves them, so both ends walk the same way.
##
## SNAPSHOT, server to client, one for each step of the match (`MatchHost.news`). One whose `tick` is not above that of the last one came late or twice, and its picture is thrown away
## (what happened in it is known already, or comes again):
##   u8   SNAPSHOT
##   u8   the seat it is for
##   u32  ack      the last move of this seat that has been made
##   u8   queued   moves that wait on the server
##   u8   owed     steps the others have seen without a move of this seat
##   u8   how many others, u8 how many events, u8 how many things in the air
##   own           SlamPlayer, tight
##   match         SlamMatch, tight
##   others        see "Somebody else"
##   air           see "In the air"
##   events        u32 the number of the first one (only if there are any), then see "Events"
##
## Tight: a record as its `put` writes it, in words of 32 bits. First two bits for each word, the first word in the lowest bits of the first byte:
##   0 the word is 0; 1 it is below 256, and one byte follows; 2 its lower half is 0 (1.0 or 100.0 as a float), and the upper two bytes follow; 3 all four follow.
## Then those bytes, word by word. Nothing is rounded: a player of 312 bytes takes about 100.
##
## Somebody else: 34 bytes, and one for each timer that runs.
##   u8   seat | team << 3 | alive << 4 | ground << 5 | slot << 6
##   i16  x, y, z * 256;  i8 vx, vy, vz * 4;  u16 yaw of a full turn;  i16 pitch * 10000 (both with the kick of the gun in them)
##   u8   height * 100;  u8 ads * 255;  u8 sprint * 255;  u8 hp, rounded up
##   u8   main | second << 4 (15 for no gun);  u8 rounds in the gun they hold
##   u8   nades | tacs << 2 | lethal << 4 | tac << 6
##   u16  which of `TIMERS` are not 0, then one byte for each of those, in that order
##   u8 kills, u8 deaths, u8 assists, u16 score, u16 damage, u16 obj_a, u16 obj_b
## `read_snapshot` makes a `SlamPlayer` of it in which everything that is not listed here is 0, and `active` is 1.
##
## In the air: 12 bytes each, 9 for a cloud.
##   u8   its place among the 24 | kind << 5
##   u8   by | 128 if it lies on stone
##   u8   t * 25 (what its fuse or a cloud has left)
##   i16  x, y, z * 256;  i8 vx, vy, vz * 4, which a cloud does not have
##
## Events: every event has a number, one higher than that of the one before it, over all matches a server ever plays. A snapshot tells this seat everything it has not
## said yet that it has heard, the oldest first, as much as fits. So nothing is lost with a packet. The client skips what it knows by the number (`MatchSnapshot.fresh`),
## so nothing comes twice. A client keeps its `heard` from one match to the next on the same server, and begins at 0 when it connects. Only what is a second old and was worth nothing but its moment (a shot, a step) is given up; kills, rounds and points wait for as long as it takes.
##   u8   kind | 64 if it has a `v` | 128 if it has a normal
##   u8   how far its number is from the one before it, counted from 0 (so almost always 0);  u8 how many steps ago it happened
##   u8   a, u8 b, [u16 v], i16 x, y, z * 256, [i16 nx, ny, nz * 256]

## Goes up when an old client can no longer talk to a server. For whoever shakes hands.
const VERSION: int = 1
const MOVES: int = 1
const SNAPSHOT: int = 2
## How many of its last moves a client puts into each packet. What is lost for longer than this is made up for by the server's guess.
const REPEAT: int = 8
## No more moves than this go into one packet, and no snapshot is longer than this many bytes: a packet of its own on every line there is.
const MOST_MOVES: int = 56
const MOST: int = 1180
const _MOVE: int = 20
const _HEAD: int = 11
## The longest something in `TIMERS` can be told: a byte of whole steps, 4.25 s. Only `spawn_t` goes up to 12.75 s, and `work` and `loose` are parts of 1.
const TIMERS: Array[StringName] = [&"reload_t", &"bolt_t", &"swap_t", &"melee_t", &"nade_t", &"tac_t", &"cook", &"slide_t", &"mantle_t", &"stun_t", &"safe_t", &"spawn_t", &"work", &"loose"]
const _SPAWN: int = 11
## How many of the unit of each timer make 1.
const _PER: Array[float] = [60.0, 60.0, 60.0, 60.0, 60.0, 60.0, 60.0, 60.0, 60.0, 60.0, 60.0, 20.0, 250.0, 255.0]

# ---- Moves ----

## A stick as it goes over the line.
static func round_stick(x: float) -> float:
	return roundf(clampf(x, -1.0, 1.0) * 127.0) / 127.0

static var _one: PackedFloat32Array = [0.0]
## A number as it is in 32 bits.
static func _f32(x: float) -> float:
	_one[0] = x
	return _one[0]

## Makes a move what the server will read. To be done before it is played ahead.
static func round_off(c: SlamCmd) -> void:
	c.mx = round_stick(c.mx)
	c.my = round_stick(c.my)
	c.yaw = _f32(c.yaw)
	c.pitch = _f32(c.pitch)
	c.view = _f32(maxf(c.view, 0.0))

static func pack_commands(list: Array[SlamCmd]) -> PackedByteArray:
	var from := maxi(0, list.size() - MOST_MOVES)
	var s := StreamPeerBuffer.new()
	s.put_u8(MOVES)
	s.put_u8(list.size() - from)
	s.put_u32(list[-1].late & 0xFFFFFFFF if not list.is_empty() else 0)
	for i in range(from, list.size()):
		var c := list[i]
		s.put_u32(c.seq & 0xFFFFFFFF)
		s.put_u16(c.keys & 0xFFFF)
		s.put_8(roundi(clampf(c.mx, -1.0, 1.0) * 127.0))
		s.put_8(roundi(clampf(c.my, -1.0, 1.0) * 127.0))
		s.put_float(c.yaw)
		s.put_float(c.pitch)
		s.put_float(c.view)
	return s.data_array

## The moves in a packet, or none if it is not one or has nonsense in it. `late` of each is the number of the last event their client has heard.
static func read_commands(bytes: PackedByteArray) -> Array[SlamCmd]:
	var out: Array[SlamCmd] = []
	if bytes.size() < 6 or bytes[0] != MOVES or bytes[1] > MOST_MOVES or bytes.size() != 6 + bytes[1] * _MOVE:
		return out
	var heard := bytes.decode_u32(2)
	for o in range(6, bytes.size(), _MOVE):
		var c := SlamCmd.new()
		c.seq = bytes.decode_u32(o)
		c.keys = bytes.decode_u16(o + 4) & 16383
		c.mx = maxi(bytes.decode_s8(o + 6), -127) / 127.0
		c.my = maxi(bytes.decode_s8(o + 7), -127) / 127.0
		c.yaw = bytes.decode_float(o + 8)
		c.pitch = bytes.decode_float(o + 12)
		c.view = bytes.decode_float(o + 16)
		c.late = heard
		if not is_finite(c.yaw) or not is_finite(c.pitch) or not is_finite(c.view) or absf(c.yaw) > 1e5:
			out.clear()
			return out
		c.view = maxf(0.0, c.view)
		out.append(c)
	return out

# ---- Small things ----

static func _place(x: float) -> int:
	return clampi(roundi(x * 256.0), -32767, 32767)

static func _speed(x: float) -> int:
	return clampi(roundi(x * 4.0), -127, 127)

static func _part(x: float) -> int:
	return clampi(roundi(x * 255.0), 0, 255)

## What runs is at least 1, so nobody takes it for over, and a whole number of steps stays one although no number of seconds is exact.
static func _left(x: float, per: float) -> int:
	return clampi(ceili(x * per - 0.25), 1, 255)

## The words of a record, as its `put` has written them into `full`.
static func put_tight(s: StreamPeerBuffer, full: PackedByteArray) -> void:
	var words := full.to_int32_array()
	var signs := PackedByteArray()
	signs.resize((words.size() + 3) >> 2)
	var from := s.get_position()
	s.put_data(signs)
	for i in words.size():
		var w := words[i]
		if w == 0:
			continue
		var how := 3
		if w > 0 and w < 256:
			how = 1
			s.put_u8(w)
		elif w & 0xFFFF == 0:
			how = 2
			s.put_u16((w >> 16) & 0xFFFF)
		else:
			s.put_32(w)
		signs[i >> 2] |= how << ((i & 3) * 2)
	var to := s.get_position()
	s.seek(from)
	s.put_data(signs)
	s.seek(to)

## A record of so many words, as its `take` reads it.
static func take_tight(s: StreamPeerBuffer, n: int) -> StreamPeerBuffer:
	var signs: PackedByteArray = s.get_data((n + 3) >> 2)[1]
	var words := PackedInt32Array()
	words.resize(n)
	if signs.size() == (n + 3) >> 2:
		for i in n:
			match (signs[i >> 2] >> ((i & 3) * 2)) & 3:
				1: words[i] = s.get_u8()
				2: words[i] = s.get_u16() << 16
				3: words[i] = s.get_32()
	var out := StreamPeerBuffer.new()
	out.data_array = words.to_byte_array()
	return out

# ---- Everybody else, and what is in the air ----

## One player as the others see them.
static func pack_seen(p: SlamPlayer, seat: int) -> PackedByteArray:
	var s := StreamPeerBuffer.new()
	s.put_u8(seat | (p.team & 1) << 3 | (p.alive & 1) << 4 | (p.ground & 1) << 5 | (p.slot & 1) << 6)
	s.put_16(_place(p.x))
	s.put_16(_place(p.y))
	s.put_16(_place(p.z))
	s.put_8(_speed(p.vx))
	s.put_8(_speed(p.vy))
	s.put_8(_speed(p.vz))
	s.put_u16(roundi(fposmod((p.yaw + p.kick_y) / TAU, 1.0) * 65536.0) & 0xFFFF)
	s.put_16(clampi(roundi((p.pitch + p.kick_p) * 10000.0), -32767, 32767))
	s.put_u8(clampi(roundi(p.height * 100.0), 0, 255))
	s.put_u8(_part(p.ads))
	s.put_u8(_part(p.sprint))
	s.put_u8(clampi(ceili(p.hp), 0, 255))
	s.put_u8(mini(p.main, 15) | mini(p.second, 15) << 4)
	s.put_u8(mini(p.ammo(), 255))
	s.put_u8(mini(p.nades, 3) | mini(p.tacs, 3) << 2 | (p.lethal & 3) << 4 | (p.tac & 3) << 6)
	var times: Array[float] = [p.reload_t, p.bolt_t, p.swap_t, p.melee_t, p.nade_t, p.tac_t, p.cook, p.slide_t, p.mantle_t, p.stun_t, p.safe_t, p.spawn_t, p.work, p.loose]
	var on := 0
	for k in times.size():
		if times[k] > 0.0:
			on |= 1 << k
	s.put_u16(on)
	for k in times.size():
		if times[k] > 0.0:
			s.put_u8(_left(times[k], _PER[k]))
	s.put_u8(mini(p.kills, 255))
	s.put_u8(mini(p.deaths, 255))
	s.put_u8(mini(p.assists, 255))
	s.put_u16(mini(p.score, 65535))
	s.put_u16(mini(p.damage, 65535))
	s.put_u16(mini(p.obj_a, 65535))
	s.put_u16(mini(p.obj_b, 65535))
	return s.data_array

## Reads one of them into its place among `seen`.
static func _take_seen(s: StreamPeerBuffer, seen: Array[SlamPlayer]) -> void:
	var b := s.get_u8()
	var p := seen[b & 7]
	p.active = 1
	p.team = b >> 3 & 1
	p.alive = b >> 4 & 1
	p.ground = b >> 5 & 1
	p.slot = b >> 6 & 1
	p.x = s.get_16() / 256.0
	p.y = s.get_16() / 256.0
	p.z = s.get_16() / 256.0
	p.vx = s.get_8() / 4.0
	p.vy = s.get_8() / 4.0
	p.vz = s.get_8() / 4.0
	p.yaw = s.get_u16() / 65536.0 * TAU
	p.pitch = s.get_16() / 10000.0
	p.height = s.get_u8() / 100.0
	p.ads = s.get_u8() / 255.0
	p.sprint = s.get_u8() / 255.0
	p.hp = s.get_u8()
	var guns := s.get_u8()
	p.main = guns & 15 if guns & 15 != 15 else SlamK.NO_GUN
	p.second = guns >> 4 if guns >> 4 != 15 else SlamK.NO_GUN
	p.set_ammo(s.get_u8())
	var held := s.get_u8()
	p.nades = held & 3
	p.tacs = held >> 2 & 3
	p.lethal = held >> 4 & 3
	p.tac = held >> 6
	var on := s.get_u16()
	for k in TIMERS.size():
		if on >> k & 1:
			p.set(TIMERS[k], s.get_u8() / _PER[k])
	p.kills = s.get_u8()
	p.deaths = s.get_u8()
	p.assists = s.get_u8()
	p.score = s.get_u16()
	p.damage = s.get_u16()
	p.obj_a = s.get_u16()
	p.obj_b = s.get_u16()

static func _put_proj(s: StreamPeerBuffer, q: SlamProj, k: int) -> void:
	s.put_u8(k | q.kind << 5)
	s.put_u8((q.by & 127) | (128 if q.stuck == SlamK.STONE else 0))
	s.put_u8(clampi(roundi(q.t * 25.0), 0, 255))
	s.put_16(_place(q.x))
	s.put_16(_place(q.y))
	s.put_16(_place(q.z))
	if q.kind != SlamK.T_CLOUD:
		s.put_8(_speed(q.vx))
		s.put_8(_speed(q.vy))
		s.put_8(_speed(q.vz))

static func _take_proj(s: StreamPeerBuffer, projs: Array[SlamProj]) -> void:
	var b := s.get_u8()
	if b & 31 >= projs.size():
		return
	var q := projs[b & 31]
	q.on = 1
	q.kind = b >> 5
	var by := s.get_u8()
	q.by = by & 127
	q.stuck = SlamK.STONE if by & 128 else 0
	q.t = s.get_u8() / 25.0
	q.x = s.get_16() / 256.0
	q.y = s.get_16() / 256.0
	q.z = s.get_16() / 256.0
	if q.kind != SlamK.T_CLOUD:
		q.vx = s.get_8() / 4.0
		q.vy = s.get_8() / 4.0
		q.vz = s.get_8() / 4.0

# ---- Events ----

## One event, without its number and age, which stand in front of it: those change from one snapshot to the next, this does not.
class Told:
	extends RefCounted
	var number: int
	var tick: int
	## Worth telling a second or more after it happened.
	var lasts: bool
	var head: int
	var rest: PackedByteArray

static func pack_event(e: SlamEvent, number: int, tick: int, lasts: bool) -> Told:
	var t := Told.new()
	t.number = number
	t.tick = tick
	t.lasts = lasts
	var s := StreamPeerBuffer.new()
	var straight := e.nx != 0.0 or e.ny != 0.0 or e.nz != 0.0
	t.head = e.kind | (64 if e.v != 0 else 0) | (128 if straight else 0)
	s.put_u8(e.a & 255)
	s.put_u8(e.b & 255)
	if e.v != 0:
		s.put_u16(mini(e.v, 65535))
	for x: float in [e.x, e.y, e.z]:
		s.put_16(_place(x))
	if straight:
		for x: float in [e.nx, e.ny, e.nz]:
			s.put_16(_place(x))
	t.rest = s.data_array
	return t

static func _take_event(s: StreamPeerBuffer) -> SlamEvent:
	var e := SlamEvent.new()
	var head := s.get_u8()
	e.kind = head & 63
	s.seek(s.get_position() + 2)
	e.a = s.get_u8()
	e.b = s.get_u8()
	if head & 64:
		e.v = s.get_u16()
	e.x = s.get_16() / 256.0
	e.y = s.get_16() / 256.0
	e.z = s.get_16() / 256.0
	if head & 128:
		e.nx = s.get_16() / 256.0
		e.ny = s.get_16() / 256.0
		e.nz = s.get_16() / 256.0
	return e

# ---- A snapshot ----

## What everybody hears alike after a step: made once for all of them.
class Scene:
	extends RefCounted
	var tick: int
	var m: PackedByteArray
	## By seat, empty for an empty one.
	var seen: Array[PackedByteArray]
	var projs: PackedByteArray
	var flying: int

static func pack_scene(m: SlamMatch, ps: Array[SlamPlayer], pr: Array[SlamProj]) -> Scene:
	var out := Scene.new()
	out.tick = m.tick
	var full := StreamPeerBuffer.new()
	m.put(full)
	var s := StreamPeerBuffer.new()
	put_tight(s, full.data_array)
	out.m = s.data_array
	for i in ps.size():
		out.seen.append(pack_seen(ps[i], i) if ps[i].active else PackedByteArray())
	var air := StreamPeerBuffer.new()
	for k in pr.size():
		if pr[k].on:
			_put_proj(air, pr[k], k)
			out.flying += 1
	out.projs = air.data_array
	return out

## `events` are those this seat is not known to have heard, the oldest first. As many go along as there is room for.
static func pack_snapshot(seat: int, ack: int, queued: int, owed: int, own: SlamPlayer, scene: Scene, events: Array[Told]) -> PackedByteArray:
	var s := StreamPeerBuffer.new()
	s.put_u8(SNAPSHOT)
	s.put_u8(seat)
	s.put_u32(ack & 0xFFFFFFFF)
	s.put_u8(mini(queued, 255))
	s.put_u8(mini(owed, 255))
	var others := 0
	for i in scene.seen.size():
		if i != seat and not scene.seen[i].is_empty():
			others += 1
	s.put_u8(others)
	s.put_u8(0)
	s.put_u8(scene.flying)
	var full := StreamPeerBuffer.new()
	own.put(full)
	put_tight(s, full.data_array)
	s.put_data(scene.m)
	for i in scene.seen.size():
		if i != seat and not scene.seen[i].is_empty():
			s.put_data(scene.seen[i])
	s.put_data(scene.projs)
	if events.is_empty():
		return s.data_array
	s.put_u32(events[0].number)
	var n := 0
	var before := events[0].number - 1
	for t in events:
		var gap := t.number - before - 1
		if n == 255 or gap > 255 or s.get_position() + 3 + t.rest.size() > MOST:
			break
		s.put_u8(t.head)
		s.put_u8(gap)
		s.put_u8(clampi(scene.tick - t.tick, 0, 255))
		s.put_data(t.rest)
		before = t.number
		n += 1
	var out := s.data_array
	out[9] = n
	return out

## What `MatchHost.news` packed, or null if this is no such thing.
## `into` is one that nobody needs any more, to be written over: making a new one, with everybody and everything that could fly in it, takes longer than reading it.
static func read_snapshot(bytes: PackedByteArray, into: MatchSnapshot = null) -> MatchSnapshot:
	if bytes.size() < _HEAD or bytes[0] != SNAPSHOT or bytes[1] >= SlamK.SEATS or bytes[8] >= SlamK.SEATS:
		return null
	var s := StreamPeerBuffer.new()
	s.data_array = bytes
	s.seek(1)
	var out := into if into != null else MatchSnapshot.new()
	if into != null:
		out.empty()
	out.seat = s.get_u8()
	out.ack = s.get_u32()
	out.queued = s.get_u8()
	out.owed = s.get_u8()
	s.seek(_HEAD)
	out.own.take(take_tight(s, SlamPlayer.FIELDS.size()))
	out.m.take(take_tight(s, SlamMatch.FIELDS.size()))
	out.tick = out.m.tick
	for i in bytes[8]:
		_take_seen(s, out.seen)
	out.seen[out.seat].copy_from(out.own)
	for k in bytes[10]:
		_take_proj(s, out.projs)
	if bytes[9]:
		var number := s.get_u32() - 1
		for i in bytes[9]:
			if s.get_position() + 11 > bytes.size():
				return null
			number += bytes[s.get_position() + 1] + 1
			out.numbers.append(number)
			out.ticks.append(out.tick - bytes[s.get_position() + 2])
			out.events.append(_take_event(s))
	return out if s.get_position() == bytes.size() else null

class_name ClientThrows
extends RefCounted
## What we throw ourselves. It leaves the hand when we throw it and flies by the server's own rules, so what the server tells of later is only how it ends.
## client/match/own.ts, without the semtex and the core.

## So many things of ours can be in the air at once, and where they lie among `view.projs`: at the end, where the server has nothing. It never has more than two for each seat.
const OWN: int = 4
const FROM: int = SlamK.NADES - OWN
## For so many steps we wait to hear of it from the server.
const HEAR: int = 90

## One of ours in the air.
class Flying:
	extends RefCounted
	## The place the server has given it, or -1 while we do not know, and the steps it has been away.
	var slot: int = -1
	var age: int = 0
	## How many steps it flew until its fuse was down, our move with which it left the hand, the step in which it did on the server, or -1, and whether it has gone off for us.
	var flew: int = 0
	var born: int = 0
	var left: int = -1
	var gone: bool = false

## Something of ours that went off and has thrown or stunned ourselves, and after which of our moves.
class Burst:
	extends RefCounted
	var seq: int
	var kind: int
	var at: Vector3
	var heard: bool = false
	## The step of the server in which it goes off there, or -1.
	var tick: int = -1

var air: Array[SlamProj] = []
var _own: Array[Flying] = []
var _bursts: Array[Burst] = []
var _c: ClientMatch
var _log := SlamLog.new()

func _init(c: ClientMatch) -> void:
	_c = c
	for k in OWN:
		air.append(SlamProj.new())
		_own.append(Flying.new())

func clear() -> void:
	for k in OWN:
		air[k].on = 0
	_bursts.clear()

## With each of our steps. `did` is what leaves the hand now, 3 for the lethal and 6 for the tactical, and `cook` what the fuse of a frag had left before it.
func step(did: int, cook: float) -> void:
	if did != 0:
		_log.clear()
		Slam.throw_out(_c.own, did, cook, air, _log)
		for e in _log.list:
			_own[e.b] = Flying.new()
			_own[e.b].born = _c.own.seq
			air[e.b].by = _c.me
			_put(e.b, 0.0)
			e.a = _c.me
			e.b += FROM
			_c.view.tell(e)
	_log.clear()
	Slam.roll_out(air, _c.world, _log)
	put(0.0)
	for e in _log.list:
		e.a += FROM
		_c.view.tell(e)
	for k in OWN:
		if air[k].on == 0:
			continue
		_own[k].age += 1
		if _own[k].age > HEAR and _own[k].slot < 0:
			_end(k)
		else:
			_burn(k)

## Nothing of ours has gone off of late that would have to do so again with a move made once more.
func quiet() -> bool:
	return _bursts.is_empty()

func _end(k: int) -> void:
	air[k].on = 0
	_own[k] = Flying.new()

## The fuse of one of ours is down. Where that reaches ourselves it is ours to feel in this very step, as the server has it: we are thrown and stunned with the bang, not
## when word of it comes back. Everything else about it is for the server to say.
func _burn(k: int) -> void:
	var q := air[k]
	var f := _own[k]
	var own := _c.own
	if q.t > 0.0:
		f.flew += 1
		return
	if f.gone or q.kind == SlamK.T_SMOKE or (_c.last != null and f.left >= 0 and _c.last.due(own.seq) < f.left + f.flew):
		return
	f.gone = true
	var b := Burst.new()
	b.seq = own.seq
	b.kind = q.kind
	b.at = Vector3(q.x, q.y, q.z)
	b.tick = -1 if f.left < 0 else f.left + f.flew
	var long := _burst(b)
	if long < 0.0:
		return
	_bursts.append(b)
	if q.kind == SlamK.T_STUN:
		_c.view.tell(SlamK.at(SlamK.E_POP, _c.me, SlamK.T_STUN, 0, q.x, q.y, q.z))
		_c.view.tell(SlamK.at(SlamK.E_DAZE, _c.me, _c.me, SlamK.whole(long * 100.0), own.x, own.y + 1.2, own.z))
	else:
		_c.view.tell(SlamK.at(SlamK.E_BLAST, _c.me, q.kind, 0, q.x, q.y, q.z))

func _burst(b: Burst) -> float:
	return Slam.burst(_c.own, _c.world, b.kind, b.at.x, b.at.y, b.at.z)

## Before our moves are made once more behind this news. On a bad line one of them may count for another step than it was made for, and what went off goes with the step.
func before(s: MatchSnapshot) -> void:
	for b in _bursts:
		if b.tick >= 0:
			b.seq = s.ack + b.tick - s.tick + s.owed

## Our move `seq` is made once more behind what the server said: what went off with it does so again.
func again(seq: int) -> void:
	for b in _bursts:
		if b.seq == seq:
			_burst(b)

## Something new from the server. True when it has been shown already.
func told(e: SlamEvent, s: MatchSnapshot) -> bool:
	match e.kind:
		SlamK.E_BLAST, SlamK.E_POP, SlamK.E_DAZE:
			if e.a != _c.me or (e.kind == SlamK.E_POP and e.b != SlamK.T_STUN) or (e.kind == SlamK.E_DAZE and e.b != e.a):
				return false
			for b in _bursts:
				if b.kind == SlamK.T_STUN and b.heard if e.kind == SlamK.E_DAZE else not b.heard and b.kind == e.b and b.at.distance_to(Vector3(e.x, e.y, e.z)) < 0.5:
					b.heard = true
					return true
		SlamK.E_BOUNCE:
			return has(e.a)
		SlamK.E_THROW:
			for k in OWN:
				if air[k].on and _own[k].slot == e.b:
					_end(k)
			if e.a != _c.me:
				return false
			var oldest := -1
			for k in OWN:
				if air[k].on and air[k].kind == e.v and _own[k].slot < 0 and (oldest < 0 or _own[k].age > _own[oldest].age):
					oldest = k
			if oldest >= 0:
				_own[oldest].slot = e.b
				_own[oldest].left = s.due(_own[oldest].born)
				return true
	return false

## After everything new in it: what the server has no more is over.
func settle(s: MatchSnapshot) -> void:
	if not _bursts.is_empty():
		_bursts = _bursts.filter(func(b: Burst) -> bool: return b.seq > s.ack - HEAR)
	for k in OWN:
		var slot := _own[k].slot
		if slot >= 0 and (s.projs[slot].on == 0 or s.projs[slot].kind == SlamK.T_CLOUD):
			_end(k)

## Whether what the server calls `slot` is a grenade that we fly ourselves.
func has(slot: int) -> bool:
	for k in OWN:
		if air[k].on and _own[k].slot == slot:
			return true
	return false

## Puts ours among `view.projs`, where they are `behind` seconds before the last step.
func put(behind: float) -> void:
	for k in OWN:
		_put(k, behind)

func _put(k: int, behind: float) -> void:
	var q := air[k]
	var to := _c.view.projs[FROM + k]
	if q.on == 0 or _own[k].gone:
		to.on = 0
		return
	to.copy_from(q)
	var late := 0.0 if q.t <= 0.0 else minf(SlamK.DT, behind)
	to.x -= q.vx * late
	to.y -= q.vy * late
	to.z -= q.vz * late

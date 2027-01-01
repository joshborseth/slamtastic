class_name ClientHits
extends RefCounted
## Our own hits. By the server's own rules we know whom a shot meets as it leaves the gun, and show it in that very frame. The server's word settles it.
## Only a kill waits for that word: a hit it does not confirm was a step too many, a kill would be a lie. client/match/hits.ts.

class Open:
	extends RefCounted
	var seq: int
	var seat: int
	var much: float

var _c: ClientMatch
## Hits the server has not answered yet.
var _open: Array[Open] = []
var _them: Array[SlamPose] = SlamFight.nobodies()
var _later: Array[SlamPose] = SlamFight.nobodies()

func _init(c: ClientMatch) -> void:
	_c = c

## Everyone who can be hit as they stood at `tick`, one body for each seat, the way the rules remember it. Who is not there has no height.
func _stood(out: Array[SlamPose], tick: float) -> void:
	for q in out:
		q.h = 0.0
	var now := _c.last
	var spared := -1 if now.m.ff else _c.own.team
	var r := ClientWalk.around(_c.snaps, tick)
	for i in SlamK.SEATS:
		var s := r.b.seen[i]
		# Whoever is down by the last word, or will be by what is still on its way, only stands in the picture any more.
		if i == _c.me or s.active == 0 or s.alive == 0 or s.team == spared or now.seen[i].alive == 0 or now.seen[i].hp <= _dealt(i):
			continue
		var p := r.a.seen[i] if r.a.seen[i].active else s
		var at := ClientWalk.place(p, s, r.k, r.late, _c.world)
		var o := out[i]
		o.x = at.x
		o.y = at.y
		o.z = at.z
		o.h = lerpf(s.height if ClientWalk.leapt(p, s) else p.height, s.height, r.k)
		var from := SlamFight.pose(p)
		var to := SlamFight.pose(s)
		o.lx = lerpf(from.lx, to.lx, r.k)
		o.lz = lerpf(from.lz, to.lz, r.k)

## The bodies our move `seq` can hit. Empty when nobody can be hurt now.
func aim(seq: int) -> Array[SlamPose]:
	var s := _c.last
	if s == null or s.m.phase != 1 or _c.own.alive == 0 or _c.snaps.is_empty():
		return []
	_stood(_them, _c.clock.tick)
	# On a long line somebody can still stand in our picture who has long been behind cover. The server does not count that, so it does not show either.
	var then := s.due(seq) - 1 - SlamK.GRACE
	if then > _c.clock.tick:
		_stood(_later, then)
		var p := _c.own
		for i in SlamK.SEATS:
			if _them[i].h > 0.0 and not SlamFight.shows(_c.world, p.x, p.y + p.height - SlamK.EYE, p.z, _later[i]):
				_them[i].h = 0.0
	return _them

func _dealt(seat: int) -> float:
	var n := 0.0
	for o in _open:
		if o.seat == seat:
			n += o.much
	return n

## A shot of ours, or the blade, met somebody: `e` is what `Slam.predict` says of it. False when it cannot hurt them, who have only just come back.
func guess(seq: int, e: SlamEvent) -> bool:
	if _c.last.seen[e.b].safe_t > 0.0:
		return false
	var o := Open.new()
	o.seq = seq
	o.seat = e.b
	o.much = e.v
	_open.append(o)
	return true

## The server says that we hit somebody, with a move up to `ack`. Whether that has been shown already.
func told(e: SlamEvent, ack: int) -> bool:
	for i in _open.size():
		if _open[i].seat == e.b and _open[i].seq <= ack:
			_open.remove_at(i)
			return true
	return false

## Forgets what the server did not confirm, once everything up to our move `ack` has been heard.
func settle(ack: int) -> void:
	if not _open.is_empty():
		_open = _open.filter(func(o: Open) -> bool: return o.seq > ack)

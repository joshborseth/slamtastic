class_name BotSights
extends RefCounted
## Who sees whom, for all bots of a match at once: `server/bots/sights.ts`. A look through the map is the dearest thing they do, so it is only made for pairs that could
## see each other at all, it holds for a moment, and there are only so many in one step.

## How near to the middle of a cloud a look must pass to end in it.
const THICK: float = SlamK.SMOKE_WIDE * 0.85
## The most looks of each side in one step. Whoever gets none any more goes by what they saw a moment ago. Each side has its own, or the one that is asked first would see more.
const MOST: int = 5

var g: BotGround
## The stand everybody is at, by seat, or -1 for who is down.
var on: PackedInt32Array = [-1, -1, -1, -1, -1, -1, -1, -1]

## The places among `MatchHost.pr` of the frags that are about to go off.
var frags: PackedInt32Array = []

var _ps: Array[SlamPlayer]
var _clouds: Array[Vector3] = []
var _when: PackedInt32Array = []
var _is: PackedByteArray = []
var _tick: int = -1
var _left: PackedInt32Array = [MOST, MOST]

func _init(ground: BotGround) -> void:
	g = ground
	_when.resize(64)
	_is.resize(64)
	forget()

func forget() -> void:
	_when.fill(-1000)
	_is.fill(0)
	on.fill(-1)
	_tick = -1

## To be told of every step before anything is asked.
func step(tick: int, ps: Array[SlamPlayer], pr: Array[SlamProj]) -> void:
	_tick = tick
	_ps = ps
	_left.fill(MOST)
	_clouds.clear()
	frags.clear()
	for k in pr.size():
		var q := pr[k]
		if q.on == 0:
			continue
		if q.kind == SlamK.T_FRAG:
			frags.append(k)
		elif q.kind == SlamK.T_CLOUD:
			_clouds.append(Vector3(q.x, q.y + 1.0, q.z))
	for i in SlamK.SEATS:
		var o := ps[i]
		if o.active == 0 or o.alive == 0:
			on[i] = -1
		elif on[i] < 0 or (tick + i) % 4 == 0:
			on[i] = g.stand(Vector3(o.x, o.y, o.z))

## Whether anything of seat `b` can be seen from where seat `a` looks from.
func sees(a: int, b: int) -> bool:
	var k := a * 8 + b
	var age := _tick - _when[k]
	if age < (2 if _is[k] else 4):
		return _is[k] == 1
	if not g.could(on[a], on[b]):
		_when[k] = _tick
		_is[k] = 0
		return false
	var p := _ps[a]
	if _left[p.team] <= 0:
		return _is[k] == 1 and age < 12
	var o := _ps[b]
	var eye := p.eye()
	var yes := false
	if SlamK.len2(o.x - p.x, o.z - p.z) < 75.0 and not smoked(eye, Vector3(o.x, o.y + o.height * 0.6, o.z)):
		_left[p.team] -= 1
		yes = g.see(eye, Vector3(o.x, o.y + o.height - 0.2, o.z))
		if not yes:
			_left[p.team] -= 1
			yes = g.see(eye, Vector3(o.x, o.y + o.height * 0.5, o.z))
	_when[k] = _tick
	_is[k] = 1 if yes else 0
	return yes

## Whether a cloud stands in between.
func smoked(a: Vector3, b: Vector3) -> bool:
	for c in _clouds:
		var d := b - a
		var l := d.length_squared()
		var t := clampf((c - a).dot(d) / l, 0.0, 1.0) if l > 0.0 else 0.0
		if (a + d * t).distance_to(c) < THICK:
			return true
	return false

class_name ClientWalk
extends RefCounted
## Where somebody stands in the picture, between two pieces of news or beyond the last. client/match/walk.ts. One of these for each seat; the static part is for everybody.

## News that does not come is guessed for so many steps: everyone goes on as they went. Longer than that says nothing any more.
const FAR: float = 15.0
## Higher than this is no step, in metres: they fell or came back into play.
const STEP: float = 0.6

## Two pieces of news around a moment, how far it is from the first to the second, and how many steps it lies past the last.
class Around:
	extends RefCounted
	var a: MatchSnapshot
	var b: MatchSnapshot
	var k: float
	var late: float

static func around(snaps: Array[MatchSnapshot], tick: float) -> Around:
	var out := Around.new()
	# From the newest back: the picture is never far behind it.
	var i := snaps.size() - 1
	while i > 0 and snaps[i].tick > tick:
		i -= 1
	out.a = snaps[i]
	out.b = snaps[i + 1] if snaps[i].tick <= tick and i + 1 < snaps.size() else snaps[i]
	out.k = clampf((tick - out.a.tick) / (out.b.tick - out.a.tick), 0.0, 1.0) if out.b.tick > out.a.tick else 0.0
	out.late = maxf(0.0, tick - out.b.tick)
	return out

## Too far for one step: they came back into play somewhere else.
static func leapt(p: SlamPlayer, s: SlamPlayer) -> bool:
	return absf(p.x - s.x) + absf(p.z - s.z) > 3.0

## Where they stand at such a moment, as far as anybody can know. `w` keeps a guess on this side of the walls, null does not.
static func place(p: SlamPlayer, s: SlamPlayer, k: float, over: float, w: SlamWorld) -> Vector3:
	var q := s if leapt(p, s) else p
	var out := Vector3(lerpf(q.x, s.x, k), lerpf(q.y, s.y, k), lerpf(q.z, s.z, k))
	if over <= 0.0 or s.alive == 0:
		return out
	var time := minf(over, FAR) * SlamK.DT
	var flat := sqrt(s.vx * s.vx + s.vz * s.vz)
	var far := flat * time
	if w != null and far > 0.2:
		var hit := SlamWorld.cast(w, out.x, out.y + s.height * 0.6, out.z, s.vx / flat, 0.0, s.vz / flat, far + 0.35, SlamK.THIN | SlamK.CLIP)
		if hit.hit:
			far = minf(far, maxf(0.0, hit.t - 0.35))
	if flat > 0.0:
		out.x += s.vx / flat * far
		out.z += s.vz / flat * far
	# Up and down changes too fast to be guessed for long.
	if s.ground == 0:
		out.y += s.vy * minf(time, 0.08)
	return out

var at := Vector3.ZERO
var _slip := Vector3.ZERO
var _guess: SlamPlayer = null
var _floor: float = NAN

## One frame on. Where a guess was wrong they do not leap to the right place, but get there while they go on.
func go(p: SlamPlayer, s: SlamPlayer, k: float, over: float, dt: float, w: SlamWorld) -> Vector3:
	var was := at
	at = place(p, s, k, over, w)
	# The rules put a body onto a step, or down from one, all at once. No leg can follow that, so the picture takes a tenth of a second over it.
	# What a slope lifts goes by how far they went, and is no step.
	var step := 0.0
	if s.ground and not is_nan(_floor):
		var up := at.y - _floor
		step = signf(up) * maxf(0.0, absf(up) - sqrt(s.vx * s.vx + s.vz * s.vz) * dt * 1.2)
	_floor = at.y if s.ground else NAN
	if _guess != null and _guess != s:
		_slip = was + Vector3(s.vx, 0.0 if s.ground else s.vy, s.vz) * dt - at
		if _slip.length() > 1.5:
			_slip = Vector3.ZERO
	elif absf(step) < STEP:
		_slip.y -= step
	_guess = s if over > 0.0 else null
	_slip *= exp(-dt * 14.0)
	at += _slip
	return at

func still() -> void:
	_slip = Vector3.ZERO
	_guess = null
	_floor = NAN

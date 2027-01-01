extends Node
## What somebody gains who does not play by the rules of the line: raw moves into a real host, next to somebody honest who wants the same.

const SECS := 20

class Out:
	var far: float = 0.0
	var shots: int = 0
	var worst: float = 0.0
	var step_us: int = 0
	var falls: int = 0

func _ready() -> void:
	_go.call_deferred()

static func _cmd(seq: int, keys: int, my: float, yaw: float, view: float) -> SlamCmd:
	var c := SlamCmd.new()
	c.seq = seq
	c.keys = keys
	c.my = my
	c.yaw = yaw
	c.view = view
	return c

## `send(h, n)` gives the moves that come in before step `n`.
func _run(send: Callable, ping: int = 0, gun: int = SlamK.RIPSAW) -> Out:
	var h := MatchHost.new(LineStage.field([], 60.0, -60.0))
	h.sit(0, 0, MatchLoad.of(gun), false)
	h.sit(4, 1, MatchLoad.of(SlamK.RIPSAW), false)
	h.start(SlamK.M_TEAM, 200, 3000.0, 8, true)
	h.line(0, ping)
	while h.m.phase != 1:
		h.tick()
	for i in 90:
		h.tick()
	var out := Out.new()
	var from := Vector3(h.ps[0].x, 0, h.ps[0].z)
	var was := from
	var base: int = h.ps[0].seq
	for n in SECS * 60:
		var l: Array[SlamCmd] = []
		for c: SlamCmd in send.call(h, n):
			c.seq += base
			l.append(c)
		# Over the line, as it would be.
		var got: Array[SlamCmd] = []
		if not l.is_empty():
			for from_ in range(0, l.size(), 56):
				var part: Array[SlamCmd] = l.slice(from_, from_ + 56)
				got = MatchWire.read_commands(MatchWire.pack_commands(part))
				h.input(0, got)
		var t := Time.get_ticks_usec()
		h.tick()
		out.step_us = maxi(out.step_us, Time.get_ticks_usec() - t)
		var p := h.ps[0]
		p.ammo_a = 30
		var here := Vector3(p.x, 0, p.z)
		out.worst = maxf(out.worst, here.distance_to(was))
		out.far += here.distance_to(was)
		was = here
		for e in h.events:
			if e.kind == SlamK.E_SHOT and e.a == 0:
				out.shots += 1
	out.falls = h.ps[0].deaths
	return out

func _say(name: String, o: Out, base: Out) -> void:
	print("CHEAT %-44s %6.1f m (%+5.1f%%), %4d shots (%+d), %5.2f m in the longest step, fell %d times, %d us in the longest" % [name, o.far, 100.0 * (o.far / base.far - 1.0), o.shots, o.shots - base.shots, o.worst, o.falls, o.step_us])

func _go() -> void:
	# They run in a wide circle and hold the trigger every other second, so that both can be counted.
	var keys := func(n: int) -> int: return SlamK.SPRINT if (n / 60) % 2 == 0 else SlamK.FIRE
	var way := func(n: int) -> float: return n * 0.02
	var one := func(n: int, view: float) -> SlamCmd: return _cmd(n + 1, keys.call(n), 1.0, way.call(n), view)
	var honest := _run(func(h: MatchHost, n: int) -> Array: return [one.call(n, h.m.tick)])
	_say("honest", honest, honest)
	for k: float in [1.1, 1.5, 2.0, 4.0, 20.0]:
		var sent := [0]
		_say("%.1f times as many moves" % k, _run(func(h: MatchHost, n: int) -> Array:
			var l := []
			while sent[0] < int((n + 1) * k):
				# The moves of a clock that goes too fast: what they do follows their own count.
				l.append(one.call(sent[0], h.m.tick))
				sent[0] += 1
			return l), honest)
	_say("every move twice", _run(func(h: MatchHost, n: int) -> Array: return [one.call(n, h.m.tick), one.call(n, h.m.tick)]), honest)
	_say("out of order, pairs swapped", _run(func(h: MatchHost, n: int) -> Array: return [one.call(n ^ 1, h.m.tick)]), honest)
	_say("the numbers run backwards", _run(func(h: MatchHost, n: int) -> Array: return [_cmd(5000 - n, keys.call(n), 1.0, way.call(n), h.m.tick)]), honest)
	for wait: int in [6, 15, 30, 60, 120]:
		_say("saves moves up, sends %d at once" % wait, _run(func(h: MatchHost, n: int) -> Array:
			if n % wait != wait - 1:
				return []
			var l := []
			for k in range(n - wait + 1, n + 1):
				l.append(one.call(k, h.m.tick))
			return l), honest)
	_say("silent for 2 s, then 110 at once, over and over", _run(func(h: MatchHost, n: int) -> Array:
		if n % 120 != 119:
			return []
		var l := []
		for k in 110:
			l.append(one.call(n * 2 + k, h.m.tick))
		return l), honest)
	_say("numbers leap by a million", _run(func(h: MatchHost, n: int) -> Array: return [_cmd(n * 1000000 % 4000000000 + 1, keys.call(n), 1.0, way.call(n), h.m.tick)]), honest)
	_say("sticks of both sides at once, and every key", _run(func(h: MatchHost, n: int) -> Array:
		var c: SlamCmd = one.call(n, h.m.tick)
		c.mx = 1.0
		c.keys = 16383 & ~SlamK.IDLE
		return [c]), honest)
	_say("the trigger let go and pulled each step", _run(func(h: MatchHost, n: int) -> Array: return [_cmd(n + 1, SlamK.FIRE if n % 2 else 0, 1.0, way.call(n), h.m.tick)]), honest)
	_say("the same with the Verdict and the knife", _run(func(h: MatchHost, n: int) -> Array: return [_cmd(n + 1, SlamK.FIRE if n % 2 else SlamK.SWAP, 1.0, way.call(n), h.m.tick)], 0, SlamK.VERDICT), honest)
	for bad: Array in [["yaw 99999, pitch 1e30", 99999.0, 1e30], ["pitch 3, over the back", 0.0, 3.0], ["pitch -1e9", 0.0, -1e9]]:
		_say("looks at %s" % bad[0], _run(func(h: MatchHost, n: int) -> Array:
			var c: SlamCmd = one.call(n, h.m.tick)
			c.yaw = bad[1]
			c.pitch = bad[2]
			return [c]), honest)
	for bad: Array in [["no number", NAN], ["endless", INF], ["1e38 steps ahead", 1e38], ["before the match", 0.0]]:
		_say("a view that is %s" % bad[0], _run(func(h: MatchHost, n: int) -> Array: return [one.call(n, bad[1])]), honest)
	_bolt()
	_slides()
	get_tree().quit(0)

## Two shots of the Verdict as quickly as any order of swapping, hitting and loading lets them go.
func _bolt() -> void:
	var least := [999, ""]
	for a: int in [SlamK.SWAP, SlamK.MELEE, SlamK.RELOAD, SlamK.NADE, SlamK.TAC, SlamK.CROUCH]:
		for first in range(1, 30, 3):
			for then in range(first + 1, first + 50, 4):
				var h := MatchHost.new(LineStage.field([], 60.0, -60.0))
				h.sit(0, 0, MatchLoad.of(SlamK.VERDICT), false)
				h.sit(4, 1, MatchLoad.of(SlamK.RIPSAW), false)
				h.start(SlamK.M_TEAM, 200, 3000.0, 8, true)
				while h.m.phase != 1:
					h.tick()
				var shots: PackedInt32Array = []
				for n in 200:
					var keys := SlamK.ADS
					if n == 60:
						keys = SlamK.FIRE
					elif n > 60:
						var k := n - 61
						if k == first or k == then:
							keys |= a
						elif k > then and n % 2 == 0:
							keys |= SlamK.FIRE
					h.input(0, [_cmd(n + 1, keys, 0.0, 0.0, h.m.tick)] as Array[SlamCmd])
					h.tick()
					for e in h.events:
						if e.kind == SlamK.E_SHOT and e.b == SlamK.VERDICT:
							shots.append(h.m.tick)
				if shots.size() > 1 and shots[1] - shots[0] < least[0]:
					least = [shots[1] - shots[0], "key %d after %d and %d steps" % [a, first, then]]
	print("BOLT the quickest second shot of a Verdict came after %d steps (%d by the book): %s" % [least[0], ceili(SlamGuns.gun(SlamK.VERDICT).gap * 60.0), least[1]])

## Does anything of slide, jump and crouch, keyed as fast as a script can, go faster than somebody who slides well?
func _slides() -> void:
	var best := [0.0, ""]
	for period in range(6, 120, 6):
		for jump in range(2, period, 6):
			var o := _run(func(h: MatchHost, n: int) -> Array:
				var k := n % period
				var keys := SlamK.SPRINT
				if k < 3 or k >= jump - 2 and k < jump:
					keys |= SlamK.CROUCH
				if k == jump or k == jump + 1:
					keys |= SlamK.JUMP
				return [_cmd(n + 1, keys, 1.0, n * 0.01, h.m.tick)])
			if o.far > best[0]:
				best = [o.far, "slide every %d steps, jump after %d" % [period, jump]]
	print("SLIDES the fastest of them: %.2f m/s, %s" % [best[0] / SECS, best[1]])

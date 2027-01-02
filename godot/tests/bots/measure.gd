extends Node
## Whole matches of bots with friendly fire on, and what they do to their own side: one line of JSON for each match.
##
##   timeout 3000 godot --headless --path godot res://tests/bots/measure.tscn -- --modes hp,snd,ctrl,tdm --skills 0,1,2,3 --seeds 4 [--first 100] [--against 0] [--ff 0]
##
## `--against` is how good the other side is: the better side is then the one that changes ends from seed to seed.

const K := preload("res://sim/k.gd")

var _args: Dictionary[String, String] = {}

func _ready() -> void:
	var all := OS.get_cmdline_user_args()
	for i in all.size():
		if all[i].begins_with("--"):
			_args[all[i].trim_prefix("--")] = all[i + 1] if i + 1 < all.size() else ""
	_go.call_deferred()

func _go() -> void:
	for mode: String in _args.get("modes", "hp,snd,ctrl,tdm").split(","):
		for skill: String in _args.get("skills", "2").split(","):
			for n in int(_args.get("seeds", "1")):
				_one(mode, int(skill), int(_args.get("against", skill)), int(_args.get("first", "100")) + n)
				await get_tree().process_frame
	get_tree().quit(0)

func _one(name: String, skill: int, against: int, seed: int) -> void:
	var mode: int = NetModes.SHORT[name]
	var seconds: float = NetModes.MINUTES[mode] * 60.0 if NetModes.MINUTES[mode] else 90.0
	var b := BotMatch.new(mode, NetModes.LIMITS[mode], seconds, seed, [skill, against], seed & 1 == 1, _args.get("ff", "1") != "0")
	var c := Care.new()
	b.watcher = c.look
	while b.step() and b.host.m.tick < 60 * 60 * 40:
		pass
	var all := b.thought.duplicate()
	all.sort()
	var sum := 0
	for t in all:
		sum += t
	var best := seed & 1
	print("MATCH ", JSON.stringify({
		"mode": name, "skill": skill, "against": against, "seed": seed, "secs": c.live / 60.0,
		"foe": c.foe, "own": c.own, "self": c.self_, "foe_hp": c.foe_hp, "own_hp": c.own_hp, "how": c.how, "why": c.why,
		"daze_foe": c.daze_foe, "daze_own": c.daze_own, "shots": b.count(K.E_SHOT), "held": c.held, "in_sight": c.in_sight,
		"frags": c.frags, "stuns": c.stuns, "hill": b.host.m.took_a + b.host.m.took_b if mode == K.M_ZONE else 0.0,
		"score": [b.host.m.score_a, b.host.m.score_b], "kills": [b.kills[best], b.kills[1 - best]],
		"plants": b.count(K.E_PLANT), "defusals": b.count(K.E_DEFUSE), "booms": b.count(K.E_BOOM), "caps": b.count(K.E_CAP), "rounds": b.count(K.E_ROUND),
		"held_up": b.held_up, "stuck": [b.stuck, b.stuck_at], "think_us": [sum / all.size(), all[all.size() / 2], all[all.size() * 99 / 100], all[-1]], "first_us": b.thought[0],
	}))

## Who hurt whom, with what, and how it came to that.
class Care:
	extends RefCounted
	const K := preload("res://sim/k.gd")
	var live: int = 0
	var foe: int = 0
	var own: int = 0
	var self_: int = 0
	var foe_hp: float = 0.0
	var own_hp: float = 0.0
	var daze_foe: int = 0
	var daze_own: int = 0
	var frags: int = 0
	var stuns: int = 0
	## Steps in which somebody had one of the others in sight and did not shoot, and all of those steps.
	var held: int = 0
	var in_sight: int = 0
	## By what: own kills, own hp.
	var how: Dictionary = {}
	## How it came to it: own hp.
	var why: Dictionary = {}
	## What everybody had left before the step.
	var _hp: PackedFloat32Array = [0, 0, 0, 0, 0, 0, 0, 0]
	## By place in the air: what was going on when it was thrown.
	var _flying: Dictionary[int, String] = {}
	## In which step each pair was last one in the line of the other: whether somebody has just run into it.
	var _crossed: PackedInt32Array = []

	func _init() -> void:
		_crossed.resize(64)

	static func _add(d: Dictionary, what: String, v: float) -> void:
		d[what] = d.get(what, 0.0) + v

	func look(b: BotMatch) -> void:
		var h := b.host
		if h.m.phase == 1:
			live += 1
		var cause := ""
		var from := ""
		for e in h.events:
			match e.kind:
				K.E_SHOT:
					cause = "gun"
				K.E_MELEE:
					cause = "knife"
				K.E_THROW:
					if e.v == K.T_FRAG:
						frags += 1
					elif e.v == K.T_STUN:
						stuns += 1
					_flying[e.b] = _mates_near(h, e.a, h.pr[e.b])
				K.E_BLAST:
					cause = "frag"
					from = _last_of(h, e)
				K.E_DAZE:
					if h.ps[e.a].team == h.ps[e.b].team:
						daze_own += 1
					else:
						daze_foe += 1
				K.E_HIT:
					var d := minf(e.v, _hp[e.b])
					_hp[e.b] -= d
					if h.ps[e.a].team != h.ps[e.b].team:
						foe_hp += d
					elif e.a != e.b:
						own_hp += d
						_add(how, cause + " hp", d)
						_add(why, cause + ": " + (_line(b, e.a, e.b) if cause != "frag" else from), d)
				K.E_KILL:
					if e.a == e.b:
						self_ += 1
					elif h.ps[e.a].team == h.ps[e.b].team:
						own += 1
						_add(how, cause + " kills", 1)
					else:
						foe += 1
		for i in K.SEATS:
			_hp[i] = h.ps[i].hp
			if h.ps[i].alive == 1 and b.bots[i]._prey >= 0:
				in_sight += 1
				if h.ps[i].held & K.FIRE == 0:
					held += 1
			for j in K.SEATS:
				if i == j or h.ps[i].team != h.ps[j].team or _aside(h.ps[i], h.ps[j]) > 0.5:
					_crossed[i * 8 + j] = h.m.tick

	static func _aside(p: SlamPlayer, o: SlamPlayer) -> float:
		var fx := -sin(p.yaw + p.kick_y)
		var fz := -cos(p.yaw + p.kick_y)
		var t := (o.x - p.x) * fx + (o.z - p.z) * fz
		return absf((o.x - p.x) * fz - (o.z - p.z) * fx) if t > 0.0 else 9.0

	func _line(b: BotMatch, i: int, j: int) -> String:
		var p := b.host.ps[i]
		var o := b.host.ps[j]
		var s := "stunned, " if p.stun_t > 0.0 else ""
		var prey := b.bots[i]._prey
		if prey < 0:
			return s + "nobody in sight"
		var q := b.host.ps[prey]
		var d := K.len2(o.x - p.x, o.z - p.z)
		var far := K.len2(q.x - p.x, q.z - p.z)
		s += "just ran in, " if b.host.m.tick - _crossed[i * 8 + j] < 10 else "was there, "
		if K.len2(q.x - o.x, q.z - o.z) < 2.5:
			return s + "close with them"
		return s + ("behind them" if d > far else "before them")

	## Those of ours near where it is to come down, by what the thrower aims at.
	func _mates_near(h: MatchHost, by: int, _q: SlamProj) -> String:
		var near := 99.0
		var p := h.ps[by]
		var v := 18.5 * cos(p.pitch + 0.12)
		var rise := 18.5 * sin(p.pitch + 0.12) + 1.5
		var t := (rise + sqrt(maxf(0.0, rise * rise + 4.0 * 8.0 * 1.6))) / 16.0
		var x := p.x - sin(p.yaw) * v * t
		var z := p.z - cos(p.yaw) * v * t
		for i in K.SEATS:
			var o := h.ps[i]
			if i != by and o.alive == 1 and o.team == p.team:
				near = minf(near, K.len2(o.x - x, o.z - z))
		return "one of ours was there" if near < 5.0 else ("one of ours was 5 to 10 m off" if near < 10.0 else "nobody was near")

	func _last_of(h: MatchHost, e: SlamEvent) -> String:
		for k in h.pr.size():
			var q := h.pr[k]
			if q.on == 0 and q.by == e.a and absf(q.x - e.x) + absf(q.z - e.z) < 0.01 and _flying.has(k):
				return _flying[k]
		return "?"

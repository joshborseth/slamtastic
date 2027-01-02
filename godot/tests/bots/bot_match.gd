class_name BotMatch
extends RefCounted
## A match of eight bots at a real host, and what came of it. For the tests here, and for anybody else who needs a match that plays itself.
## Friendly fire is on, as in the game, unless `ff` says otherwise.
##
##     var b := BotMatch.new(SlamK.M_ZONE, 250, 480.0, 7)       # mode, limit, seconds, seed, and how good the two sides are
##     while b.step(): pass

const K := preload("res://sim/k.gd")

var host: MatchHost
var bots: Array[BotMind] = []
## How often each kind of event came.
var told: Dictionary[int, int] = {}
## What thinking took in each step, for all of them together, and what the host took, in microseconds.
var thought: PackedInt32Array = []
var hosted: PackedInt32Array = []
## The longest anybody wanted to go somewhere and did not get a metre away, in steps, and where that was.
var stuck: int = 0
var stuck_at: String = ""
## How often anybody was held up like that for three seconds.
var held_up: int = 0
## How many steps anybody spent at each of these: sprint, slide, in the air, climbing, aiming, reloading, with the pistol, crouched.
var did: Dictionary[String, int] = {}
var kills: PackedInt32Array = [0, 0]
## How many were brought down by their own side, and not by themselves.
var own: int = 0
## Called after every step with this, when somebody wants to look on.
var watcher: Callable

var _from: Array[Vector3] = []
var _since: PackedInt32Array = []

func _init(mode: int, limit: int, seconds: float, seed: int, strong: Array[int] = [2, 2], swapped: bool = false, ff: bool = true) -> void:
	var map := SlamMapData.load_map("foundry")
	host = MatchHost.new(map)
	for i in K.SEATS:
		host.sit(i, 1 - i / 4 if swapped else i / 4, BotMind.outfit(i % 4), false)
		bots.append(BotMind.make(strong[i / 4], i, map))
		_from.append(Vector3.ZERO)
		_since.append(0)
	host.start(mode, limit, seconds, seed, ff)

func step() -> bool:
	var cmds: Array[SlamCmd] = []
	var w0 := _waited()
	var began := Time.get_ticks_usec()
	for b in bots:
		cmds.append(b.think(host))
	var then := Time.get_ticks_usec()
	var w1 := _waited()
	var again := Time.get_ticks_usec()
	for i in cmds.size():
		host.input(i, [cmds[i]])
	host.tick()
	var end := Time.get_ticks_usec()
	var w2 := _waited()
	thought.append(maxi(0, then - began - (w1 - w0)))
	hosted.append(maxi(0, end - again - (w2 - w1)))
	for e in host.events:
		told[e.kind] = told.get(e.kind, 0) + 1
		if e.kind == K.E_KILL and host.ps[e.a].team != host.ps[e.b].team:
			kills[host.ps[e.a].team] += 1
		elif e.kind == K.E_KILL and e.a != e.b:
			own += 1
	for i in cmds.size():
		_follow(i, cmds[i])
	if watcher.is_valid():
		watcher.call(self)
	return host.m.phase != 3

## For how long this thread has waited for a core so far, in microseconds: on a machine with others at work that is none of our doing. Linux only, 0 elsewhere.
static func _waited() -> int:
	var f := FileAccess.open("/proc/thread-self/schedstat", FileAccess.READ)
	return int(f.get_line().get_slice(" ", 1)) / 1000 if f else 0

func _add(what: String) -> void:
	did[what] = did.get(what, 0) + 1

func _follow(i: int, c: SlamCmd) -> void:
	var p := host.ps[i]
	var at := Vector3(p.x, p.y, p.z)
	var wants := p.alive == 1 and host.m.phase == 1 and Vector2(c.mx, c.my).length() > 0.3 and p.stun_t <= 0.0 and bots[i]._prey < 0 and Vector2(at.x - bots[i]._aimed.x, at.z - bots[i]._aimed.z).length() > 1.0
	if not wants or at.distance_to(_from[i]) > 1.0:
		_from[i] = at
		_since[i] = host.m.tick
	var long := host.m.tick - _since[i]
	if long == 180:
		held_up += 1
	if long > stuck:
		stuck = long
		stuck_at = "seat %d at (%.1f, %.1f, %.1f) from step %d on, to %s" % [i, p.x, p.y, p.z, _since[i], bots[i]._aimed]
	if p.alive == 0 or host.m.phase != 1:
		return
	if p.sprint > 0.0:
		_add("sprint")
	if p.slide_t > 0.0:
		_add("slide")
	if p.ground == 0:
		_add("air")
	if p.mantle_t > 0.0:
		_add("climb")
	if p.ads > 0.9:
		_add("aim")
	if p.reload_t > 0.0:
		_add("reload")
	if p.slot == 1:
		_add("pistol")
	if p.work > 0.0:
		_add("work")

func count(kind: int) -> int:
	return told.get(kind, 0)

static func _times(l: PackedInt32Array) -> String:
	var all := l.duplicate()
	all.sort()
	var sum := 0
	var slow := 0
	for t in all:
		sum += t
		slow += 1 if t > 6000 else 0
	return "%.2f ms on average, half under %.2f, one in a hundred over %.2f, one in a thousand over %.2f, %d over 6 ms, the longest %.2f" % [sum / 1000.0 / all.size(), all[all.size() / 2] / 1000.0, all[all.size() * 99 / 100] / 1000.0, all[all.size() * 999 / 1000] / 1000.0, slow, all[-1] / 1000.0]

func say() -> void:
	var m := host.m
	print("      %d to %d after %d:%02d, kills %d to %d and %d of their own; round %d" % [m.score_a, m.score_b, m.tick / 3600, m.tick / 60 % 60, kills[0], kills[1], own, m.round])
	print("      plants %d, defusals %d, booms %d, parts captured %d, hill changes hands %d, throws %d, stunned %d, slides %d, jumps %d, blows %d, swaps %d, reloads %d" % [count(K.E_PLANT), count(K.E_DEFUSE), count(K.E_BOOM), count(K.E_CAP), count(K.E_HOLD), count(K.E_THROW), count(K.E_DAZE), count(K.E_SLIDE), count(K.E_JUMP), count(K.E_MELEE), count(K.E_SWAP), count(K.E_RELOAD)])
	print("      steps spent: %s" % did)
	print("      bots think %s" % _times(thought))
	print("      the host   %s" % _times(hosted))
	print("      longest without getting anywhere %.1f s: %s; %d times over 3 s" % [stuck / 60.0, stuck_at, held_up])
